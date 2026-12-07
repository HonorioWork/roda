begin;
create table public.roda_soundboard_sounds (
  id uuid primary key default gen_random_uuid(),
  server_id uuid not null references public.servers(id) on delete cascade,
  name text not null check(char_length(trim(name)) between 1 and 40),
  pcm text not null check(char_length(pcm) between 4 and 13336 and pcm ~ '^[A-Za-z0-9+/]+={0,2}$'),
  duration_ms integer not null check(duration_ms between 1 and 1250),
  created_at timestamptz not null default now()
);
create index roda_soundboard_sounds_server_idx on public.roda_soundboard_sounds(server_id,created_at);
alter table public.roda_soundboard_sounds enable row level security;
revoke all on public.roda_soundboard_sounds from public,anon,authenticated;
grant select(id,server_id,name,duration_ms,created_at), update(name), delete on public.roda_soundboard_sounds to authenticated;
create policy roda_soundboard_metadata on public.roda_soundboard_sounds for select to authenticated using(public.is_member(server_id));
create policy roda_soundboard_rename on public.roda_soundboard_sounds for update to authenticated
  using(public.is_admin(server_id)) with check(public.is_admin(server_id));
create policy roda_soundboard_delete on public.roda_soundboard_sounds for delete to authenticated using(public.is_admin(server_id));

create function public.roda_put_sound(target_server uuid, actor uuid, label text, audio text, milliseconds integer)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  sound_id uuid;
  audio_size integer;
begin
  if not exists(select 1 from public.members where server_id=target_server and user_id=actor and role='admin') then
    raise exception 'Sem permissão para cadastrar efeitos' using errcode='42501';
  end if;
  if audio is null or char_length(audio) not between 4 and 13336 or audio !~ '^[A-Za-z0-9+/]+={0,2}$' then
    raise exception 'Áudio inválido' using errcode='22023';
  end if;
  audio_size:=octet_length(decode(audio,'base64'));
  if audio_size not between 8 and 10000 or milliseconds is distinct from ceil(audio_size/8.0)::integer then
    raise exception 'Duração inválida' using errcode='22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(target_server::text,7620));
  if (select count(*) from public.roda_soundboard_sounds where server_id=target_server)>=12 then
    raise exception 'Limite de 12 efeitos por servidor' using errcode='23514';
  end if;
  insert into public.roda_soundboard_sounds(server_id,name,pcm,duration_ms)
    values(target_server,trim(label),audio,milliseconds) returning id into sound_id;
  return sound_id;
end;
$$;
revoke all on function public.roda_put_sound(uuid,uuid,text,text,integer) from public,anon,authenticated;
grant execute on function public.roda_put_sound(uuid,uuid,text,text,integer) to service_role;

create function public.roda_soundboard_pcm(target_channel uuid,target_sound uuid)
returns text language sql stable security definer set search_path='' as $$
  select e.pcm from public.roda_soundboard_sounds e
    join public.channels c on c.server_id=e.server_id and c.kind='voice'
    where c.id=target_channel and e.id=target_sound and public.can_read_roda_channel(c.id);
$$;
revoke all on function public.roda_soundboard_pcm(uuid,uuid) from public,anon,authenticated;
grant execute on function public.roda_soundboard_pcm(uuid,uuid) to authenticated;
commit;
