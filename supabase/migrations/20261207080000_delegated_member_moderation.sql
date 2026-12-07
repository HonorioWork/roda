begin;

alter table public.roles add column can_moderate_members boolean not null default false;

create function roda_internal.member_role_rank(target_server uuid, target_member uuid)
returns bigint language sql stable security definer set search_path = ''
as $$
  select coalesce(max(r.position)::bigint, -2147483649)
  from public.roles r join public.member_roles mr on mr.server_id=r.server_id and mr.role_id=r.id
  where mr.server_id=target_server and mr.user_id=target_member;
$$;
revoke all on function roda_internal.member_role_rank(uuid,uuid) from public,anon,authenticated;

-- The caller is derived from the session. This is also used directly by RLS.
create function public.roda_can_remove_member(target_server uuid,target_member uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists(
    select 1 from public.servers s
    join public.members actor on actor.server_id=s.id and actor.user_id=auth.uid()
    join public.members subject on subject.server_id=s.id and subject.user_id=target_member
    where s.id=target_server and subject.user_id<>s.owner and (
      actor.user_id=subject.user_id or actor.user_id=s.owner or
      (subject.role<>'admin' and (
        actor.role='admin' or (
          (select max(r.position)::bigint
            from public.member_roles mr join public.roles r on r.server_id=mr.server_id and r.id=mr.role_id
            where mr.server_id=s.id and mr.user_id=actor.user_id and r.can_moderate_members)
          >roda_internal.member_role_rank(s.id,subject.user_id)
        )
      ))
    )
  );
$$;
revoke all on function public.roda_can_remove_member(uuid,uuid) from public,anon,authenticated;
grant execute on function public.roda_can_remove_member(uuid,uuid) to authenticated;

alter policy members_delete_self_or_admin on public.members
  using (public.roda_can_remove_member(server_id,user_id));

-- Delegated authority cannot be created or promoted by an administrator.
create function roda_internal.keep_moderation_role_authority()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := auth.uid();
begin
  if tg_op='DELETE' then
    if actor is not null and old.can_moderate_members and
      exists(select 1 from public.servers where id=old.server_id and owner<>actor) then
      raise exception 'Apenas o dono pode excluir cargos de moderação' using errcode='42501';
    end if;
    return old;
  end if;
  if actor is null or exists(select 1 from public.servers where id=new.server_id and owner=actor) then
    return new;
  end if;
  if tg_op='INSERT' then
    if new.can_moderate_members then
      raise exception 'Apenas o dono pode conceder moderação' using errcode='42501';
    end if;
  elsif new.can_moderate_members is distinct from old.can_moderate_members or
    (new.position is distinct from old.position and exists(
      select 1 from public.roles where server_id=new.server_id and can_moderate_members
    )) then
    raise exception 'Apenas o dono pode mudar a hierarquia de moderação' using errcode='42501';
  end if;
  return new;
end;
$$;
revoke all on function roda_internal.keep_moderation_role_authority() from public,anon,authenticated;
create trigger roda_keep_moderation_role_authority before insert or update or delete on public.roles
  for each row execute function roda_internal.keep_moderation_role_authority();

create function roda_internal.keep_moderation_assignment()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is not null and
    not exists(select 1 from public.servers where id=new.server_id and owner=auth.uid()) and
    exists(select 1 from public.roles r where r.id=new.role_id and r.server_id=new.server_id and r.can_moderate_members) then
    raise exception 'Apenas o dono pode atribuir cargos de moderação' using errcode='42501';
  end if;
  return new;
end;
$$;
revoke all on function roda_internal.keep_moderation_assignment() from public,anon,authenticated;
create trigger roda_keep_moderation_assignment before insert on public.member_roles
  for each row execute function roda_internal.keep_moderation_assignment();

create trigger roda_audit_member_removal after delete on public.members
  for each row execute function roda_internal.record_role_change();

create or replace function public.roda_member_can_enter_voice(target_channel uuid, target_member uuid)
returns boolean language plpgsql stable security definer set search_path = ''
as $$
declare
  target_server uuid;
  actor uuid := auth.uid();
begin
  select server_id into target_server from public.channels where id=target_channel and kind='voice';
  if target_server is null or not (
    public.is_admin(target_server) or (
      public.is_member(target_server) and roda_internal.channel_access_for(target_channel,actor) and exists(
        select 1 from public.audit_log a where a.server_id=target_server and a.actor_id=actor
          and a.target_type='members' and a.action='delete' and a.target_id=target_member::text
          and a.created_at>now()-interval '1 minute'
      )
    )
  ) then
    raise exception 'Sem permissão para revisar essa sala' using errcode='42501';
  end if;
  return roda_internal.channel_access_for(target_channel,target_member);
end;
$$;

commit;
