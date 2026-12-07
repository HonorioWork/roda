begin;

alter table public.channels add column inherit_access boolean not null default true;
alter table public.channel_access_members add column allowed boolean not null default true;
grant update(allowed) on public.channel_access_members to authenticated;

create table public.roda_role_channel_access (
  id uuid primary key default gen_random_uuid(),
  server_id uuid not null,
  role_id uuid not null,
  category_id uuid,
  channel_id uuid,
  check (num_nonnulls(category_id,channel_id)=1),
  unique (category_id,role_id),
  unique (channel_id,role_id),
  foreign key (server_id,role_id) references public.roles(server_id,id) on delete cascade,
  foreign key (server_id,category_id) references public.categories(server_id,id) on delete cascade,
  foreign key (server_id,channel_id) references public.channels(server_id,id) on delete cascade
);
create index roda_role_channel_access_role_idx on public.roda_role_channel_access(server_id,role_id);
alter table public.roda_role_channel_access enable row level security;
revoke all on public.roda_role_channel_access from public,anon,authenticated;
grant select,insert,delete on public.roda_role_channel_access to authenticated;
create policy role_channel_access_admin on public.roda_role_channel_access for all to authenticated
  using (public.is_admin(server_id)) with check (public.is_admin(server_id));

-- All consumers use one rule. Membership and cross-server matches are explicit,
-- including for legacy member_roles rows created before its foreign keys.
create function roda_internal.channel_access_for(target_channel uuid, actor uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select coalesce((
    select case
      when member.role='admin' or not c.is_private then true
      else coalesce(
        (select a.allowed from public.channel_access_members a
          where a.channel_id=c.id and a.server_id=c.server_id and a.user_id=actor),
        exists (
          select 1 from public.member_roles mr
          join public.roda_role_channel_access ra on ra.server_id=mr.server_id and ra.role_id=mr.role_id
          where mr.server_id=c.server_id and mr.user_id=actor and
            (ra.channel_id=c.id or (c.inherit_access and ra.category_id=c.category_id))
        )
      )
    end
    from public.channels c
    join public.members member on member.server_id=c.server_id and member.user_id=actor
    where c.id=target_channel
  ), false);
$$;
revoke all on function roda_internal.channel_access_for(uuid,uuid) from public,anon,authenticated;

create or replace function public.can_read_roda_channel(target_channel uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select roda_internal.channel_access_for(target_channel, auth.uid());
$$;

-- LiveKit reconciliation calls this only as an authenticated administrator.
create function public.roda_member_can_enter_voice(target_channel uuid, target_member uuid)
returns boolean language plpgsql stable security definer set search_path = ''
as $$
declare
  target_server uuid;
begin
  select server_id into target_server from public.channels where id=target_channel and kind='voice';
  if target_server is null or not public.is_admin(target_server) then
    raise exception 'Somente administradores podem revisar essa sala' using errcode='42501';
  end if;
  return roda_internal.channel_access_for(target_channel,target_member);
end;
$$;
revoke all on function public.roda_member_can_enter_voice(uuid,uuid) from public,anon,authenticated;
grant execute on function public.roda_member_can_enter_voice(uuid,uuid) to authenticated;

create trigger roda_audit_role_grants after insert or delete on public.roda_role_channel_access
  for each row execute function roda_internal.record_role_change();
create trigger roda_audit_member_overrides after insert or update or delete on public.channel_access_members
  for each row execute function roda_internal.record_role_change();
create trigger roda_audit_channel_inheritance after update of inherit_access,is_private on public.channels
  for each row when (old.inherit_access is distinct from new.inherit_access or old.is_private is distinct from new.is_private)
  execute function roda_internal.record_role_change();

commit;
