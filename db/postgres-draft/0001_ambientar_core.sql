-- AMBIENTAR core schema for the hosted phase. DRAFT: NOT APPLIED to any database. Do not run it against a hosted project without Greg's approval.
-- Tested only against a local in-memory Postgres (scripts/verify-postgres.mjs, PGlite) with a stub of Supabase's auth schema.
-- Mirrors the local SQLite schema in lib/dash/db.ts. Pattern from Tony's supabase/migrations: agency_id on every row, membership table, deny by default.
-- Demo isolation: demo rows live in a SEPARATE agency ('ambientar_demo'), so membership of the real agency never exposes them and vice versa.
-- Access model: the application server uses the service role and derives the agency from the verified session + agency_members (it never trusts a client-supplied agency).
-- RLS below is defense in depth for any direct Data API access with a user's own token.

create table public.agencies (
  id text primary key, slug text not null unique, name text not null,
  is_demo boolean not null default false, created_at timestamptz not null default now()
);
insert into public.agencies (id, slug, name, is_demo) values ('ambientar', 'ambientar', 'AMBIENTAR', false), ('ambientar_demo', 'ambientar-demo', 'AMBIENTAR (demostración)', true);

-- Who may act for which agency. Written only by the service role / the provisioning script. ambientar.pty@gmail.com is added as owner of both agencies at provisioning time.
create table public.agency_members (
  agency_id text not null references public.agencies(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner', 'staff')),
  created_at timestamptz not null default now(),
  primary key (agency_id, user_id)
);
create index agency_members_user_idx on public.agency_members (user_id);

create table public.leads (
  id text primary key, agency_id text not null references public.agencies(id) on delete cascade, seq int not null default 0,
  name text not null, contact text not null default '', channel text not null check (channel in ('web','whatsapp','instagram','facebook','email')),
  stage text not null check (stage in ('nuevo','contactado','cita','propuesta_prep','propuesta_enviada','ganado','perdido')),
  brief_type text not null default '', brief_location text not null default '', brief_land text not null default '' check (brief_land in ('','terreno','planos','ambos','ninguno')),
  brief_area text not null default '', brief_budget text not null default '', brief_start date,
  follow_up date, notes text not null default '', external_thread text,
  is_demo boolean not null default false, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index leads_agency_idx on public.leads (agency_id, seq);
create unique index leads_thread_idx on public.leads (agency_id, external_thread) where external_thread is not null;

create table public.lead_activities (id bigint generated always as identity primary key, agency_id text not null references public.agencies(id) on delete cascade, lead_id text not null references public.leads(id) on delete cascade, seq int not null default 0, at timestamptz not null default now(), text text not null);
create table public.appointments (id text primary key, agency_id text not null references public.agencies(id) on delete cascade, lead_id text not null references public.leads(id) on delete cascade, kind text not null check (kind in ('consulta','visita')), at timestamp not null, place text not null default '', note text not null default '');
create table public.conversations (id text primary key, agency_id text not null references public.agencies(id) on delete cascade, lead_id text not null references public.leads(id) on delete cascade, seq int not null default 0, channel text not null, unread boolean not null default false, account_id text, is_demo boolean not null default false);
create table public.messages (id text primary key, agency_id text not null references public.agencies(id) on delete cascade, conversation_id text not null references public.conversations(id) on delete cascade, seq int not null default 0, from_who text not null check (from_who in ('cliente','cecilia')), text text not null, at timestamptz not null, delivery text check (delivery in ('borrador_demo','enviado','recibido')));
create table public.seen_inbound (agency_id text not null references public.agencies(id) on delete cascade, key text not null, primary key (agency_id, key));

create table public.posts (
  id text primary key, agency_id text not null references public.agencies(id) on delete cascade, seq int not null default 0,
  title text not null, caption text not null, image_url text not null default '', project_id text not null default '',
  targets jsonb not null default '[]'::jsonb, scheduled_for date, status text not null check (status in ('borrador','pendiente','aprobado','publicado')),
  approved_at timestamptz, is_demo boolean not null default false, updated_at timestamptz not null default now()
);
create table public.post_results (id bigint generated always as identity primary key, agency_id text not null references public.agencies(id) on delete cascade, post_id text not null references public.posts(id) on delete cascade, target text not null, ok boolean not null, mode text not null check (mode in ('demo','real')), at timestamptz not null, detail text not null, url text);
create table public.portfolio_projects (id text primary key, agency_id text not null references public.agencies(id) on delete cascade, name text not null, summary text not null, image text not null, is_demo boolean not null default false);

-- Account connections: tokens are AES-256-GCM encrypted by the application (INTEGRATION_ENC_KEY) BEFORE insert. Service role only: never readable with a user token.
create table public.account_connections (agency_id text not null references public.agencies(id) on delete cascade, provider text not null, data jsonb not null, updated_at timestamptz not null default now(), primary key (agency_id, provider));
-- Revision counter per agency: dash_save refuses a stale revision, so two browsers cannot silently overwrite each other.
create table public.workspace_rev (agency_id text primary key references public.agencies(id) on delete cascade, rev bigint not null default 0, initialized boolean not null default false);

-- ---------------------------------------------------------------- Row Level Security: deny by default, agency members only
create or replace function public.is_agency_member(a text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.agency_members m where m.agency_id = a and m.user_id = (select auth.uid()));
$$;
revoke all on function public.is_agency_member(text) from public, anon;
grant execute on function public.is_agency_member(text) to authenticated, service_role;

alter table public.agencies enable row level security;
alter table public.agency_members enable row level security;
alter table public.account_connections enable row level security;   -- no policies: service role only
alter table public.workspace_rev enable row level security;         -- no policies: service role only
do $$ declare t text; begin
  foreach t in array array['leads','lead_activities','appointments','conversations','messages','seen_inbound','posts','post_results','portfolio_projects'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for all to authenticated using (public.is_agency_member(agency_id)) with check (public.is_agency_member(agency_id))', t || '_member_all', t);
  end loop;
end $$;
-- A row can never be moved to another agency (an owner of both the real and the demo agency must not be able to mix demo and real records).
create or replace function public.forbid_agency_change() returns trigger language plpgsql set search_path = '' as $$
begin if new.agency_id is distinct from old.agency_id then raise exception 'agency_id is immutable'; end if; return new; end $$;
do $$ declare t text; begin
  foreach t in array array['leads','lead_activities','appointments','conversations','messages','seen_inbound','posts','post_results','portfolio_projects'] loop
    execute format('create trigger %I before update on public.%I for each row execute function public.forbid_agency_change()', t || '_agency_immutable', t);
  end loop;
end $$;
create policy agencies_member_read on public.agencies for select to authenticated using (public.is_agency_member(id));
create policy members_self_read on public.agency_members for select to authenticated using (user_id = (select auth.uid()));
grant usage on schema public to authenticated, service_role;
grant select on public.agencies, public.agency_members to authenticated;
grant select, insert, update, delete on public.leads, public.lead_activities, public.appointments, public.conversations, public.messages, public.seen_inbound, public.posts, public.post_results, public.portfolio_projects to authenticated;
grant all on all tables in schema public to service_role;

-- ---------------------------------------------------------------- dash_load / dash_save: the application's atomic state access (service role only)
create or replace function public.dash_load(p_agency text) returns jsonb language plpgsql security definer set search_path = '' as $fn$
declare r bigint := 0; init boolean := false; st jsonb;
begin
  select w.rev, w.initialized into r, init from public.workspace_rev w where w.agency_id = p_agency;
  select jsonb_build_object('v', 1,
    'leads', coalesce((select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
        'id', l.id, 'name', l.name, 'contact', l.contact, 'channel', l.channel, 'stage', l.stage,
        'brief', jsonb_build_object('type', l.brief_type, 'location', l.brief_location, 'land', l.brief_land, 'areaM2', l.brief_area, 'budget', l.brief_budget, 'startDate', coalesce(to_char(l.brief_start, 'YYYY-MM-DD'), '')),
        'appointments', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'kind', a.kind, 'at', to_char(a.at, 'YYYY-MM-DD"T"HH24:MI'), 'place', a.place, 'note', a.note) order by a.at) from public.appointments a where a.lead_id = l.id), '[]'::jsonb),
        'followUp', coalesce(to_char(l.follow_up, 'YYYY-MM-DD'), ''), 'notes', l.notes, 'createdAt', l.created_at, 'updatedAt', l.updated_at,
        'externalThread', l.external_thread, 'demo', case when l.is_demo then true else null end,
        'activity', coalesce((select jsonb_agg(jsonb_build_object('at', x.at, 'text', x.text) order by x.seq) from public.lead_activities x where x.lead_id = l.id), '[]'::jsonb)
      )) order by l.seq) from public.leads l where l.agency_id = p_agency), '[]'::jsonb),
    'conversations', coalesce((select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
        'id', c.id, 'leadId', c.lead_id, 'channel', c.channel, 'unread', c.unread, 'accountId', c.account_id, 'demo', case when c.is_demo then true else null end,
        'messages', coalesce((select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', m.id, 'from', m.from_who, 'text', m.text, 'at', m.at, 'delivery', m.delivery)) order by m.seq) from public.messages m where m.conversation_id = c.id), '[]'::jsonb)
      )) order by c.seq) from public.conversations c where c.agency_id = p_agency), '[]'::jsonb),
    'posts', coalesce((select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
        'id', p.id, 'title', p.title, 'caption', p.caption, 'imageUrl', p.image_url, 'projectId', p.project_id, 'targets', p.targets, 'scheduledFor', coalesce(to_char(p.scheduled_for, 'YYYY-MM-DD'), ''),
        'status', p.status, 'approvedAt', p.approved_at, 'demo', case when p.is_demo then true else null end, 'updatedAt', p.updated_at,
        'results', coalesce((select jsonb_agg(jsonb_build_object('target', x.target, 'ok', x.ok, 'mode', x.mode, 'at', x.at, 'detail', x.detail, 'url', x.url) order by x.id) from public.post_results x where x.post_id = p.id), '[]'::jsonb)
      )) order by p.seq) from public.posts p where p.agency_id = p_agency), '[]'::jsonb),
    'portfolio', coalesce((select jsonb_agg(jsonb_build_object('id', f.id, 'name', f.name, 'summary', f.summary, 'image', f.image, 'demo', true)) from public.portfolio_projects f where f.agency_id = p_agency), '[]'::jsonb),
    'seenInbound', coalesce((select jsonb_agg(s.key) from public.seen_inbound s where s.agency_id = p_agency), '[]'::jsonb)
  ) into st;
  return jsonb_build_object('rev', coalesce(r, 0), 'initialized', coalesce(init, false), 'state', st);
end $fn$;

create or replace function public.dash_save(p_agency text, p_state jsonb, p_expected_rev bigint) returns jsonb language plpgsql security definer set search_path = '' as $fn$
declare cur bigint := 0;
begin
  perform pg_advisory_xact_lock(hashtext('dash:' || p_agency));
  select w.rev into cur from public.workspace_rev w where w.agency_id = p_agency for update;
  cur := coalesce(cur, 0);
  if cur <> p_expected_rev then return jsonb_build_object('ok', false, 'rev', cur); end if;
  if not exists (select 1 from public.agencies where id = p_agency) then raise exception 'unknown agency'; end if;

  delete from public.leads where agency_id = p_agency;            -- cascades to appointments, activities, conversations, messages
  delete from public.posts where agency_id = p_agency;            -- cascades to post_results
  delete from public.portfolio_projects where agency_id = p_agency;
  delete from public.seen_inbound where agency_id = p_agency;

  insert into public.leads (id, agency_id, seq, name, contact, channel, stage, brief_type, brief_location, brief_land, brief_area, brief_budget, brief_start, follow_up, notes, external_thread, is_demo, created_at, updated_at)
  select l->>'id', p_agency, (o - 1)::int, l->>'name', coalesce(l->>'contact', ''), l->>'channel', l->>'stage',
         coalesce(l#>>'{brief,type}', ''), coalesce(l#>>'{brief,location}', ''), coalesce(l#>>'{brief,land}', ''), coalesce(l#>>'{brief,areaM2}', ''), coalesce(l#>>'{brief,budget}', ''), nullif(l#>>'{brief,startDate}', '')::date,
         nullif(l->>'followUp', '')::date, coalesce(l->>'notes', ''), l->>'externalThread', coalesce((l->>'demo')::boolean, false), (l->>'createdAt')::timestamptz, (l->>'updatedAt')::timestamptz
  from jsonb_array_elements(p_state->'leads') with ordinality as t(l, o);

  insert into public.appointments (id, agency_id, lead_id, kind, at, place, note)
  select a->>'id', p_agency, l->>'id', a->>'kind', (a->>'at')::timestamp, coalesce(a->>'place', ''), coalesce(a->>'note', '')
  from jsonb_array_elements(p_state->'leads') as t(l), jsonb_array_elements(t.l->'appointments') as u(a);

  insert into public.lead_activities (agency_id, lead_id, seq, at, text)
  select p_agency, l->>'id', (o - 1)::int, (x->>'at')::timestamptz, x->>'text'
  from jsonb_array_elements(p_state->'leads') as t(l), jsonb_array_elements(t.l->'activity') with ordinality as u(x, o);

  insert into public.conversations (id, agency_id, lead_id, seq, channel, unread, account_id, is_demo)
  select c->>'id', p_agency, c->>'leadId', (o - 1)::int, c->>'channel', coalesce((c->>'unread')::boolean, false), c->>'accountId', coalesce((c->>'demo')::boolean, false)
  from jsonb_array_elements(p_state->'conversations') with ordinality as t(c, o);

  insert into public.messages (id, agency_id, conversation_id, seq, from_who, text, at, delivery)
  select m->>'id', p_agency, c->>'id', (o - 1)::int, m->>'from', m->>'text', (m->>'at')::timestamptz, m->>'delivery'
  from jsonb_array_elements(p_state->'conversations') as t(c), jsonb_array_elements(t.c->'messages') with ordinality as u(m, o);

  insert into public.posts (id, agency_id, seq, title, caption, image_url, project_id, targets, scheduled_for, status, approved_at, is_demo, updated_at)
  select p->>'id', p_agency, (o - 1)::int, p->>'title', p->>'caption', coalesce(p->>'imageUrl', ''), coalesce(p->>'projectId', ''), coalesce(p->'targets', '[]'::jsonb), nullif(p->>'scheduledFor', '')::date, p->>'status',
         (p->>'approvedAt')::timestamptz, coalesce((p->>'demo')::boolean, false), (p->>'updatedAt')::timestamptz
  from jsonb_array_elements(p_state->'posts') with ordinality as t(p, o);

  insert into public.post_results (agency_id, post_id, target, ok, mode, at, detail, url)
  select p_agency, p->>'id', x->>'target', (x->>'ok')::boolean, x->>'mode', (x->>'at')::timestamptz, x->>'detail', x->>'url'
  from jsonb_array_elements(p_state->'posts') as t(p), jsonb_array_elements(t.p->'results') as u(x);

  insert into public.portfolio_projects (id, agency_id, name, summary, image, is_demo)
  select f->>'id', p_agency, f->>'name', f->>'summary', f->>'image', true from jsonb_array_elements(p_state->'portfolio') as t(f);

  insert into public.seen_inbound (agency_id, key) select distinct p_agency, k from jsonb_array_elements_text(p_state->'seenInbound') as t(k);

  insert into public.workspace_rev (agency_id, rev, initialized) values (p_agency, cur + 1, true)
  on conflict (agency_id) do update set rev = excluded.rev, initialized = true;
  return jsonb_build_object('ok', true, 'rev', cur + 1);
end $fn$;
revoke all on function public.dash_load(text) from public, anon, authenticated;
revoke all on function public.dash_save(text, jsonb, bigint) from public, anon, authenticated;
grant execute on function public.dash_load(text), public.dash_save(text, jsonb, bigint) to service_role;
-- Not granted to authenticated: any write to agencies / agency_members / account_connections / workspace_rev, or the dash_* functions.
