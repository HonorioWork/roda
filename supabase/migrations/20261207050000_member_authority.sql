begin;

create function roda_internal.keep_member_authority()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  owner_id uuid;
begin
  if tg_op='UPDATE' and (new.user_id is distinct from old.user_id or new.server_id is distinct from old.server_id) then
    raise exception 'A associação de um membro não pode ser transferida' using errcode='23514';
  end if;
  -- Account/server maintenance and cascades without an end-user JWT are trusted.
  if actor is not null then
    select owner into owner_id from public.servers
    where id=case when tg_op='DELETE' then old.server_id else new.server_id end;
    if owner_id is not null then
      if tg_op='DELETE' then
        if old.user_id=owner_id or (old.role='admin' and actor not in (owner_id,old.user_id)) then
          raise exception 'Sem permissão para remover este membro' using errcode='42501';
        end if;
      elsif new.user_id=owner_id and new.role<>'admin' then
        raise exception 'A autoridade do dono não pode ser removida' using errcode='42501';
      elsif tg_op='INSERT' then
        if new.role='admin' and actor<>owner_id then
          raise exception 'Apenas o dono pode conceder administração' using errcode='42501';
        end if;
      elsif old.role is distinct from new.role and actor<>owner_id then
        raise exception 'Apenas o dono pode alterar a administração' using errcode='42501';
      end if;
    end if;
  end if;
  if tg_op='DELETE' then return old; end if;
  return new;
end;
$$;
revoke all on function roda_internal.keep_member_authority() from public,anon,authenticated;
create trigger roda_keep_member_authority before insert or update or delete on public.members
  for each row execute function roda_internal.keep_member_authority();

commit;
