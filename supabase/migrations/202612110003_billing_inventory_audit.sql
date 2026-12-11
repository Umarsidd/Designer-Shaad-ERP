-- Business settings, immutable issued invoices, payments, inventory, and audit trail.

create sequence if not exists public.invoice_number_seq;
create sequence if not exists public.receipt_number_seq;

alter table public.profiles add column if not exists is_active boolean not null default true;
create or replace function public.is_admin()
returns boolean language sql stable security definer
set search_path = pg_catalog, public
as $$ select exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin' and p.is_active) $$;
create or replace function public.is_manager()
returns boolean language sql stable security definer
set search_path = pg_catalog, public
as $$ select exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'manager' and p.is_active) $$;

alter table public.customers add column if not exists gstin text;
alter table public.customers add column if not exists state_code text;
alter table public.customers add column if not exists whatsapp_opt_in boolean not null default false;
alter table public.customers add column if not exists whatsapp_opt_in_at timestamptz;
alter table public.customers add column if not exists whatsapp_opt_out_at timestamptz;
alter table public.customers add column if not exists opening_balance numeric(14,2) not null default 0;

create table if not exists public.business_settings (
  id smallint primary key default 1 check (id = 1),
  business_name text not null default 'DESIGNER SHAAD',
  address text,
  phone text,
  email text,
  gst_registered boolean not null default false,
  gstin text,
  state_code text,
  invoice_prefix text not null default 'DS',
  invoice_terms text,
  signature_name text,
  updated_by uuid references public.profiles(id),
  updated_at timestamptz not null default now(),
  check (gstin is null or char_length(gstin) = 15),
  check (state_code is null or state_code ~ '^[0-9]{2}$')
);
insert into public.business_settings (id) values (1) on conflict (id) do nothing;

create table if not exists public.invoice_templates (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  invoice_type text not null check (invoice_type in ('gst', 'non_gst')),
  layout jsonb not null default '{}'::jsonb,
  is_default boolean not null default false,
  is_active boolean not null default true,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists invoice_templates_one_default_type_idx on public.invoice_templates(invoice_type) where is_default;

create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(),
  invoice_number text not null unique,
  invoice_type text not null check (invoice_type in ('gst', 'non_gst')),
  status text not null default 'issued' check (status in ('draft', 'issued', 'cancelled')),
  customer_id uuid not null references public.customers(id) on delete restrict,
  customer_name text not null,
  customer_address text,
  customer_gstin text,
  customer_state_code text,
  supply_type text check (supply_type is null or supply_type in ('intra','inter')),
  place_of_supply_state_code text check (place_of_supply_state_code is null or place_of_supply_state_code ~ '^[0-9]{2}$'),
  business_name text not null,
  business_address text,
  business_gstin text,
  business_state_code text,
  invoice_date date not null default current_date,
  due_date date,
  subtotal numeric(14,2) not null check (subtotal >= 0),
  discount_total numeric(14,2) not null default 0 check (discount_total >= 0),
  taxable_total numeric(14,2) not null default 0 check (taxable_total >= 0),
  cgst_total numeric(14,2) not null default 0 check (cgst_total >= 0),
  sgst_total numeric(14,2) not null default 0 check (sgst_total >= 0),
  igst_total numeric(14,2) not null default 0 check (igst_total >= 0),
  grand_total numeric(14,2) not null check (grand_total >= 0),
  amount_received numeric(14,2) not null default 0 check (amount_received >= 0),
  template_snapshot jsonb not null default '{}'::jsonb,
  terms_snapshot text,
  cancelled_at timestamptz,
  cancelled_by uuid references public.profiles(id),
  cancellation_reason text,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (amount_received <= grand_total),
  check (status <> 'cancelled' or (cancelled_at is not null and cancellation_reason is not null))
);
create index if not exists invoices_customer_date_idx on public.invoices(customer_id, invoice_date desc);
create index if not exists invoices_date_status_idx on public.invoices(invoice_date desc, status);

create table if not exists public.invoice_items (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices(id) on delete cascade,
  description text not null check (char_length(description) between 1 and 200),
  hsn_sac text,
  quantity numeric(12,3) not null check (quantity > 0),
  unit text not null default 'pcs',
  rate numeric(14,2) not null check (rate >= 0),
  discount numeric(14,2) not null default 0 check (discount >= 0),
  taxable_value numeric(14,2) not null check (taxable_value >= 0),
  tax_rate numeric(5,2) not null default 0 check (tax_rate between 0 and 100),
  cgst numeric(14,2) not null default 0,
  sgst numeric(14,2) not null default 0,
  igst numeric(14,2) not null default 0,
  line_total numeric(14,2) not null check (line_total >= 0)
);
create index if not exists invoice_items_invoice_idx on public.invoice_items(invoice_id);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  receipt_number text not null unique,
  invoice_id uuid not null references public.invoices(id) on delete restrict,
  amount numeric(14,2) not null check (amount > 0),
  mode text not null check (mode in ('cash', 'upi', 'bank_transfer', 'other')),
  reference text,
  remarks text,
  received_at timestamptz not null default now(),
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);
create index if not exists payments_invoice_date_idx on public.payments(invoice_id, received_at desc);

create table if not exists public.inventory_items (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  category text not null check (char_length(category) between 1 and 80),
  unit text not null default 'pcs',
  quantity numeric(14,3) not null default 0 check (quantity >= 0),
  low_stock_threshold numeric(14,3) not null default 0 check (low_stock_threshold >= 0),
  purchase_price numeric(14,2) not null default 0 check (purchase_price >= 0),
  supplier text,
  is_active boolean not null default true,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists inventory_items_category_idx on public.inventory_items(category, name);

create table if not exists public.inventory_movements (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.inventory_items(id) on delete restrict,
  order_item_id uuid references public.order_items(id) on delete set null,
  movement_type text not null check (movement_type in ('received', 'used', 'adjustment')),
  quantity numeric(14,3) not null check (quantity > 0),
  order_id uuid references public.orders(id) on delete set null,
  reference text,
  remarks text,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);
create index if not exists inventory_movements_item_date_idx on public.inventory_movements(item_id, created_at desc);

create table if not exists public.audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles(id),
  action text not null,
  entity text not null,
  entity_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists audit_logs_created_idx on public.audit_logs(created_at desc);
create index if not exists audit_logs_entity_idx on public.audit_logs(entity, entity_id, created_at desc);

alter table public.business_settings enable row level security;
alter table public.invoice_templates enable row level security;
alter table public.invoices enable row level security;
alter table public.invoice_items enable row level security;
alter table public.payments enable row level security;
alter table public.inventory_items enable row level security;
alter table public.inventory_movements enable row level security;
alter table public.audit_logs enable row level security;

create policy "admins manage business settings" on public.business_settings for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "admins manage invoice templates" on public.invoice_templates for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "admins read invoices" on public.invoices for select to authenticated using (public.is_admin());
create policy "admins read invoice items" on public.invoice_items for select to authenticated using (public.is_admin());
create policy "admins read payments" on public.payments for select to authenticated using (public.is_admin());
create policy "admins manage inventory items" on public.inventory_items for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "admins read inventory movements" on public.inventory_movements for select to authenticated using (public.is_admin());
create policy "admins read audit logs" on public.audit_logs for select to authenticated using (public.is_admin());

grant select, insert, update, delete on public.business_settings, public.invoice_templates, public.inventory_items to authenticated;
grant select on public.invoices, public.invoice_items, public.payments, public.inventory_movements, public.audit_logs to authenticated;
revoke all on public.business_settings, public.invoice_templates, public.invoices, public.invoice_items, public.payments,
  public.inventory_items, public.inventory_movements, public.audit_logs from anon;
revoke all on sequence public.invoice_number_seq, public.receipt_number_seq, public.audit_logs_id_seq from anon, authenticated;

create or replace function public.write_audit(p_action text, p_entity text, p_entity_id text, p_details jsonb default '{}'::jsonb)
returns void language plpgsql security definer set search_path = pg_catalog, public
as $$
begin
  insert into public.audit_logs(actor_id, action, entity, entity_id, details)
  values (auth.uid(), p_action, p_entity, p_entity_id, coalesce(p_details, '{}'::jsonb));
end $$;
revoke all on function public.write_audit(text, text, text, jsonb) from public, anon, authenticated;

create or replace function public.create_invoice(p_customer_id uuid, p_invoice_type text, p_due_date date, p_items jsonb, p_supply_type text default null, p_place_of_supply_state_code text default null, p_template_id uuid default null)
returns jsonb language plpgsql security definer set search_path = pg_catalog, public
as $$
declare
  customer_row public.customers%rowtype;
  settings_row public.business_settings%rowtype;
  template_row public.invoice_templates%rowtype;
  invoice_row public.invoices%rowtype;
  line jsonb;
  qty numeric(12,3);
  unit_rate numeric(14,2);
  line_discount numeric(14,2);
  tax numeric(5,2);
  taxable numeric(14,2);
  cg numeric(14,2);
  sg numeric(14,2);
  ig numeric(14,2);
  line_sum numeric(14,2);
  subtotal_sum numeric(14,2) := 0;
  discount_sum numeric(14,2) := 0;
  taxable_sum numeric(14,2) := 0;
  cgst_sum numeric(14,2) := 0;
  sgst_sum numeric(14,2) := 0;
  igst_sum numeric(14,2) := 0;
  grand_sum numeric(14,2) := 0;
  line_count integer;
  invoice_prefix text;
begin
  if auth.uid() is null or not public.is_admin() then raise exception 'Admin access required' using errcode = '42501'; end if;
  if p_invoice_type not in ('gst', 'non_gst') then raise exception 'Invalid invoice type' using errcode = '22023'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' then raise exception 'Invoice needs at least one line item' using errcode = '22023'; end if;
  line_count := jsonb_array_length(p_items);
  if line_count < 1 or line_count > 50 then raise exception 'Invoice must have between 1 and 50 line items' using errcode = '22023'; end if;
  select * into customer_row from public.customers where id = p_customer_id;
  if not found then raise exception 'Customer not found' using errcode = '22023'; end if;
  select * into settings_row from public.business_settings where id = 1;
  if not found then raise exception 'Configure business settings first' using errcode = '22023'; end if;
  if p_invoice_type = 'gst' and (not settings_row.gst_registered or settings_row.gstin is null or settings_row.state_code is null) then
    raise exception 'GST billing is disabled until business GST registration and state are configured' using errcode = '22023';
  end if;
  if p_invoice_type = 'gst' and customer_row.state_code is null then raise exception 'Customer state is required for a GST invoice' using errcode = '22023'; end if;
  if p_invoice_type = 'gst' and (p_supply_type is null or p_supply_type not in ('intra','inter') or p_place_of_supply_state_code is null or p_place_of_supply_state_code !~ '^[0-9]{2}$') then
    raise exception 'Select the verified supply type and place-of-supply state for this transaction' using errcode = '22023';
  end if;
  if p_template_id is not null then
    select * into template_row from public.invoice_templates where id = p_template_id and is_active and invoice_type = p_invoice_type;
    if not found then raise exception 'Select an active template for this invoice type' using errcode = '22023'; end if;
  else
    select * into template_row from public.invoice_templates where is_default and is_active and invoice_type = p_invoice_type limit 1;
  end if;

  for line in select value from jsonb_array_elements(p_items)
  loop
    if nullif(btrim(line ->> 'description'), '') is null then raise exception 'Each line item needs a description' using errcode = '22023'; end if;
    qty := coalesce(nullif(line ->> 'quantity', '')::numeric, 0);
    unit_rate := coalesce(nullif(line ->> 'rate', '')::numeric, 0);
    line_discount := coalesce(nullif(line ->> 'discount', '')::numeric, 0);
    tax := coalesce(nullif(line ->> 'tax_rate', '')::numeric, 0);
    if qty <= 0 or qty > 100000 or unit_rate < 0 or line_discount < 0 or tax < 0 or tax > 100 then
      raise exception 'Check invoice quantity, rate, discount, and tax rate' using errcode = '22023';
    end if;
    subtotal_sum := subtotal_sum + round(qty * unit_rate, 2);
    taxable := round(qty * unit_rate - line_discount, 2);
    if taxable < 0 then raise exception 'A line discount cannot exceed its line amount' using errcode = '22023'; end if;
    discount_sum := discount_sum + line_discount;
    if p_invoice_type = 'gst' then
      if p_supply_type = 'intra' then
        cg := round(taxable * tax / 200, 2); sg := cg; ig := 0;
      else
        cg := 0; sg := 0; ig := round(taxable * tax / 100, 2);
      end if;
    else
      tax := 0; cg := 0; sg := 0; ig := 0;
    end if;
    line_sum := taxable + cg + sg + ig;
    taxable_sum := taxable_sum + taxable; cgst_sum := cgst_sum + cg; sgst_sum := sgst_sum + sg; igst_sum := igst_sum + ig;
    grand_sum := grand_sum + line_sum;
  end loop;

  invoice_prefix := coalesce(nullif(settings_row.invoice_prefix, ''), 'DS');
  insert into public.invoices (
    invoice_number, invoice_type, customer_id, customer_name, customer_address, customer_gstin, customer_state_code,
    business_name, business_address, business_gstin, business_state_code, supply_type, place_of_supply_state_code, due_date, subtotal, discount_total,
    taxable_total, cgst_total, sgst_total, igst_total, grand_total, template_snapshot, terms_snapshot, created_by
  ) values (
    invoice_prefix || '-' || to_char(current_date, 'YYYY') || '-' || lpad(nextval('public.invoice_number_seq')::text, 6, '0'),
    p_invoice_type, customer_row.id, customer_row.name, customer_row.address, customer_row.gstin, customer_row.state_code,
    settings_row.business_name, settings_row.address, settings_row.gstin, settings_row.state_code, case when p_invoice_type='gst' then p_supply_type else null end, case when p_invoice_type='gst' then p_place_of_supply_state_code else null end, p_due_date,
    subtotal_sum, discount_sum, taxable_sum, cgst_sum, sgst_sum, igst_sum, grand_sum,
    coalesce(template_row.layout, '{}'::jsonb) || jsonb_build_object('template_name', template_row.name), settings_row.invoice_terms, auth.uid()
  ) returning * into invoice_row;

  for line in select value from jsonb_array_elements(p_items)
  loop
    qty := (line ->> 'quantity')::numeric; unit_rate := (line ->> 'rate')::numeric;
    line_discount := coalesce(nullif(line ->> 'discount', '')::numeric, 0);
    tax := coalesce(nullif(line ->> 'tax_rate', '')::numeric, 0);
    taxable := round(qty * unit_rate - line_discount, 2);
    if p_invoice_type = 'gst' and p_supply_type = 'intra' then
      cg := round(taxable * tax / 200, 2); sg := cg; ig := 0;
    elsif p_invoice_type = 'gst' then cg := 0; sg := 0; ig := round(taxable * tax / 100, 2);
    else cg := 0; sg := 0; ig := 0; tax := 0;
    end if;
    insert into public.invoice_items(invoice_id, description, hsn_sac, quantity, unit, rate, discount, taxable_value, tax_rate, cgst, sgst, igst, line_total)
    values (invoice_row.id, left(btrim(line ->> 'description'), 200), nullif(btrim(line ->> 'hsn_sac'), ''), qty,
      coalesce(nullif(btrim(line ->> 'unit'), ''), 'pcs'), unit_rate, line_discount, taxable, tax, cg, sg, ig, taxable + cg + sg + ig);
  end loop;
  perform public.write_audit('invoice_issued', 'invoice', invoice_row.id::text, jsonb_build_object('invoice_number', invoice_row.invoice_number, 'type', p_invoice_type, 'total', grand_sum));
  return jsonb_build_object('id', invoice_row.id, 'invoice_number', invoice_row.invoice_number, 'grand_total', grand_sum, 'status', invoice_row.status);
end $$;
revoke all on function public.create_invoice(uuid, text, date, jsonb, text, text, uuid) from public, anon;
grant execute on function public.create_invoice(uuid, text, date, jsonb, text, text, uuid) to authenticated;

create or replace function public.record_invoice_payment(p_invoice_id uuid, p_amount numeric, p_mode text, p_reference text default null, p_remarks text default null, p_received_at timestamptz default now())
returns jsonb language plpgsql security definer set search_path = pg_catalog, public
as $$
declare
  invoice_row public.invoices%rowtype;
  received numeric(14,2);
  payment_id uuid;
  receipt text;
begin
  if auth.uid() is null or not public.is_admin() then raise exception 'Admin access required' using errcode = '42501'; end if;
  if p_amount is null or p_amount <= 0 or p_mode not in ('cash', 'upi', 'bank_transfer', 'other') then
    raise exception 'Enter a positive payment and valid mode' using errcode = '22023';
  end if;
  select * into invoice_row from public.invoices where id = p_invoice_id for update;
  if not found or invoice_row.status <> 'issued' then raise exception 'Only issued invoices can receive payments' using errcode = '22023'; end if;
  select coalesce(sum(amount), 0) into received from public.payments where invoice_id = p_invoice_id;
  if received + p_amount > invoice_row.grand_total then raise exception 'Payment exceeds the remaining balance' using errcode = '22023'; end if;
  receipt := 'DSR-' || to_char(current_date, 'YYYY') || '-' || lpad(nextval('public.receipt_number_seq')::text, 6, '0');
  insert into public.payments(receipt_number, invoice_id, amount, mode, reference, remarks, received_at, created_by)
  values (receipt, p_invoice_id, round(p_amount, 2), p_mode, nullif(left(p_reference, 120), ''), nullif(left(p_remarks, 500), ''), coalesce(p_received_at, now()), auth.uid()) returning id into payment_id;
  update public.invoices set amount_received = received + round(p_amount, 2), updated_at = now() where id = p_invoice_id;
  perform public.write_audit('payment_recorded', 'payment', payment_id::text, jsonb_build_object('invoice_id', p_invoice_id, 'amount', round(p_amount, 2), 'mode', p_mode));
  return jsonb_build_object('id', payment_id, 'receipt_number', receipt, 'amount_received', received + round(p_amount, 2), 'remaining', invoice_row.grand_total - received - round(p_amount, 2));
end $$;
revoke all on function public.record_invoice_payment(uuid, numeric, text, text, text, timestamptz) from public, anon;
grant execute on function public.record_invoice_payment(uuid, numeric, text, text, text, timestamptz) to authenticated;

create or replace function public.cancel_invoice(p_invoice_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = pg_catalog, public
as $$
declare invoice_row public.invoices%rowtype;
begin
  if auth.uid() is null or not public.is_admin() then raise exception 'Admin access required' using errcode = '42501'; end if;
  if nullif(btrim(p_reason), '') is null or char_length(p_reason) > 500 then raise exception 'A cancellation reason is required' using errcode = '22023'; end if;
  select * into invoice_row from public.invoices where id = p_invoice_id for update;
  if not found or invoice_row.status <> 'issued' then raise exception 'Only issued invoices can be cancelled' using errcode = '22023'; end if;
  update public.invoices set status='cancelled', cancelled_at=now(), cancelled_by=auth.uid(), cancellation_reason=btrim(p_reason), updated_at=now() where id=p_invoice_id;
  perform public.write_audit('invoice_cancelled', 'invoice', p_invoice_id::text, jsonb_build_object('invoice_number', invoice_row.invoice_number, 'reason', btrim(p_reason)));
end $$;
revoke all on function public.cancel_invoice(uuid, text) from public, anon;
grant execute on function public.cancel_invoice(uuid, text) to authenticated;

create or replace function public.apply_inventory_movement(p_item_id uuid, p_type text, p_quantity numeric, p_order_id uuid default null, p_reference text default null, p_remarks text default null, p_order_item_id uuid default null)
returns jsonb language plpgsql security definer set search_path = pg_catalog, public
as $$
declare
  item_row public.inventory_items%rowtype;
  delta numeric(14,3);
  movement_id uuid;
begin
  if auth.uid() is null or not public.is_admin() then raise exception 'Admin access required' using errcode = '42501'; end if;
  if p_type not in ('received','used','adjustment') or p_quantity is null or p_quantity <= 0 then raise exception 'Enter a positive quantity and valid stock movement' using errcode = '22023'; end if;
  select * into item_row from public.inventory_items where id=p_item_id and is_active for update;
  if not found then raise exception 'Active stock item not found' using errcode = '22023'; end if;
  if p_order_item_id is not null and not exists(select 1 from public.order_items i where i.id=p_order_item_id and (p_order_id is null or i.order_id=p_order_id)) then
    raise exception 'Garment must belong to the selected order' using errcode = '22023';
  end if;
  delta := case when p_type='received' then p_quantity when p_type='used' then -p_quantity else p_quantity - item_row.quantity end;
  if item_row.quantity + delta < 0 then raise exception 'Stock quantity cannot become negative' using errcode = '22023'; end if;
  insert into public.inventory_movements(item_id,movement_type,quantity,order_id,order_item_id,reference,remarks,created_by)
  values (p_item_id,p_type,p_quantity,p_order_id,p_order_item_id,nullif(left(p_reference,120),''),nullif(left(p_remarks,500),''),auth.uid()) returning id into movement_id;
  update public.inventory_items set quantity=item_row.quantity+delta, updated_at=now() where id=p_item_id;
  perform public.write_audit('inventory_'||p_type, 'inventory_item', p_item_id::text, jsonb_build_object('movement_id', movement_id, 'quantity', p_quantity, 'new_stock', item_row.quantity+delta));
  return jsonb_build_object('movement_id',movement_id,'new_stock',item_row.quantity+delta);
end $$;
revoke all on function public.apply_inventory_movement(uuid, text, numeric, uuid, text, text, uuid) from public, anon;
grant execute on function public.apply_inventory_movement(uuid, text, numeric, uuid, text, text, uuid) to authenticated;

create or replace function public.create_inventory_item(p_name text, p_category text, p_unit text, p_initial_quantity numeric, p_threshold numeric, p_purchase_price numeric, p_supplier text)
returns uuid language plpgsql security definer set search_path = pg_catalog, public
as $$
declare item_id uuid;
begin
  if auth.uid() is null or not public.is_admin() then raise exception 'Admin access required' using errcode = '42501'; end if;
  if nullif(btrim(p_name),'') is null or char_length(p_name)>120 or coalesce(p_initial_quantity,0)<0 or coalesce(p_threshold,0)<0 or coalesce(p_purchase_price,0)<0 then
    raise exception 'Check the stock item details' using errcode = '22023';
  end if;
  insert into public.inventory_items(name,category,unit,quantity,low_stock_threshold,purchase_price,supplier,created_by)
  values (btrim(p_name),coalesce(nullif(btrim(p_category),''),'Other'),coalesce(nullif(btrim(p_unit),''),'pcs'),0,
    coalesce(p_threshold,0),coalesce(p_purchase_price,0),nullif(left(p_supplier,120),''),auth.uid()) returning id into item_id;
  if coalesce(p_initial_quantity,0)>0 then
    insert into public.inventory_movements(item_id,movement_type,quantity,reference,remarks,created_by)
    values(item_id,'received',p_initial_quantity,'Opening stock','Initial quantity recorded during item setup',auth.uid());
    update public.inventory_items set quantity=p_initial_quantity where id=item_id;
  end if;
  perform public.write_audit('inventory_item_created','inventory_item',item_id::text,jsonb_build_object('initial_quantity',coalesce(p_initial_quantity,0)));
  return item_id;
end $$;
revoke all on function public.create_inventory_item(text, text, text, numeric, numeric, numeric, text) from public, anon;
grant execute on function public.create_inventory_item(text, text, text, numeric, numeric, numeric, text) to authenticated;

create or replace function public.log_order_update(p_order_id uuid, p_status text, p_note text, p_is_public boolean default false)
returns uuid language plpgsql security definer set search_path = pg_catalog, public
as $$
declare order_row public.orders%rowtype; update_id uuid;
begin
  if auth.uid() is null then raise exception 'Staff authentication required' using errcode = '42501'; end if;
  select * into order_row from public.orders where id=p_order_id for update;
  if not found or not (public.is_admin() or (public.is_manager() and order_row.assigned_to=auth.uid())) then
    raise exception 'You cannot update this order' using errcode = '42501';
  end if;
  if nullif(btrim(p_status),'') is null or char_length(p_status)>80 or char_length(coalesce(p_note,''))>1000 then
    raise exception 'Check the update status and note' using errcode = '22023';
  end if;
  insert into public.order_updates(order_id,status,note,is_public,created_by)
  values (p_order_id,btrim(p_status),nullif(btrim(p_note),''),coalesce(p_is_public,false),auth.uid()) returning id into update_id;
  perform public.write_audit('order_stage_updated','order',p_order_id::text,jsonb_build_object('status',btrim(p_status),'public',coalesce(p_is_public,false)));
  return update_id;
end $$;
revoke all on function public.log_order_update(uuid, text, text, boolean) from public, anon;
grant execute on function public.log_order_update(uuid, text, text, boolean) to authenticated;

create table if not exists public.garment_stage_updates (
  id uuid primary key default gen_random_uuid(),
  garment_id uuid not null references public.order_items(id) on delete cascade,
  status text not null check (char_length(status) between 1 and 80),
  note text check (note is null or char_length(note) <= 1000),
  is_public boolean not null default false,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);
create index if not exists garment_stage_updates_item_idx on public.garment_stage_updates(garment_id,created_at desc);
alter table public.garment_stage_updates enable row level security;
create policy "staff read assigned garment stages" on public.garment_stage_updates for select to authenticated
  using (public.is_admin() or exists (select 1 from public.order_items i join public.orders o on o.id=i.order_id where i.id=garment_id and o.assigned_to=auth.uid()));
grant select on public.garment_stage_updates to authenticated;
revoke all on public.garment_stage_updates from anon;

create or replace function public.update_garment_stage(p_garment_id uuid, p_status text, p_note text default null, p_is_public boolean default false)
returns uuid language plpgsql security definer set search_path = pg_catalog, public
as $$
declare item_row public.order_items%rowtype; order_row public.orders%rowtype; stage_id uuid; public_status text;
begin
  if auth.uid() is null then raise exception 'Staff authentication required' using errcode='42501'; end if;
  select i.* into item_row from public.order_items i where i.id=p_garment_id for update;
  if not found then raise exception 'Garment not found' using errcode='22023'; end if;
  select * into order_row from public.orders o where o.id=item_row.order_id for update;
  if not (public.is_admin() or (public.is_manager() and order_row.assigned_to=auth.uid())) then
    raise exception 'You cannot update this garment' using errcode='42501';
  end if;
  if nullif(btrim(p_status),'') is null or char_length(p_status)>80 or char_length(coalesce(p_note,''))>1000 then
    raise exception 'Check the garment stage and note' using errcode='22023';
  end if;
  update public.order_items set status=btrim(p_status),updated_at=now() where id=p_garment_id;
  insert into public.garment_stage_updates(garment_id,status,note,is_public,created_by)
    values(p_garment_id,btrim(p_status),nullif(btrim(p_note),''),coalesce(p_is_public,false),auth.uid()) returning id into stage_id;
  if coalesce(p_is_public,false) then
    public_status := item_row.garment_name || ': ' || btrim(p_status);
    insert into public.order_updates(order_id,status,note,is_public,created_by)
      values(item_row.order_id,left(public_status,80),nullif(btrim(p_note),''),true,auth.uid());
  end if;
  perform public.write_audit('garment_stage_updated','garment',p_garment_id::text,jsonb_build_object('status',btrim(p_status),'public',coalesce(p_is_public,false)));
  return stage_id;
end $$;
revoke all on function public.update_garment_stage(uuid,text,text,boolean) from public,anon;
grant execute on function public.update_garment_stage(uuid,text,text,boolean) to authenticated;

-- Deny direct changes to issued invoices and append-only payments/movements; use the checked RPCs above.
revoke insert, update, delete on public.invoices, public.invoice_items, public.payments, public.inventory_movements from authenticated;
grant insert, update, delete on public.inventory_items, public.business_settings, public.invoice_templates to authenticated;

-- Manager updates are created through log_order_update, which validates assignment and records the audit event.
revoke insert on public.order_updates from authenticated;
