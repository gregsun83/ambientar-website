-- A server capability for Ambientar's two workspaces. No shared service-role key.
create table architecture.app_credentials (app text primary key, key_hash text not null);
alter table architecture.app_credentials enable row level security;
revoke all on architecture.app_credentials from public, anon, authenticated;
create function public.ambientar_command(p_op text,p_agency text,p_args jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  presented text := current_setting('request.headers',true)::jsonb ->> 'x-ambientar-key';
  item record;
begin
  if auth.uid() is null or not exists(select 1 from architecture.agency_members m where m.user_id=auth.uid() and m.agency_id=p_agency) or p_agency is null or p_agency not in ('ambientar','ambientar_demo') or presented is null or not exists
    (select 1 from architecture.app_credentials c where c.app='ambientar' and c.key_hash=encode(sha256(convert_to(presented,'UTF8')),'hex')) then
    raise insufficient_privilege using message='Access denied';
  end if;
  case p_op
    when 'membership' then return coalesce((select jsonb_agg(jsonb_build_object('agency_id',agency_id,'role',role)) from architecture.agency_members where agency_id in ('ambientar','ambientar_demo') and user_id=auth.uid()),'[]'::jsonb);
    when 'load' then return architecture.dash_load(p_agency);
    when 'save' then
      if exists(select 1 from jsonb_array_elements(p_args->'state'->'conversations') c where not exists(select 1 from jsonb_array_elements(p_args->'state'->'leads') l where l->>'id'=c->>'leadId')) then raise exception 'Conversation must reference a lead in this workspace'; end if;
      return architecture.dash_save(p_agency,p_args->'state',(p_args->>'revision')::bigint);
    when 'connections' then return coalesce((select jsonb_object_agg(provider,data) from architecture.account_connections where agency_id=p_agency),'{}'::jsonb);
    when 'update_connections' then
      for item in select key,value from jsonb_each(p_args) loop
        if item.value='null'::jsonb then delete from architecture.account_connections where agency_id=p_agency and provider=item.key;
        else insert into architecture.account_connections(agency_id,provider,data) values(p_agency,item.key,item.value)
          on conflict(agency_id,provider) do update set data=excluded.data,updated_at=now(); end if;
      end loop;
      return '{}'::jsonb;
    else raise exception 'Unknown operation';
  end case;
end $$;
revoke all on function public.ambientar_command(text,text,jsonb) from public, anon, service_role;
grant execute on function public.ambientar_command(text,text,jsonb) to authenticated;
notify pgrst,'reload schema';