-- Designer Shaad ERP: Phase 1–3 foundation.
-- Apply in the Supabase SQL editor or with `supabase db push`.

create sequence if not exists public.order_number_seq;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null check (char_length(full_name) between 1 and 120),
  role text not null check (role in ('admin', 'manager')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  mobile text not null check (char_length(mobile) between 8 and 20),
  whatsapp text check (whatsapp is null or char_length(whatsapp) between 8 and 20),
  email text check (email is null or char_length(email) <= 254),
  address text check (address is null or char_length(address) <= 500),
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique,
  tracking_id text not null unique,
  customer_id uuid not null references public.customers(id) on delete restrict,
  title text not null check (char_length(title) between 1 and 160),
  description text check (description is null or char_length(description) <= 1000),
  status text not null default 'Order Confirmed',
  expected_delivery date,
  booking_date date not null default current_date,
  created_by uuid not null references public.profiles(id),
  assigned_to uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint valid_tracking_id check (tracking_id ~ '^[a-f0-9]{32}$')
);

create table if not exists public.order_updates (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  status text not null check (char_length(status) between 1 and 80),
  note text check (note is null or char_length(note) <= 1000),
  is_public boolean not null default false,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);

create index if not exists customers_name_idx on public.customers (name);
create index if not exists customers_mobile_idx on public.customers (mobile);
create index if not exists orders_customer_idx on public.orders (customer_id);
create index if not exists orders_assignee_created_idx on public.orders (assigned_to, created_at desc);
create index if not exists orders_created_idx on public.orders (created_at desc);
create index if not exists updates_order_created_idx on public.order_updates (order_id, created_at desc);
create index if not exists updates_public_order_idx on public.order_updates (order_id, created_at) where is_public;

create or replace function public.is_admin()
returns boolean language sql stable security definer
set search_path = pg_catalog, public
as $$ select exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin') $$;

create or replace function public.is_manager()
returns boolean language sql stable security definer
set search_path = pg_catalog, public
as $$ select exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'manager') $$;

revoke all on function public.is_admin() from public, anon;
revoke all on function public.is_manager() from public, anon;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.is_manager() to authenticated;

create or replace function public.set_order_identifiers()
returns trigger language plpgsql security definer
set search_path = pg_catalog, public
as $$
begin
  if new.order_number is null or new.order_number = '' then
    new.order_number := 'DS-' || to_char(current_date, 'YYYY') || '-' || lpad(nextval('public.order_number_seq')::text, 6, '0');
  end if;
  if new.tracking_id is null or new.tracking_id = '' then
    new.tracking_id := replace(gen_random_uuid()::text, '-', '');
  end if;
  return new;
end $$;

drop trigger if exists orders_set_identifiers on public.orders;
create trigger orders_set_identifiers before insert on public.orders
for each row execute function public.set_order_identifiers();
revoke all on function public.set_order_identifiers() from public, anon, authenticated;

create or replace function public.record_initial_order_update()
returns trigger language plpgsql security definer
set search_path = pg_catalog, public
as $$
begin
  insert into public.order_updates(order_id, status, is_public, created_by)
  values (new.id, new.status, true, new.created_by);
  return new;
end $$;

drop trigger if exists orders_initial_update on public.orders;
create trigger orders_initial_update after insert on public.orders
for each row execute function public.record_initial_order_update();
revoke all on function public.record_initial_order_update() from public, anon, authenticated;

create or replace function public.sync_order_status_from_update()
returns trigger language plpgsql security definer
set search_path = pg_catalog, public
as $$
begin
  update public.orders set status = new.status, updated_at = now() where id = new.order_id;
  return new;
end $$;

drop trigger if exists order_updates_sync_status on public.order_updates;
create trigger order_updates_sync_status after insert on public.order_updates
for each row execute function public.sync_order_status_from_update();
revoke all on function public.sync_order_status_from_update() from public, anon, authenticated;

alter table public.profiles enable row level security;
alter table public.customers enable row level security;
alter table public.orders enable row level security;
alter table public.order_updates enable row level security;

drop policy if exists "staff can read profiles" on public.profiles;
create policy "staff can read profiles" on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_admin());
drop policy if exists "admins manage profiles" on public.profiles;
create policy "admins manage profiles" on public.profiles for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "staff read relevant customers" on public.customers;
create policy "staff read relevant customers" on public.customers for select to authenticated
  using (public.is_admin() or created_by = auth.uid() or exists (
    select 1 from public.orders o where o.customer_id = customers.id and o.assigned_to = auth.uid()
  ));
drop policy if exists "staff create customers" on public.customers;
create policy "staff create customers" on public.customers for insert to authenticated
  with check ((public.is_admin() or public.is_manager()) and created_by = auth.uid());
drop policy if exists "admins update customers" on public.customers;
create policy "admins update customers" on public.customers for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
drop policy if exists "admins delete unused customers" on public.customers;
create policy "admins delete unused customers" on public.customers for delete to authenticated
  using (public.is_admin() and not exists (select 1 from public.orders o where o.customer_id = customers.id));

drop policy if exists "staff read assigned orders" on public.orders;
create policy "staff read assigned orders" on public.orders for select to authenticated
  using (public.is_admin() or (public.is_manager() and assigned_to = auth.uid()));
drop policy if exists "staff create orders" on public.orders;
create policy "staff create orders" on public.orders for insert to authenticated
  with check ((public.is_admin() or public.is_manager()) and created_by = auth.uid()
    and (public.is_admin() or assigned_to = auth.uid()));
drop policy if exists "admins update orders" on public.orders;
create policy "admins update orders" on public.orders for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
drop policy if exists "admins delete orders" on public.orders;
create policy "admins delete orders" on public.orders for delete to authenticated using (public.is_admin());

drop policy if exists "staff read order updates" on public.order_updates;
create policy "staff read order updates" on public.order_updates for select to authenticated
  using (public.is_admin() or exists (select 1 from public.orders o where o.id = order_id and o.assigned_to = auth.uid()));
drop policy if exists "admins publish updates" on public.order_updates;
create policy "admins publish updates" on public.order_updates for insert to authenticated
  with check (public.is_admin() and created_by = auth.uid());

grant select, insert, update, delete on public.profiles to authenticated;
grant select, insert, update, delete on public.customers to authenticated;
grant select, insert, update, delete on public.orders to authenticated;
grant select, insert on public.order_updates to authenticated;
grant usage, select on sequence public.order_number_seq to authenticated;
revoke all on public.profiles, public.customers, public.orders, public.order_updates from anon;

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

-- Bootstrap: create the first user in Supabase Auth, then run this once with that user's real UUID:
-- insert into public.profiles (id, full_name, role) values ('AUTH-USER-UUID', 'Studio Admin', 'admin');
