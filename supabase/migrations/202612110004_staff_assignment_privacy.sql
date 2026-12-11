-- Role-safe order assignment and customer private financial/consent fields.
-- The sensitive customer values remain in the existing row for database-side invoicing,
-- but PostgREST cannot select or write them directly.

-- Customer APIs expose only operational contact fields to staff.
revoke all on public.customers from public, anon, authenticated;
grant select (id,name,mobile,whatsapp,email,address,created_by,created_at,updated_at) on public.customers to authenticated;
grant delete on public.customers to authenticated;

revoke all on public.business_settings,public.invoice_templates,public.invoices,public.invoice_items,public.payments,
  public.inventory_items,public.inventory_movements,public.audit_logs,public.garment_stage_updates from public,anon,authenticated;
grant select,insert,update,delete on public.business_settings,public.invoice_templates,public.inventory_items to authenticated;
grant select on public.invoices,public.invoice_items,public.payments,public.inventory_movements,public.audit_logs,public.garment_stage_updates to authenticated;
revoke all on public.order_items from public,anon,authenticated;
grant select,insert,update,delete on public.order_items to authenticated;
revoke all on public.order_updates from public,anon,authenticated;
grant select on public.order_updates to authenticated;

create or replace function public.get_customers_private(p_customer_ids uuid[])
returns jsonb language plpgsql security definer set search_path = pg_catalog, public
as $$
declare result jsonb;
begin
  if auth.uid() is null or not public.is_admin() then raise exception 'Admin access required' using errcode='42501'; end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',c.id,'gstin',c.gstin,'state_code',c.state_code,'opening_balance',c.opening_balance,
    'whatsapp_opt_in',c.whatsapp_opt_in,'whatsapp_opt_in_at',c.whatsapp_opt_in_at,'whatsapp_opt_out_at',c.whatsapp_opt_out_at
  )), '[]'::jsonb) into result from public.customers c where c.id=any(coalesce(p_customer_ids,'{}'::uuid[]));
  return result;
end $$;
revoke all on function public.get_customers_private(uuid[]) from public,anon;
grant execute on function public.get_customers_private(uuid[]) to authenticated;

create or replace function public.get_customer_consent(p_customer_id uuid)
returns jsonb language plpgsql security definer set search_path = pg_catalog, public
as $$
declare result jsonb;
begin
  if auth.uid() is null or not public.is_admin() then raise exception 'Admin access required' using errcode='42501'; end if;
  select jsonb_build_object('whatsapp',c.whatsapp,'opt_in',c.whatsapp_opt_in,'opt_in_at',c.whatsapp_opt_in_at,'opt_out_at',c.whatsapp_opt_out_at)
  into result from public.customers c where c.id=p_customer_id;
  return result;
end $$;
revoke all on function public.get_customer_consent(uuid) from public,anon;
grant execute on function public.get_customer_consent(uuid) to authenticated;

create or replace function public.create_customer_record(
  p_name text,p_mobile text,p_whatsapp text,p_email text,p_address text,p_gstin text,p_state_code text,
  p_opening_balance numeric,p_whatsapp_opt_in boolean
)
returns uuid language plpgsql security definer set search_path = pg_catalog, public
as $$
declare customer_id uuid; admin_user boolean;
begin
  if auth.uid() is null or not (public.is_admin() or public.is_manager()) then raise exception 'Staff access required' using errcode='42501'; end if;
  if nullif(btrim(p_name),'') is null or char_length(p_name)>120 or p_mobile !~ '^\+?[0-9]{8,15}$' then
    raise exception 'Enter a customer name and a valid phone number' using errcode='22023';
  end if;
  if p_email is not null and char_length(p_email)>254 or p_address is not null and char_length(p_address)>500 then
    raise exception 'Customer contact details are too long' using errcode='22023';
  end if;
  if coalesce(p_whatsapp_opt_in,false) and nullif(p_whatsapp,'') is null then raise exception 'WhatsApp number required to record opt-in' using errcode='22023'; end if;
  if p_whatsapp is not null and p_whatsapp !~ '^\+?[0-9]{8,15}$' then raise exception 'WhatsApp number is invalid' using errcode='22023'; end if;
  admin_user := public.is_admin();
  if admin_user and p_gstin is not null and char_length(p_gstin)<>15 then raise exception 'GSTIN must be 15 characters' using errcode='22023'; end if;
  if admin_user and p_state_code is not null and p_state_code !~ '^[0-9]{2}$' then raise exception 'State code must contain two digits' using errcode='22023'; end if;
  insert into public.customers(name,mobile,whatsapp,email,address,created_by,gstin,state_code,opening_balance,whatsapp_opt_in,whatsapp_opt_in_at)
  values (btrim(p_name),p_mobile,nullif(p_whatsapp,''),nullif(p_email,''),nullif(p_address,''),auth.uid(),
    case when admin_user then nullif(upper(p_gstin),'') else null end,
    case when admin_user then nullif(p_state_code,'') else null end,
    case when admin_user then coalesce(p_opening_balance,0) else 0 end,
    coalesce(p_whatsapp_opt_in,false),case when coalesce(p_whatsapp_opt_in,false) then now() else null end)
  returning id into customer_id;
  perform public.write_audit('customer_created','customer',customer_id::text,jsonb_build_object('private_financial_fields_saved',admin_user,'whatsapp_opt_in',coalesce(p_whatsapp_opt_in,false)));
  return customer_id;
end $$;
revoke all on function public.create_customer_record(text,text,text,text,text,text,text,numeric,boolean) from public,anon;
grant execute on function public.create_customer_record(text,text,text,text,text,text,text,numeric,boolean) to authenticated;

create or replace function public.update_customer_record(
  p_customer_id uuid,p_name text,p_mobile text,p_whatsapp text,p_email text,p_address text,p_gstin text,p_state_code text,
  p_opening_balance numeric,p_whatsapp_opt_in boolean
)
returns void language plpgsql security definer set search_path = pg_catalog, public
as $$
declare previous public.customers%rowtype;
begin
  if auth.uid() is null or not public.is_admin() then raise exception 'Admin access required' using errcode='42501'; end if;
  if nullif(btrim(p_name),'') is null or char_length(p_name)>120 or p_mobile !~ '^\+?[0-9]{8,15}$' then raise exception 'Enter a name and valid phone number' using errcode='22023'; end if;
  if p_whatsapp is not null and p_whatsapp !~ '^\+?[0-9]{8,15}$' then raise exception 'WhatsApp number is invalid' using errcode='22023'; end if;
  if coalesce(p_whatsapp_opt_in,false) and nullif(p_whatsapp,'') is null then raise exception 'WhatsApp number required to record opt-in' using errcode='22023'; end if;
  if p_gstin is not null and char_length(p_gstin)<>15 then raise exception 'GSTIN must be 15 characters' using errcode='22023'; end if;
  if p_state_code is not null and p_state_code !~ '^[0-9]{2}$' then raise exception 'State code must contain two digits' using errcode='22023'; end if;
  select * into previous from public.customers where id=p_customer_id for update;
  if not found then raise exception 'Customer not found' using errcode='22023'; end if;
  update public.customers set name=btrim(p_name),mobile=p_mobile,whatsapp=nullif(p_whatsapp,''),email=nullif(p_email,''),address=nullif(p_address,''),
    gstin=nullif(upper(p_gstin),''),state_code=nullif(p_state_code,''),opening_balance=coalesce(p_opening_balance,0),
    whatsapp_opt_in=coalesce(p_whatsapp_opt_in,false),
    whatsapp_opt_in_at=case when coalesce(p_whatsapp_opt_in,false) then coalesce(previous.whatsapp_opt_in_at,now()) else previous.whatsapp_opt_in_at end,
    whatsapp_opt_out_at=case when not coalesce(p_whatsapp_opt_in,false) and previous.whatsapp_opt_in then now() else previous.whatsapp_opt_out_at end,
    updated_at=now() where id=p_customer_id;
  perform public.write_audit('customer_updated','customer',p_customer_id::text,jsonb_build_object('whatsapp_opt_in',coalesce(p_whatsapp_opt_in,false),'opening_balance',coalesce(p_opening_balance,0)));
end $$;
revoke all on function public.update_customer_record(uuid,text,text,text,text,text,text,text,numeric,boolean) from public,anon;
grant execute on function public.update_customer_record(uuid,text,text,text,text,text,text,text,numeric,boolean) to authenticated;

-- Replace the booking RPC with manager assignment support.
drop function if exists public.create_order_with_garments(uuid,date,text,jsonb);
create or replace function public.create_order_with_garments(
  p_customer_id uuid,p_expected_delivery date,p_description text,p_garments jsonb,p_assigned_to uuid
)
returns jsonb language plpgsql security definer set search_path = pg_catalog, public
as $$
declare new_order public.orders%rowtype; garment jsonb; garment_count integer; order_title text; item_quantity integer; assigned uuid;
begin
  if auth.uid() is null or not (public.is_admin() or public.is_manager()) then raise exception 'Staff authentication required' using errcode='42501'; end if;
  if p_garments is null or jsonb_typeof(p_garments)<>'array' then raise exception 'Add at least one garment' using errcode='22023'; end if;
  garment_count:=jsonb_array_length(p_garments);
  if garment_count<1 or garment_count>10 then raise exception 'An order must contain between 1 and 10 garment entries' using errcode='22023'; end if;
  if not exists(select 1 from public.customers c where c.id=p_customer_id) then raise exception 'Customer not found or unavailable' using errcode='42501'; end if;
  if public.is_manager() and not exists(
    select 1 from public.customers c where c.id=p_customer_id and (
      c.created_by=auth.uid() or exists(select 1 from public.orders o where o.customer_id=c.id and o.assigned_to=auth.uid())
    )
  ) then raise exception 'Customer is not available to this manager' using errcode='42501'; end if;
  if p_expected_delivery is not null and p_expected_delivery<current_date then raise exception 'Expected delivery date cannot be in the past' using errcode='22023'; end if;
  if p_description is not null and char_length(p_description)>1000 then raise exception 'Order note is too long' using errcode='22023'; end if;
  if public.is_admin() then
    assigned:=p_assigned_to;
    if assigned is not null and not exists(select 1 from public.profiles p where p.id=assigned and p.role='manager' and p.is_active) then raise exception 'Choose an active manager' using errcode='22023'; end if;
  else
    if p_assigned_to is not null and p_assigned_to<>auth.uid() then raise exception 'Managers can only assign their own bookings' using errcode='42501'; end if;
    assigned:=auth.uid();
  end if;
  order_title:=coalesce(nullif(btrim(p_garments->0->>'garment_name'),''),'Tailoring order');
  if garment_count>1 then order_title:=order_title||' +'||(garment_count-1)::text||' more'; end if;
  insert into public.orders(customer_id,title,description,expected_delivery,created_by,assigned_to)
    values(p_customer_id,left(order_title,160),nullif(btrim(p_description),''),p_expected_delivery,auth.uid(),assigned) returning * into new_order;
  for garment in select value from jsonb_array_elements(p_garments) loop
    if nullif(btrim(garment->>'garment_name'),'') is null or nullif(btrim(garment->>'category'),'') is null then raise exception 'Each garment needs a name and category' using errcode='22023'; end if;
    begin item_quantity:=coalesce(nullif(garment->>'quantity','')::integer,1);
    exception when invalid_text_representation then raise exception 'Garment quantity must be a whole number' using errcode='22023'; end;
    if item_quantity<1 or item_quantity>100 then raise exception 'Garment quantity must be between 1 and 100' using errcode='22023'; end if;
    insert into public.order_items(order_id,garment_name,category,fabric_details,measurements,design_instructions,special_instructions,quantity)
    values(new_order.id,btrim(garment->>'garment_name'),btrim(garment->>'category'),nullif(btrim(garment->>'fabric_details'),''),
      case when jsonb_typeof(garment->'measurements')='object' then garment->'measurements' else '{}'::jsonb end,
      nullif(btrim(garment->>'design_instructions'),''),nullif(btrim(garment->>'special_instructions'),''),item_quantity);
  end loop;
  perform public.write_audit('order_booked','order',new_order.id::text,jsonb_build_object('garment_count',garment_count,'assigned_to',assigned));
  return jsonb_build_object('id',new_order.id,'order_number',new_order.order_number,'tracking_id',new_order.tracking_id,'garment_count',garment_count);
end $$;
revoke all on function public.create_order_with_garments(uuid,date,text,jsonb,uuid) from public,anon;
grant execute on function public.create_order_with_garments(uuid,date,text,jsonb,uuid) to authenticated;

create or replace function public.assign_order_to_manager(p_order_id uuid,p_manager_id uuid default null)
returns void language plpgsql security definer set search_path = pg_catalog, public
as $$
begin
  if auth.uid() is null or not public.is_admin() then raise exception 'Admin access required' using errcode='42501'; end if;
  if p_manager_id is not null and not exists(select 1 from public.profiles p where p.id=p_manager_id and p.role='manager' and p.is_active) then
    raise exception 'Choose an active manager' using errcode='22023';
  end if;
  update public.orders set assigned_to=p_manager_id,updated_at=now() where id=p_order_id;
  if not found then raise exception 'Order not found' using errcode='22023'; end if;
  perform public.write_audit('order_assigned','order',p_order_id::text,jsonb_build_object('manager_id',p_manager_id));
end $$;
revoke all on function public.assign_order_to_manager(uuid,uuid) from public,anon;
grant execute on function public.assign_order_to_manager(uuid,uuid) to authenticated;

create or replace function public.set_manager_active(p_profile_id uuid,p_active boolean)
returns void language plpgsql security definer set search_path = pg_catalog, public
as $$
begin
  if auth.uid() is null or not public.is_admin() then raise exception 'Admin access required' using errcode='42501'; end if;
  update public.profiles set is_active=p_active,updated_at=now() where id=p_profile_id and role='manager';
  if not found then raise exception 'Only manager accounts can be changed here' using errcode='22023'; end if;
  perform public.write_audit(case when p_active then 'manager_activated' else 'manager_deactivated' end,'profile',p_profile_id::text,'{}'::jsonb);
end $$;
revoke all on function public.set_manager_active(uuid,boolean) from public,anon;
grant execute on function public.set_manager_active(uuid,boolean) to authenticated;

-- Staff accounts use a profile state to remove application access without deleting audit history.
alter table public.invoices add column if not exists order_id uuid references public.orders(id) on delete set null;
alter table public.invoices add column if not exists public_token text not null default replace(gen_random_uuid()::text,'-','');
alter table public.invoices add column if not exists business_signature text;
create unique index if not exists invoices_public_token_idx on public.invoices(public_token);
create index if not exists invoices_order_idx on public.invoices(order_id) where order_id is not null;

create or replace function public.attach_invoice_to_order(p_invoice_id uuid,p_order_id uuid)
returns void language plpgsql security definer set search_path = pg_catalog, public
as $$
declare invoice_row public.invoices%rowtype; order_row public.orders%rowtype;
begin
  if auth.uid() is null or not public.is_admin() then raise exception 'Admin access required' using errcode='42501'; end if;
  select * into invoice_row from public.invoices where id=p_invoice_id for update;
  if not found then raise exception 'Invoice not found' using errcode='22023'; end if;
  select * into order_row from public.orders where id=p_order_id;
  if not found then raise exception 'Order not found' using errcode='22023'; end if;
  if invoice_row.customer_id<>order_row.customer_id then raise exception 'Invoice and order must belong to the same customer' using errcode='22023'; end if;
  update public.invoices set order_id=p_order_id where id=p_invoice_id;
  perform public.write_audit('invoice_linked_to_order','invoice',p_invoice_id::text,jsonb_build_object('order_id',p_order_id));
end $$;
revoke all on function public.attach_invoice_to_order(uuid,uuid) from public,anon;
grant execute on function public.attach_invoice_to_order(uuid,uuid) to authenticated;

create or replace function public.public_invoice(p_token text)
returns jsonb language sql stable security definer set search_path = pg_catalog, public
as $$
  select jsonb_build_object(
    'invoice_number',i.invoice_number,'invoice_type',i.invoice_type,'status',i.status,'invoice_date',i.invoice_date,'due_date',i.due_date,
    'customer_name',i.customer_name,'customer_address',i.customer_address,'customer_gstin',i.customer_gstin,
    'supply_type',i.supply_type,'place_of_supply_state_code',i.place_of_supply_state_code,
    'business_name',i.business_name,'business_address',i.business_address,'business_gstin',i.business_gstin,'business_signature',i.business_signature,
    'subtotal',i.subtotal,'discount_total',i.discount_total,'taxable_total',i.taxable_total,'cgst_total',i.cgst_total,'sgst_total',i.sgst_total,'igst_total',i.igst_total,
    'grand_total',i.grand_total,'amount_received',i.amount_received,'terms',i.terms_snapshot,
    'items',coalesce((select jsonb_agg(jsonb_build_object('description',x.description,'hsn_sac',x.hsn_sac,'quantity',x.quantity,'unit',x.unit,'rate',x.rate,'discount',x.discount,'taxable_value',x.taxable_value,'tax_rate',x.tax_rate,'cgst',x.cgst,'sgst',x.sgst,'igst',x.igst,'line_total',x.line_total) order by x.id) from public.invoice_items x where x.invoice_id=i.id),'[]'::jsonb),
    'payments',coalesce((select jsonb_agg(jsonb_build_object('amount',p.amount,'mode',p.mode,'received_at',p.received_at) order by p.received_at) from public.payments p where p.invoice_id=i.id),'[]'::jsonb),
    'cancellation_reason',i.cancellation_reason
  )
  from public.invoices i
  where i.public_token=p_token and p_token ~ '^[a-f0-9]{32}$' and i.status in ('issued','cancelled')
  limit 1
$$;
revoke all on function public.public_invoice(text) from public;
grant execute on function public.public_invoice(text) to anon,authenticated;

create or replace function public.public_track_order(p_tracking_id text)
returns jsonb language sql stable security definer set search_path = pg_catalog, public
as $$
  select jsonb_build_object(
    'order_number',o.order_number,'tracking_id',o.tracking_id,'customer_name',c.name,'title',o.title,
    'status',coalesce((select u.status from public.order_updates u where u.order_id=o.id and u.is_public order by u.created_at desc limit 1),'Order Confirmed'),
    'expected_delivery',o.expected_delivery,'booking_date',o.booking_date,
    'invoice_token',(select i.public_token from public.invoices i where i.order_id=o.id and i.status in ('issued','cancelled') order by i.created_at desc limit 1),
    'garments',coalesce((select jsonb_agg(jsonb_build_object('name',i.garment_name,'category',i.category,'fabric_details',i.fabric_details,'quantity',i.quantity) order by i.created_at) from public.order_items i where i.order_id=o.id),'[]'::jsonb),
    'timeline',coalesce((select jsonb_agg(jsonb_build_object('status',u.status,'note',u.note,'created_at',u.created_at) order by u.created_at) from public.order_updates u where u.order_id=o.id and u.is_public),'[]'::jsonb)
  ) from public.orders o join public.customers c on c.id=o.customer_id
  where o.tracking_id=p_tracking_id and p_tracking_id ~ '^[a-f0-9]{32}$' limit 1
$$;
revoke all on function public.public_track_order(text) from public;
grant execute on function public.public_track_order(text) to anon,authenticated;

create or replace function public.snapshot_invoice_signature()
returns trigger language plpgsql security definer set search_path = pg_catalog, public
as $$
begin
  update public.invoices i set business_signature=s.signature_name from public.business_settings s where i.id=new.id and s.id=1;
  return new;
end $$;
drop trigger if exists invoices_snapshot_signature on public.invoices;
create trigger invoices_snapshot_signature after insert on public.invoices for each row execute function public.snapshot_invoice_signature();
revoke all on function public.snapshot_invoice_signature() from public,anon,authenticated;
