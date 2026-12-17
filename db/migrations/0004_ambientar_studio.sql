-- Content studio: uploaded files (in chunks), job queue for the local media worker, worker heartbeat and website inquiries.
-- NOT applied to production until Greg approves it. Independent of 0003. No storage bucket, no service-role key, no new Vercel variable.
-- Members need a signed-in session + the application key. The worker needs the application key + its own token (only the hash is stored).
create table architecture.studio_files (
  id uuid primary key, agency_id text not null check (agency_id in ('ambientar','ambientar_demo')),
  name text not null, mime text not null check (mime in ('image/jpeg','image/png','video/mp4','video/quicktime')),
  size int not null check (size > 0 and size <= 83886080), chunks int not null, public boolean not null default false,
  done boolean not null default false, created_at timestamptz not null default now()
);
create table architecture.studio_chunks (
  file_id uuid not null references architecture.studio_files(id) on delete cascade, seq int not null,
  data text not null check (length(data) <= 2800000), primary key (file_id, seq)
);
create table architecture.studio_jobs (
  id uuid primary key, agency_id text not null check (agency_id in ('ambientar','ambientar_demo')),
  kind text not null check (kind in ('reel','carousel','captions','campaign','enhance')),
  idem_key text not null, input jsonb not null, output jsonb, status text not null default 'queued' check (status in ('queued','running','done','failed','cancelled')),
  progress int not null default 0, message text not null default '', attempts int not null default 0, worker text, lease_until timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
-- one live job per identical request: a double tap never renders twice
create unique index studio_jobs_live on architecture.studio_jobs(agency_id, idem_key) where status in ('queued','running');
create table architecture.studio_worker (name text primary key, info jsonb not null default '{}', seen_at timestamptz not null default now());
create table architecture.inquiries (
  id uuid primary key default gen_random_uuid(), name text not null, contact text not null, message text not null default '',
  service text not null default '', source text not null default '', done boolean not null default false, created_at timestamptz not null default now()
);
alter table architecture.studio_files enable row level security;
alter table architecture.studio_chunks enable row level security;
alter table architecture.studio_jobs enable row level security;
alter table architecture.studio_worker enable row level security;
alter table architecture.inquiries enable row level security;
revoke all on architecture.studio_files, architecture.studio_chunks, architecture.studio_jobs, architecture.studio_worker, architecture.inquiries from public, anon, authenticated;

create or replace function public.ambientar_app_key_ok() returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from architecture.app_credentials c where c.app='ambientar'
    and c.key_hash = encode(sha256(convert_to(coalesce(current_setting('request.headers',true)::jsonb ->> 'x-ambientar-key',''),'UTF8')),'hex'))
$$;
revoke all on function public.ambientar_app_key_ok() from public, anon, authenticated;

create function architecture.studio_job_json(j architecture.studio_jobs) returns jsonb language sql stable as $$
  select jsonb_build_object('id',j.id,'kind',j.kind,'status',j.status,'progress',j.progress,'message',j.message,'attempts',j.attempts,
    'input',j.input,'output',j.output,'createdAt',j.created_at,'updatedAt',j.updated_at)
$$;
create function architecture.studio_file_json(f architecture.studio_files) returns jsonb language sql stable as $$
  select jsonb_build_object('id',f.id,'name',f.name,'mime',f.mime,'size',f.size,'chunks',f.chunks,'public',f.public,'done',f.done,'createdAt',f.created_at)
$$;
-- file operations shared by members and the worker; the caller has already been authorised for p_agency
create function architecture.studio_file_op(p_op text, p_agency text, p jsonb, p_public boolean) returns jsonb language plpgsql set search_path='' as $$
declare f architecture.studio_files; n int; d text;
begin
  if p_op='file_new' then
    delete from architecture.studio_files where agency_id=p_agency and not done and created_at < now() - interval '1 day';
    if coalesce((select sum(size) from architecture.studio_files where agency_id=p_agency),0) + (p->>'size')::bigint > 314572800 then
      raise exception 'studio_quota'; end if;
    insert into architecture.studio_files(id,agency_id,name,mime,size,chunks,public)
      values((p->>'id')::uuid,p_agency,left(p->>'name',120),p->>'mime',(p->>'size')::int,((p->>'size')::int + 1999999)/2000000,p_public);
    return '{"ok":true}';
  end if;
  select * into f from architecture.studio_files where id=(p->>'id')::uuid and agency_id=p_agency;
  if not found then return null; end if;
  if p_op='file_meta' then return architecture.studio_file_json(f); end if;
  if p_op='chunk_put' then
    if f.done or (p->>'seq')::int < 0 or (p->>'seq')::int >= f.chunks then raise exception 'bad_chunk'; end if;
    insert into architecture.studio_chunks(file_id,seq,data) values(f.id,(p->>'seq')::int,p->>'data')
      on conflict (file_id,seq) do update set data=excluded.data;
    return '{"ok":true}';
  end if;
  if p_op='chunk_get' then
    select data into d from architecture.studio_chunks where file_id=f.id and seq=(p->>'seq')::int;
    return to_jsonb(d);
  end if;
  if p_op='file_done' then
    select count(*) into n from architecture.studio_chunks where file_id=f.id;
    if n <> f.chunks then raise exception 'incomplete_file'; end if;
    update architecture.studio_files set done=true where id=f.id;
    return '{"ok":true}';
  end if;
  if p_op='file_delete' then delete from architecture.studio_files where id=f.id; return '{"ok":true}'; end if;
  raise exception 'bad_operation';
end $$;

create function public.ambientar_studio(p_op text, p_agency text, p jsonb default '{}') returns jsonb language plpgsql security definer set search_path='' as $$
declare j architecture.studio_jobs;
begin
  if auth.uid() is null or p_agency is null or p_agency not in ('ambientar','ambientar_demo') or not public.ambientar_app_key_ok()
     or not exists(select 1 from architecture.agency_members m where m.user_id=auth.uid() and m.agency_id=p_agency) then
    raise insufficient_privilege using message='Access denied';
  end if;
  if p_op in ('file_new','chunk_put','chunk_get','file_done','file_meta','file_delete') then
    return architecture.studio_file_op(p_op,p_agency,p,false);
  end if;
  if p_op='file_publish' then
    update architecture.studio_files set public=true where id=(p->>'id')::uuid and agency_id=p_agency and done; return '{"ok":true}';
  end if;
  if p_op='files' then
    return coalesce((select jsonb_agg(architecture.studio_file_json(f) order by f.created_at desc) from architecture.studio_files f where f.agency_id=p_agency and f.done),'[]');
  end if;
  if p_op='job_new' then
    insert into architecture.studio_jobs(id,agency_id,kind,idem_key,input) values((p->>'id')::uuid,p_agency,p->>'kind',p->>'key',p->'input')
      on conflict (agency_id,idem_key) where status in ('queued','running') do nothing;
    select * into j from architecture.studio_jobs where agency_id=p_agency and idem_key=p->>'key' order by created_at desc limit 1;
    return architecture.studio_job_json(j);
  end if;
  if p_op='jobs' then
    return coalesce((select jsonb_agg(architecture.studio_job_json(x) order by x.created_at desc) from
      (select * from architecture.studio_jobs where agency_id=p_agency order by created_at desc limit 60) x),'[]');
  end if;
  if p_op='job_retry' then
    update architecture.studio_jobs t set status='queued',progress=0,message='',attempts=0,worker=null,lease_until=null,updated_at=now()
      where t.id=(p->>'id')::uuid and t.agency_id=p_agency and t.status in ('failed','cancelled')
      and not exists(select 1 from architecture.studio_jobs o where o.agency_id=p_agency and o.idem_key=t.idem_key and o.status in ('queued','running'));
    return '{"ok":true}';
  end if;
  if p_op='job_cancel' then
    update architecture.studio_jobs set status='cancelled',lease_until=null,updated_at=now() where id=(p->>'id')::uuid and agency_id=p_agency and status in ('queued','running');
    return '{"ok":true}';
  end if;
  if p_op='worker' then
    return (select jsonb_build_object('name',name,'info',info,'seenAt',seen_at) from architecture.studio_worker order by seen_at desc limit 1);
  end if;
  if p_op='inquiries' and p_agency='ambientar' then
    return coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name,'contact',contact,'message',message,'service',service,'source',source,'createdAt',created_at) order by created_at desc)
      from architecture.inquiries where not done),'[]');
  end if;
  if p_op='inquiry_done' and p_agency='ambientar' then update architecture.inquiries set done=true where id=(p->>'id')::uuid; return '{"ok":true}'; end if;
  raise exception 'bad_operation';
end $$;

create function public.ambientar_worker(p_op text, p jsonb default '{}') returns jsonb language plpgsql security definer set search_path='' as $$
declare j architecture.studio_jobs;
begin
  if not public.ambientar_app_key_ok() or not exists(select 1 from architecture.app_credentials c where c.app='ambientar_worker'
     and c.key_hash = encode(sha256(convert_to(coalesce(current_setting('request.headers',true)::jsonb ->> 'x-ambientar-worker',''),'UTF8')),'hex')) then
    raise insufficient_privilege using message='Access denied';
  end if;
  if p_op='beat' then
    insert into architecture.studio_worker(name,info,seen_at) values(left(p->>'worker',60),p->'info',now())
      on conflict (name) do update set info=excluded.info, seen_at=now();
    return '{"ok":true}';
  end if;
  if p_op='claim' then
    update architecture.studio_jobs set status='failed',message='El equipo se detuvo varias veces con este trabajo.',updated_at=now()
      where status='running' and lease_until < now() and attempts >= 3;
    update architecture.studio_jobs set status='running',attempts=attempts+1,worker=left(p->>'worker',60),lease_until=now()+interval '5 minutes',updated_at=now()
      where id=(select id from architecture.studio_jobs where status='queued' or (status='running' and lease_until < now()) order by created_at limit 1 for update skip locked)
      returning * into j;
    if not found then return null; end if;
    return architecture.studio_job_json(j);
  end if;
  -- everything else is tied to a job this worker currently holds
  select * into j from architecture.studio_jobs where id=(p->>'job')::uuid and worker=p->>'worker' and status='running';
  if not found then raise exception 'job_not_held'; end if;
  if p_op='progress' then
    update architecture.studio_jobs set progress=(p->>'progress')::int,message=left(p->>'message',200),lease_until=now()+interval '5 minutes',updated_at=now() where id=j.id;
    return '{"ok":true}';
  end if;
  if p_op='complete' then
    update architecture.studio_jobs set status='done',progress=100,message='',output=p->'output',lease_until=null,updated_at=now() where id=j.id;
    return '{"ok":true}';
  end if;
  if p_op='fail' then
    update architecture.studio_jobs set status=case when (p->>'retry')::boolean and attempts < 3 then 'queued' else 'failed' end,
      message=left(p->>'error',300),lease_until=null,updated_at=now() where id=j.id;
    return '{"ok":true}';
  end if;
  if p_op in ('file_new','chunk_put','chunk_get','file_done','file_meta') then
    return architecture.studio_file_op(p_op,j.agency_id,p,true);
  end if;
  raise exception 'bad_operation';
end $$;

create function public.ambientar_public(p_op text, p jsonb default '{}') returns jsonb language plpgsql security definer set search_path='' as $$
declare f architecture.studio_files;
begin
  if not public.ambientar_app_key_ok() then raise insufficient_privilege using message='Access denied'; end if;
  if p_op in ('file_meta','chunk_get') then
    select * into f from architecture.studio_files where id=(p->>'id')::uuid and public and done;
    if not found then return null; end if;
    return architecture.studio_file_op(p_op,f.agency_id,p,false);
  end if;
  if p_op='inquiry' then
    if (select count(*) from architecture.inquiries where created_at > now() - interval '1 hour') >= 20
       or (select count(*) from architecture.inquiries where not done) >= 500 then raise exception 'busy'; end if;
    insert into architecture.inquiries(name,contact,message,service,source)
      values(left(p->>'name',120),left(p->>'contact',160),left(coalesce(p->>'message',''),1500),left(coalesce(p->>'service',''),120),left(coalesce(p->>'source',''),80));
    return '{"ok":true}';
  end if;
  if p_op='inquiry_ready' then return '{"ok":true}'; end if;
  raise exception 'bad_operation';
end $$;

revoke all on function architecture.studio_job_json(architecture.studio_jobs), architecture.studio_file_json(architecture.studio_files), architecture.studio_file_op(text,text,jsonb,boolean) from public, anon, authenticated;
revoke all on function public.ambientar_studio(text,text,jsonb) from public, anon, service_role;
grant execute on function public.ambientar_studio(text,text,jsonb) to authenticated;
revoke all on function public.ambientar_worker(text,jsonb), public.ambientar_public(text,jsonb) from public, service_role;
grant execute on function public.ambientar_worker(text,jsonb), public.ambientar_public(text,jsonb) to anon;
notify pgrst,'reload schema';
