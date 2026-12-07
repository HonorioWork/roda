begin;

create table roda_internal.soundboard_budget (
  bucket text primary key,
  next_at timestamptz not null default '-infinity'
);
revoke all on roda_internal.soundboard_budget from public,anon,authenticated;

create function public.roda_take_soundboard_budget(actor uuid, room_name text)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare
  actor_bucket text := 'actor:' || actor::text;
  room_bucket text := 'room:' || room_name;
  current_time_at timestamptz;
begin
  if actor is null or room_name is null or char_length(room_name) not between 36 and 76 then
    return false;
  end if;
  insert into roda_internal.soundboard_budget(bucket) values(actor_bucket),(room_bucket)
    on conflict(bucket) do nothing;
  perform 1 from roda_internal.soundboard_budget where bucket in (actor_bucket,room_bucket)
    order by bucket for update;
  current_time_at := clock_timestamp();
  if exists(select 1 from roda_internal.soundboard_budget
    where bucket in (actor_bucket,room_bucket) and next_at>current_time_at) then
    return false;
  end if;
  update roda_internal.soundboard_budget
    set next_at=current_time_at+case when bucket=actor_bucket then interval '2500 milliseconds' else interval '650 milliseconds' end
    where bucket in (actor_bucket,room_bucket);
  return true;
end;
$$;
revoke all on function public.roda_take_soundboard_budget(uuid,text) from public,anon,authenticated;
grant execute on function public.roda_take_soundboard_budget(uuid,text) to service_role;

commit;
