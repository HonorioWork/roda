-- Keep associations inside the channel's server, including for API writes.
alter table public.categories
  add constraint categories_server_id_id_key unique (server_id, id);

alter table public.channels add column category_id uuid;
alter table public.channels
  add constraint channels_category_same_server_fkey
  foreign key (server_id, category_id) references public.categories(server_id, id)
  on delete set null (category_id);
create index channels_category_lookup_idx on public.channels(server_id, category_id)
  where category_id is not null;

create function public.reorder_roda_categories(target_server uuid, ordered_ids uuid[])
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  expected integer;
  affected integer;
begin
  if not public.is_admin(target_server) then
    raise exception 'Somente administradores podem ordenar categorias' using errcode = '42501';
  end if;

  select count(*) into expected from public.categories where server_id = target_server;
  if ordered_ids is null or cardinality(ordered_ids) <> expected then
    raise exception 'A lista de categorias está desatualizada' using errcode = '22023';
  end if;

  update public.categories as category
     set position = (entry.ordinal - 1)::integer
    from unnest(ordered_ids) with ordinality as entry(id, ordinal)
   where category.server_id = target_server and category.id = entry.id;
  get diagnostics affected = row_count;
  if affected <> expected then
    raise exception 'A lista de categorias está desatualizada' using errcode = '22023';
  end if;
end;
$$;
revoke all on function public.reorder_roda_categories(uuid, uuid[]) from public, anon, authenticated;
grant execute on function public.reorder_roda_categories(uuid, uuid[]) to authenticated;
