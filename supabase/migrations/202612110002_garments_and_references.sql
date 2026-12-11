-- Multi-garment bookings and private fitting reference photos.

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  garment_name text not null check (char_length(garment_name) between 1 and 160),
  category text not null check (char_length(category) between 1 and 80),
  fabric_details text check (fabric_details is null or char_length(fabric_details) <= 500),
  measurements jsonb not null default '{}'::jsonb check (jsonb_typeof(measurements) = 'object'),
  design_instructions text check (design_instructions is null or char_length(design_instructions) <= 1000),
  special_instructions text check (special_instructions is null or char_length(special_instructions) <= 1000),
  quantity integer not null default 1 check (quantity between 1 and 100),
  status text not null default 'Order Confirmed',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists order_items_order_idx on public.order_items (order_id, created_at);
alter table public.order_items enable row level security;

drop policy if exists "staff read assigned garment details" on public.order_items;
create policy "staff read assigned garment details" on public.order_items for select to authenticated
  using (public.is_admin() or exists (
    select 1 from public.orders o where o.id = order_items.order_id and public.is_manager() and o.assigned_to = auth.uid()
  ));
drop policy if exists "staff add garment details to own orders" on public.order_items;
create policy "staff add garment details to own orders" on public.order_items for insert to authenticated
  with check (exists (
    select 1 from public.orders o where o.id = order_items.order_id
      and ((public.is_admin() and o.created_by = auth.uid()) or (public.is_manager() and o.assigned_to = auth.uid()))
  ));
drop policy if exists "admins edit garment details" on public.order_items;
create policy "admins edit garment details" on public.order_items for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
drop policy if exists "admins delete garment details" on public.order_items;
create policy "admins delete garment details" on public.order_items for delete to authenticated
  using (public.is_admin());
grant select, insert, update, delete on public.order_items to authenticated;
revoke all on public.order_items from anon;

create or replace function public.create_order_with_garments(
  p_customer_id uuid,
  p_expected_delivery date,
  p_description text,
  p_garments jsonb
)
returns jsonb
language plpgsql
set search_path = pg_catalog, public
as $$
declare
  new_order public.orders%rowtype;
  garment jsonb;
  garment_count integer;
  order_title text;
  item_quantity integer;
begin
  if auth.uid() is null or not (public.is_admin() or public.is_manager()) then
    raise exception 'Staff authentication required' using errcode = '42501';
  end if;
  if p_garments is null or jsonb_typeof(p_garments) <> 'array' then
    raise exception 'Add at least one garment' using errcode = '22023';
  end if;
  garment_count := jsonb_array_length(p_garments);
  if garment_count < 1 or garment_count > 10 then
    raise exception 'An order must contain between 1 and 10 garment entries' using errcode = '22023';
  end if;
  if not exists (select 1 from public.customers c where c.id = p_customer_id) then
    raise exception 'Customer not found or not available to this staff account' using errcode = '42501';
  end if;
  if p_expected_delivery is not null and p_expected_delivery < current_date then
    raise exception 'Expected delivery date cannot be in the past' using errcode = '22023';
  end if;
  if p_description is not null and char_length(p_description) > 1000 then
    raise exception 'Order note is too long' using errcode = '22023';
  end if;

  order_title := coalesce(nullif(btrim(p_garments -> 0 ->> 'garment_name'), ''), 'Tailoring order');
  if garment_count > 1 then
    order_title := order_title || ' +' || (garment_count - 1)::text || ' more';
  end if;

  insert into public.orders (customer_id, title, description, expected_delivery, created_by, assigned_to)
  values (
    p_customer_id,
    left(order_title, 160),
    nullif(btrim(p_description), ''),
    p_expected_delivery,
    auth.uid(),
    case when public.is_manager() then auth.uid() else null end
  ) returning * into new_order;

  for garment in select value from jsonb_array_elements(p_garments)
  loop
    if nullif(btrim(garment ->> 'garment_name'), '') is null
       or nullif(btrim(garment ->> 'category'), '') is null then
      raise exception 'Each garment needs a name and category' using errcode = '22023';
    end if;
    begin
      item_quantity := coalesce(nullif(garment ->> 'quantity', '')::integer, 1);
    exception when invalid_text_representation then
      raise exception 'Garment quantity must be a whole number' using errcode = '22023';
    end;
    if item_quantity < 1 or item_quantity > 100 then
      raise exception 'Garment quantity must be between 1 and 100' using errcode = '22023';
    end if;
    insert into public.order_items (
      order_id, garment_name, category, fabric_details, measurements,
      design_instructions, special_instructions, quantity
    ) values (
      new_order.id,
      btrim(garment ->> 'garment_name'),
      btrim(garment ->> 'category'),
      nullif(btrim(garment ->> 'fabric_details'), ''),
      case when jsonb_typeof(garment -> 'measurements') = 'object' then garment -> 'measurements' else '{}'::jsonb end,
      nullif(btrim(garment ->> 'design_instructions'), ''),
      nullif(btrim(garment ->> 'special_instructions'), ''),
      item_quantity
    );
  end loop;

  return jsonb_build_object(
    'id', new_order.id,
    'order_number', new_order.order_number,
    'tracking_id', new_order.tracking_id,
    'garment_count', garment_count
  );
end;
$$;
revoke all on function public.create_order_with_garments(uuid, date, text, jsonb) from public, anon;
grant execute on function public.create_order_with_garments(uuid, date, text, jsonb) to authenticated;

create or replace function public.public_track_order(p_tracking_id text)
returns jsonb language sql stable security definer
set search_path = pg_catalog, public
as $$
  select jsonb_build_object(
    'order_number', o.order_number,
    'tracking_id', o.tracking_id,
    'customer_name', c.name,
    'title', o.title,
    'status', coalesce((
      select u.status from public.order_updates u where u.order_id = o.id and u.is_public
      order by u.created_at desc limit 1
    ), 'Order Confirmed'),
    'expected_delivery', o.expected_delivery,
    'booking_date', o.booking_date,
    'garments', coalesce((
      select jsonb_agg(jsonb_build_object(
        'name', i.garment_name,
        'category', i.category,
        'fabric_details', i.fabric_details,
        'quantity', i.quantity
      ) order by i.created_at)
      from public.order_items i where i.order_id = o.id
    ), '[]'::jsonb),
    'timeline', coalesce((
      select jsonb_agg(jsonb_build_object('status', u.status, 'note', u.note, 'created_at', u.created_at) order by u.created_at)
      from public.order_updates u where u.order_id = o.id and u.is_public
    ), '[]'::jsonb)
  )
  from public.orders o join public.customers c on c.id = o.customer_id
  where o.tracking_id = p_tracking_id and p_tracking_id ~ '^[a-f0-9]{32}$'
  limit 1
$$;
revoke all on function public.public_track_order(text) from public;
grant execute on function public.public_track_order(text) to anon, authenticated;

-- Private bucket: <order UUID>/<garment UUID>/<random file name>.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('order-references', 'order-references', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

drop policy if exists "staff read authorized order references" on storage.objects;
create policy "staff read authorized order references" on storage.objects for select to authenticated
  using (bucket_id = 'order-references' and exists (
    select 1 from public.orders o
    join public.order_items i on i.order_id = o.id
    where o.id::text = (storage.foldername(name))[1]
      and i.id::text = (storage.foldername(name))[2]
      and (public.is_admin() or (public.is_manager() and o.assigned_to = auth.uid()))
  ));
drop policy if exists "staff upload authorized order references" on storage.objects;
create policy "staff upload authorized order references" on storage.objects for insert to authenticated
  with check (bucket_id = 'order-references' and exists (
    select 1 from public.orders o
    join public.order_items i on i.order_id = o.id
    where o.id::text = (storage.foldername(name))[1]
      and i.id::text = (storage.foldername(name))[2]
      and (public.is_admin() or (public.is_manager() and o.assigned_to = auth.uid()))
  ));
drop policy if exists "admins remove order references" on storage.objects;
create policy "admins remove order references" on storage.objects for delete to authenticated
  using (bucket_id = 'order-references' and public.is_admin());
