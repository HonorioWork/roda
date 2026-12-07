begin;

-- Role priority controls display order. Authorization still derives from
-- server membership and the existing explicit channel grants.
create function public.roda_reorder_roles(target_server uuid, ordered_ids uuid[], expected_ids uuid[])
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  current_ids uuid[];
begin
  if not public.is_admin(target_server) then
    raise exception 'Apenas administradores podem ordenar cargos' using errcode = '42501';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(target_server::text, 7619));
  perform 1 from public.roles where server_id = target_server order by id for update;
  select coalesce(array_agg(id order by position desc, id), array[]::uuid[])
    into current_ids from public.roles where server_id = target_server;
  if expected_ids is distinct from current_ids then
    raise exception 'A lista de cargos mudou' using errcode = '40001';
  end if;
  if ordered_ids is null or cardinality(ordered_ids) <> cardinality(current_ids)
    or not (ordered_ids @> current_ids and current_ids @> ordered_ids) then
    raise exception 'Ordem inválida para este servidor' using errcode = '22023';
  end if;
  update public.roles role
    set position = cardinality(ordered_ids) + 1 - item.priority::integer
    from unnest(ordered_ids) with ordinality as item(id,priority)
    where role.server_id = target_server and role.id = item.id
      and role.position is distinct from cardinality(ordered_ids) + 1 - item.priority::integer;
end;
$$;

revoke all on function public.roda_reorder_roles(uuid,uuid[],uuid[]) from public,anon,authenticated;
grant execute on function public.roda_reorder_roles(uuid,uuid[],uuid[]) to authenticated;

create schema if not exists roda_internal;
create function roda_internal.keep_role_server()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if old.server_id is distinct from new.server_id then
    raise exception 'Um cargo não pode mudar de servidor' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function roda_internal.keep_role_server() from public,anon,authenticated;
create trigger roda_keep_role_server before update of server_id on public.roles
  for each row execute function roda_internal.keep_role_server();

revoke all on schema roda_internal from public,anon,authenticated;
create function roda_internal.record_role_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  before_row jsonb;
  after_row jsonb;
  actor uuid := auth.uid();
  changed_server uuid;
begin
  if actor is null then
    return null;
  end if;
  if tg_op <> 'INSERT' then
    before_row := to_jsonb(old);
  end if;
  if tg_op <> 'DELETE' then
    after_row := to_jsonb(new);
  end if;
  changed_server := coalesce(after_row->>'server_id', before_row->>'server_id')::uuid;
  -- A server delete cascades through roles and the server's audit rows.
  if exists (select 1 from public.servers where id = changed_server) then
    insert into public.audit_log(server_id,actor_id,action,target_type,target_id,changes)
    values (
      changed_server, actor, lower(tg_op), tg_table_name,
      coalesce(after_row->>'id',before_row->>'id',after_row->>'user_id',before_row->>'user_id'),
      jsonb_build_object('antes',before_row,'depois',after_row)
    );
  end if;
  return null;
end;
$$;

revoke all on function roda_internal.record_role_change() from public,anon,authenticated;
revoke insert on public.audit_log from authenticated;
drop policy audit_insert_actor on public.audit_log;

create trigger roda_audit_roles after insert or update or delete on public.roles
  for each row execute function roda_internal.record_role_change();
create trigger roda_audit_member_roles after insert or delete on public.member_roles
  for each row execute function roda_internal.record_role_change();

commit;
