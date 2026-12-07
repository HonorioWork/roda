begin;

alter table public.servers
  add column soundboard_mode text not null default 'members',
  add column soundboard_role_id uuid,
  add constraint roda_soundboard_mode_valid check (
    (soundboard_mode in ('members','disabled') and soundboard_role_id is null)
    or (soundboard_mode='role' and soundboard_role_id is not null)
  ),
  add constraint roda_soundboard_role_server_fk foreign key(id,soundboard_role_id)
    references public.roles(server_id,id) deferrable initially deferred;

create function public.roda_can_send_sound(target_channel uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists(
    select 1 from public.channels c
    join public.servers s on s.id=c.server_id
    where c.id=target_channel and c.kind='voice' and public.can_read_roda_channel(c.id)
      and (s.soundboard_mode='members' or (s.soundboard_mode='role' and (
        public.is_admin(c.server_id) or exists(
          select 1 from public.member_roles mr
          where mr.server_id=c.server_id and mr.user_id=auth.uid() and mr.role_id=s.soundboard_role_id
        )
      )))
  );
$$;
revoke all on function public.roda_can_send_sound(uuid) from public,anon,authenticated;
grant execute on function public.roda_can_send_sound(uuid) to authenticated;

commit;
