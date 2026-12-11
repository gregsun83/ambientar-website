-- AMBIENTAR core schema: DRAFT for the hosted phase. NOT APPLIED to any database. Do not run without Greg's approval.
-- Mirrors the local SQLite schema in lib/dash/db.ts. Differences: Postgres types, is_demo instead of the local "workspace" column, and Row Level Security.
-- Pattern copied from Tony's supabase/migrations (0001_schema, 0002_security): agency_id on every row, membership table, deny by default.
-- Demo isolation in Postgres: demo rows live in a SEPARATE agency ('ambientar_demo', is_demo = true) so a member of the real agency can never read them.

create table public.agencies (
  id text primary key, slug text not null unique, name text not null,
  is_demo boolean not null default false, created_at timestamptz not null default now()
);
insert into public.agencies (id, slug, name, is_demo) values ('ambientar', 'ambientar', 'AMBIENTAR', false), ('ambientar_demo', 'ambientar-demo', 'AMBIENTAR (demostración)', true);

-- Who may act for which agency (owner = Cecilia). Written only by the service role / provisioning script.
create table public.agency_members (
  agency_id text not null references public.agencies(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner', 'staff')),
  created_at timestamptz not null default now(),
  primary key (agency_id, user_id)
);

create table public.leads (
  id text primary key, agency_id text not null references public.agencies(id) on delete cascade,
  name text not null, contact text not null default '', channel text not null check (channel in ('web','whatsapp','instagram','facebook','email')),
  stage text not null check (stage in ('nuevo','contactado','cita','propuesta_prep','propuesta_enviada','ganado','perdido')),
  brief_type text not null default '', brief_location text not null default '', brief_land text not null default '' check (brief_land in ('','terreno','planos','ambos','ninguno')),
  brief_area text not null default '', brief_budget text not null default '', brief_start date,
  follow_up date, notes text not null default '', external_thread text,
  is_demo boolean not null default false, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index leads_agency_idx on public.leads (agency_id, created_at desc);
create unique index leads_thread_idx on public.leads (agency_id, external_thread) where external_thread is not null;

create table public.lead_activities (id bigint generated always as identity primary key, agency_id text not null references public.agencies(id) on delete cascade, lead_id text not null references public.leads(id) on delete cascade, at timestamptz not null default now(), text text not null);
create table public.appointments (id text primary key, agency_id text not null references public.agencies(id) on delete cascade, lead_id text not null references public.leads(id) on delete cascade, kind text not null check (kind in ('consulta','visita')), at timestamp not null, place text not null default '', note text not null default '');
create table public.conversations (id text primary key, agency_id text not null references public.agencies(id) on delete cascade, lead_id text not null references public.leads(id) on delete cascade, channel text not null, unread boolean not null default false, account_id text, is_demo boolean not null default false);
create table public.messages (id text primary key, agency_id text not null references public.agencies(id) on delete cascade, conversation_id text not null references public.conversations(id) on delete cascade, from_who text not null check (from_who in ('cliente','cecilia')), text text not null, at timestamptz not null, delivery text check (delivery in ('borrador_demo','enviado','recibido')));
create table public.seen_inbound (agency_id text not null references public.agencies(id) on delete cascade, key text not null, primary key (agency_id, key));

create table public.posts (
  id text primary key, agency_id text not null references public.agencies(id) on delete cascade,
  title text not null, caption text not null, image_url text not null default '', project_id text not null default '',
  targets jsonb not null default '[]'::jsonb, scheduled_for date, status text not null check (status in ('borrador','pendiente','aprobado','publicado')),
  approved_at timestamptz, is_demo boolean not null default false, updated_at timestamptz not null default now()
);
create table public.post_results (id bigint generated always as identity primary key, agency_id text not null references public.agencies(id) on delete cascade, post_id text not null references public.posts(id) on delete cascade, target text not null, ok boolean not null, mode text not null check (mode in ('demo','real')), at timestamptz not null, detail text not null, url text);
create table public.portfolio_projects (id text primary key, agency_id text not null references public.agencies(id) on delete cascade, name text not null, summary text not null, image text not null, is_demo boolean not null default false);

-- Account connections: tokens are AES-256-GCM encrypted by the application (INTEGRATION_ENC_KEY) BEFORE insert. Service role only: never readable by browser users.
create table public.account_connections (agency_id text not null references public.agencies(id) on delete cascade, provider text not null, data jsonb not null, updated_at timestamptz not null default now(), primary key (agency_id, provider));

-- ---------------------------------------------------------------- Row Level Security: deny by default, agency members only
create or replace function public.is_agency_member(a text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.agency_members m where m.agency_id = a and m.user_id = (select auth.uid()));
$$;
revoke all on function public.is_agency_member(text) from public, anon;
grant execute on function public.is_agency_member(text) to authenticated, service_role;

alter table public.agencies enable row level security;
alter table public.agency_members enable row level security;
alter table public.account_connections enable row level security;   -- no policies: service role only
do $$ declare t text; begin
  foreach t in array array['leads','lead_activities','appointments','conversations','messages','seen_inbound','posts','post_results','portfolio_projects'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for all to authenticated using (public.is_agency_member(agency_id)) with check (public.is_agency_member(agency_id))', t || '_member_all', t);
  end loop;
end $$;
create policy agencies_member_read on public.agencies for select to authenticated using (public.is_agency_member(id));
create policy members_self_read on public.agency_members for select to authenticated using (user_id = (select auth.uid()));
grant usage on schema public to authenticated, service_role;
grant select on public.agencies, public.agency_members to authenticated;
grant select, insert, update, delete on public.leads, public.lead_activities, public.appointments, public.conversations, public.messages, public.seen_inbound, public.posts, public.post_results, public.portfolio_projects to authenticated;
grant all on all tables in schema public to service_role;
-- Not granted to authenticated: any write to agencies / agency_members / account_connections. Real publication results (post_results.mode = 'real') should be written by the server only: tighten when the hosted phase is built.
