-- Existing channels remain visible to server members.
alter table public.channels add column is_private boolean not null default false;
alter table public.channels add constraint channels_server_id_id_key unique (server_id,id);

create table public.channel_access_members (
  server_id uuid not null,
  channel_id uuid not null,
  user_id uuid not null,
  primary key (channel_id,user_id),
  foreign key (server_id,channel_id) references public.channels(server_id,id) on delete cascade,
  foreign key (server_id,user_id) references public.members(server_id,user_id) on delete cascade
);
create index channel_access_members_membership_idx on public.channel_access_members(server_id,user_id);
alter table public.channel_access_members enable row level security;
revoke all on public.channel_access_members from anon, authenticated;
grant select, insert, delete on public.channel_access_members to authenticated;
create policy channel_access_admin on public.channel_access_members for all to authenticated
  using (public.is_admin(server_id)) with check (public.is_admin(server_id));

create function public.keep_roda_channel_server()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if old.server_id is distinct from new.server_id then
    raise exception 'Um canal não pode ser transferido para outro servidor' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function public.keep_roda_channel_server() from public,anon,authenticated;
create trigger keep_roda_channel_server before update of server_id
  on public.channels for each row execute function public.keep_roda_channel_server();

-- Static query with the caller identity from the authenticated session.
-- The table lookup must bypass channels RLS to avoid policy recursion.
create function public.can_read_roda_channel(target_channel uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.channels c
    where c.id = target_channel
      and public.is_member(c.server_id)
      and (
        not c.is_private or public.is_admin(c.server_id)
        or exists (
          select 1 from public.channel_access_members access
          where access.channel_id = c.id and access.user_id = (select auth.uid())
        )
      )
  );
$$;
revoke all on function public.can_read_roda_channel(uuid) from public,anon,authenticated;
grant execute on function public.can_read_roda_channel(uuid) to authenticated;

alter policy channels_read_members on public.channels using (public.can_read_roda_channel(id));

-- Metadata and legacy policies that resolve the server through a channel
-- must not reveal its server ID to a caller without channel access.
create or replace function public.channel_server(target_channel uuid)
returns uuid language sql stable security definer set search_path = ''
as $$
  select c.server_id from public.channels c
  where c.id = target_channel and public.can_read_roda_channel(c.id);
$$;

-- Restrictive policies also cover existing permissive owner/admin write paths.
create policy enforce_private_message_access on public.messages as restrictive for all to authenticated
  using (public.can_read_roda_channel(channel_id)) with check (public.can_read_roda_channel(channel_id));
create policy enforce_private_call_presence on public.call_presence as restrictive for all to authenticated
  using (public.can_read_roda_channel(channel_id)) with check (public.can_read_roda_channel(channel_id));
create policy enforce_private_voice_state on public.voice_states as restrictive for all to authenticated
  using (public.can_read_roda_channel(channel_id)) with check (public.can_read_roda_channel(channel_id));
create policy enforce_private_read_state on public.read_states as restrictive for all to authenticated
  using (public.can_read_roda_channel(channel_id)) with check (public.can_read_roda_channel(channel_id));

-- An attachment reference cannot grant a reader access to someone else's
-- upload. NOT VALID keeps historical rows intact while enforcing new writes.
alter table public.messages add constraint messages_attachment_sender_path
  check (attachment_path is null or split_part(attachment_path,'/',1) = user_id::text) not valid;
alter table public.direct_messages add constraint direct_messages_attachment_sender_path
  check (attachment_path is null or split_part(attachment_path,'/',1) = sender_id::text) not valid;

create function public.keep_roda_message_scope()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if old.channel_id is distinct from new.channel_id
     or old.user_id is distinct from new.user_id
     or old.attachment_path is distinct from new.attachment_path then
    raise exception 'O canal, o autor e o arquivo da mensagem são imutáveis' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function public.keep_roda_message_scope() from public,anon,authenticated;
create trigger keep_roda_message_scope before update of channel_id,user_id,attachment_path
  on public.messages for each row execute function public.keep_roda_message_scope();

alter policy roda_message_files_read_allowed on storage.objects using (
  bucket_id = 'message-files' and (
    (storage.foldername(name))[1] = (select auth.uid()::text)
    or exists (select 1 from public.messages m
               where m.attachment_path = storage.objects.name and public.can_read_roda_channel(m.channel_id)
                 and (storage.foldername(name))[1] = m.user_id::text)
    or exists (select 1 from public.direct_messages dm
               where dm.attachment_path = storage.objects.name and (select auth.uid()) in (dm.sender_id, dm.recipient_id)
                 and (storage.foldername(name))[1] = dm.sender_id::text)
  )
);
