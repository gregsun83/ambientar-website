-- Photos uploaded from the dashboard. NOT applied to production until Greg approves it.
-- Writing needs a signed-in member of the workspace plus the application key; reading needs the application key (the site serves the photo publicly by random id).
create table architecture.media (
  id uuid primary key,
  agency_id text not null check (agency_id in ('ambientar','ambientar_demo')),
  data text not null check (length(data) <= 2700000),
  created_at timestamptz not null default now()
);
alter table architecture.media enable row level security;
revoke all on architecture.media from public, anon, authenticated;

create function public.ambientar_app_key_ok() returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from architecture.app_credentials c where c.app='ambientar'
    and c.key_hash = encode(sha256(convert_to(coalesce(current_setting('request.headers',true)::jsonb ->> 'x-ambientar-key',''),'UTF8')),'hex'))
$$;
revoke all on function public.ambientar_app_key_ok() from public, anon, authenticated;

create function public.ambientar_media_put(p_agency text, p_id uuid, p_data text) returns void language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null or p_agency is null or p_agency not in ('ambientar','ambientar_demo') or not public.ambientar_app_key_ok()
     or not exists(select 1 from architecture.agency_members m where m.user_id=auth.uid() and m.agency_id=p_agency) then
    raise insufficient_privilege using message='Access denied';
  end if;
  if (select count(*) from architecture.media where agency_id=p_agency) >= 500 then raise exception 'Photo limit reached'; end if;
  insert into architecture.media(id,agency_id,data) values(p_id,p_agency,p_data);
end $$;

create function public.ambientar_media_get(p_id uuid) returns text language plpgsql stable security definer set search_path='' as $$
begin
  if not public.ambientar_app_key_ok() then raise insufficient_privilege using message='Access denied'; end if;
  return (select data from architecture.media where id=p_id);
end $$;

revoke all on function public.ambientar_media_put(text,uuid,text) from public, anon, service_role;
grant execute on function public.ambientar_media_put(text,uuid,text) to authenticated;
revoke all on function public.ambientar_media_get(uuid) from public, service_role;
grant execute on function public.ambientar_media_get(uuid) to anon, authenticated;
notify pgrst,'reload schema';
