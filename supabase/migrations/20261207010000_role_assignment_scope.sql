begin;

alter table public.roles
  add constraint roda_roles_server_id_key unique (server_id, id);

-- Existing inconsistent rows can be audited separately. New assignments
-- must refer to a role and a member in the same server.
alter table public.member_roles
  add constraint roda_role_assignment_server_fk
    foreign key (server_id, role_id) references public.roles(server_id, id)
    on delete cascade not valid,
  add constraint roda_role_assignment_member_fk
    foreign key (server_id, user_id) references public.members(server_id, user_id)
    on delete cascade not valid;

create index roda_role_assignment_server_member_idx on public.member_roles(server_id, user_id);
create index roda_role_assignment_server_role_idx on public.member_roles(server_id, role_id);

create function public.roda_set_member_role(target_server uuid, target_member uuid, target_role uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not public.is_admin(target_server) then
    raise exception 'Apenas administradores podem alterar cargos' using errcode = '42501';
  end if;

  if exists (select 1 from public.servers where id = target_server and owner = target_member) then
    raise exception 'O cargo do dono é fixo' using errcode = '42501';
  end if;

  -- Serialize updates to this member and protect against concurrent removal.
  perform 1 from public.members where server_id = target_server and user_id = target_member for update;
  if not found then
    raise exception 'Membro não encontrado no servidor' using errcode = '23503';
  end if;

  if target_role is not null and not exists (
    select 1 from public.roles where server_id = target_server and id = target_role
  ) then
    raise exception 'Cargo não encontrado no servidor' using errcode = '23503';
  end if;

  delete from public.member_roles where server_id = target_server and user_id = target_member;
  if target_role is not null then
    insert into public.member_roles(server_id,user_id,role_id)
    values (target_server,target_member,target_role);
  end if;
end;
$$;

revoke all on function public.roda_set_member_role(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.roda_set_member_role(uuid,uuid,uuid) to authenticated;

commit;
