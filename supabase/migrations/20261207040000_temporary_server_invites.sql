begin;

create table public.roda_server_invites (
  code uuid primary key default gen_random_uuid(),
  server_id uuid not null references public.servers(id) on delete cascade,
  duration_hours integer not null check (duration_hours in (1,24,168)),
  max_uses integer not null check (max_uses in (1,5,25)),
  used integer not null default 0 check (used >= 0 and used <= max_uses),
  created_at timestamptz not null default now()
);
create index roda_server_invites_server_idx on public.roda_server_invites(server_id,created_at desc);
alter table public.roda_server_invites enable row level security;
revoke all on public.roda_server_invites from public,anon,authenticated;
grant select,delete on public.roda_server_invites to authenticated;
grant insert(server_id,duration_hours,max_uses) on public.roda_server_invites to authenticated;
create policy roda_server_invites_admin on public.roda_server_invites for all to authenticated
  using (public.is_admin(server_id)) with check (public.is_admin(server_id));

create or replace function public.join_by_code(code text)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  target uuid;
  normalized text := lower(trim(code));
  invite public.roda_server_invites%rowtype;
begin
  if actor is null then
    raise exception 'Entre na sua conta para usar o convite' using errcode='42501';
  end if;
  if normalized ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    select i.* into invite from public.roda_server_invites i where i.code=normalized::uuid for update;
    if found then
      if invite.created_at + make_interval(hours=>invite.duration_hours) <= clock_timestamp() then
        raise exception 'Convite inválido ou expirado';
      end if;
      if exists(select 1 from public.members where server_id=invite.server_id and user_id=actor) then
        return invite.server_id;
      end if;
      if invite.used >= invite.max_uses then
        raise exception 'Convite inválido ou expirado';
      end if;
      insert into public.members(server_id,user_id,role) values (invite.server_id,actor,'member')
        on conflict (server_id,user_id) do nothing;
      if found then
        update public.roda_server_invites i set used=i.used+1 where i.code=invite.code;
      end if;
      return invite.server_id;
    end if;
  end if;
  select id into target from public.servers where lower(invite_code)=normalized;
  if target is null then raise exception 'Convite inválido ou expirado'; end if;
  insert into public.members(server_id,user_id,role) values(target,actor,'member')
    on conflict (server_id,user_id) do nothing;
  return target;
end;
$$;
revoke all on function public.join_by_code(text) from public,anon,authenticated;
grant execute on function public.join_by_code(text) to authenticated;

commit;
