-- Designer Shaad: Voice-First Smart Tailoring Management System revamp.
-- Adds configurable 10-stage production workflow, order types & pricing fields,
-- material checklists, garment live camera photos, voice booking drafts,
-- WhatsApp Business notification queue/logs, and phone-verified public tracking.

-- 1. Extend orders & order_items for voice-first booking
alter table public.orders
  add column if not exists order_type text not null default 'Custom Made'
    check (order_type in ('Custom Made', 'Customer Fabric Stitching', 'Alteration')),
  add column if not exists material_checklist jsonb not null default '{}'::jsonb,
  add column if not exists total_amount numeric(14,2) not null default 0 check (total_amount >= 0),
  add column if not exists discount_amount numeric(14,2) not null default 0 check (discount_amount >= 0),
  add column if not exists tax_amount numeric(14,2) not null default 0 check (tax_amount >= 0),
  add column if not exists advance_paid numeric(14,2) not null default 0 check (advance_paid >= 0),
  add column if not exists balance_due numeric(14,2) not null default 0 check (balance_due >= 0),
  add column if not exists payment_mode text,
  add column if not exists urgency text not null default 'Normal' check (urgency in ('Normal', 'Urgent', 'Bridal / Event')),
  add column if not exists event_date date,
  add column if not exists voice_transcript text;

alter table public.order_items
  add column if not exists colour text,
  add column if not exists due_date date,
  add column if not exists material_notes text,
  add column if not exists item_price numeric(14,2) not null default 0 check (item_price >= 0);

-- 2. Extend customers for preferred language
alter table public.customers
  add column if not exists alternate_mobile text,
  add column if not exists preferred_language text not null default 'Hinglish';

-- 3. Configurable Production Stages (10 default stages)
create table if not exists public.production_stages (
  id uuid primary key default gen_random_uuid(),
  sort_order integer not null unique,
  internal_label text not null unique check (char_length(internal_label) between 1 and 80),
  customer_message text not null check (char_length(customer_message) between 1 and 300),
  notify_customer boolean not null default true,
  is_terminal boolean not null default false,
  is_active boolean not null default true,
  updated_at timestamptz not null default now()
);

insert into public.production_stages (sort_order, internal_label, customer_message, notify_customer, is_terminal)
values
  (1,  'Order Received',      'Your order has been booked successfully.', true, false),
  (2,  'Design Finalized',    'Your design and measurements have been confirmed.', true, false),
  (3,  'Material Ready',      'Material preparation for your garment is in progress.', true, false),
  (4,  'Cutting',             'Your garment has moved to the cutting stage.', true, false),
  (5,  'Stitching',           'Your garment is currently being stitched.', true, false),
  (6,  'Finishing',           'Your garment is in the finishing stage.', true, false),
  (7,  'Ironing',             'Your garment is being ironed and prepared.', true, false),
  (8,  'Quality Check',       'Your garment is undergoing its final quality check.', true, false),
  (9,  'Ready for Delivery',  'Good news! Your garment is ready for delivery.', true, false),
  (10, 'Delivered',           'Your order has been marked as delivered. Thank you.', true, true)
on conflict (internal_label) do nothing;

alter table public.production_stages enable row level security;
drop policy if exists "staff read production stages" on public.production_stages;
create policy "staff read production stages" on public.production_stages for select to authenticated
  using (public.is_admin() or public.is_manager());
drop policy if exists "admins manage production stages" on public.production_stages;
create policy "admins manage production stages" on public.production_stages for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
grant select on public.production_stages to authenticated;
grant insert, update, delete on public.production_stages to authenticated;
revoke all on public.production_stages from anon;

-- 4. Garment Live Camera Photos
create table if not exists public.garment_photos (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  order_item_id uuid references public.order_items(id) on delete cascade,
  stage_update_id uuid references public.garment_stage_updates(id) on delete set null,
  stage_label text,
  storage_path text not null,
  caption text check (caption is null or char_length(caption) <= 300),
  is_customer_shareable boolean not null default false,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);
create index if not exists garment_photos_order_idx on public.garment_photos (order_id, created_at desc);
create index if not exists garment_photos_item_idx on public.garment_photos (order_item_id, created_at desc);

alter table public.garment_photos enable row level security;
drop policy if exists "staff read garment photos" on public.garment_photos;
create policy "staff read garment photos" on public.garment_photos for select to authenticated
  using (public.is_admin() or exists (
    select 1 from public.orders o where o.id = garment_photos.order_id and public.is_manager() and o.assigned_to = auth.uid()
  ));
drop policy if exists "staff insert garment photos" on public.garment_photos;
create policy "staff insert garment photos" on public.garment_photos for insert to authenticated
  with check ((public.is_admin() or public.is_manager()) and created_by = auth.uid());
drop policy if exists "admins update garment photos" on public.garment_photos;
create policy "admins update garment photos" on public.garment_photos for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
drop policy if exists "admins delete garment photos" on public.garment_photos;
create policy "admins delete garment photos" on public.garment_photos for delete to authenticated
  using (public.is_admin());
grant select, insert, update, delete on public.garment_photos to authenticated;
revoke all on public.garment_photos from anon;

-- 5. WhatsApp Business Notifications Queue & Log
create table if not exists public.whatsapp_notifications (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  order_item_id uuid references public.order_items(id) on delete set null,
  stage_update_id uuid references public.garment_stage_updates(id) on delete set null,
  customer_id uuid not null references public.customers(id) on delete cascade,
  recipient_phone text not null,
  event_type text not null default 'stage_update' check (event_type in ('booking_confirmation', 'stage_update', 'photo_update', 'manual_retry')),
  stage_label text,
  template_name text,
  message_body text not null,
  media_path text,
  status text not null default 'pending' check (status in ('pending', 'sent', 'delivered', 'read', 'failed', 'not_configured', 'skipped_no_opt_in')),
  idempotency_key text unique,
  provider_message_id text,
  error_message text,
  retry_count integer not null default 0,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  updated_at timestamptz not null default now()
);
create index if not exists whatsapp_notifications_order_idx on public.whatsapp_notifications (order_id, created_at desc);
create index if not exists whatsapp_notifications_status_idx on public.whatsapp_notifications (status, created_at desc);

alter table public.whatsapp_notifications enable row level security;
drop policy if exists "admins manage whatsapp notifications" on public.whatsapp_notifications;
create policy "admins manage whatsapp notifications" on public.whatsapp_notifications for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
grant select, insert, update on public.whatsapp_notifications to authenticated;
revoke all on public.whatsapp_notifications from anon;

-- 6. Voice Booking Autosave Drafts
create table if not exists public.voice_drafts (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null references public.profiles(id) on delete cascade,
  transcript text not null default '',
  language text not null default 'hi-IN',
  extracted_json jsonb not null default '{}'::jsonb,
  status text not null default 'draft' check (status in ('draft', 'committed', 'discarded')),
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index if not exists voice_drafts_user_idx on public.voice_drafts (created_by, updated_at desc);

alter table public.voice_drafts enable row level security;
drop policy if exists "users manage own voice drafts" on public.voice_drafts;
create policy "users manage own voice drafts" on public.voice_drafts for all to authenticated
  using (created_by = auth.uid() or public.is_admin())
  with check (created_by = auth.uid() or public.is_admin());
grant select, insert, update, delete on public.voice_drafts to authenticated;
revoke all on public.voice_drafts from anon;

-- 7. Extend business_settings for branding, WhatsApp & privacy
alter table public.business_settings
  add column if not exists shop_tagline text default 'Bespoke Tailoring & Couture',
  add column if not exists timezone text not null default 'Asia/Kolkata',
  add column if not exists whatsapp_enabled boolean not null default false,
  add column if not exists whatsapp_business_number text,
  add column if not exists whatsapp_template_booking text default 'booking_confirmation',
  add column if not exists whatsapp_template_stage text default 'garment_stage_update',
  add column if not exists show_expected_delivery_public boolean not null default true,
  add column if not exists show_photos_public boolean not null default true,
  add column if not exists allow_progress_card_download boolean not null default true;

-- 8. Update public_track_order & add phone-verified public_verify_and_track
create or replace function public.public_track_order(p_tracking_id text)
returns jsonb language sql stable security definer
set search_path = pg_catalog, public
as $$
  select jsonb_build_object(
    'order_id', o.id,
    'order_number', o.order_number,
    'tracking_id', o.tracking_id,
    'order_type', o.order_type,
    'customer_name', c.name,
    'title', o.title,
    'status', coalesce((
      select u.status from public.order_updates u where u.order_id = o.id and u.is_public
      order by u.created_at desc limit 1
    ), o.status),
    'expected_delivery', o.expected_delivery,
    'booking_date', o.booking_date,
    'updated_at', o.updated_at,
    'garments', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', i.id,
        'name', i.garment_name,
        'category', i.category,
        'colour', i.colour,
        'fabric_details', i.fabric_details,
        'quantity', i.quantity,
        'status', i.status,
        'due_date', i.due_date,
        'updated_at', i.updated_at
      ) order by i.created_at)
      from public.order_items i where i.order_id = o.id
    ), '[]'::jsonb),
    'timeline', coalesce((
      select jsonb_agg(jsonb_build_object('status', u.status, 'note', u.note, 'created_at', u.created_at) order by u.created_at desc)
      from public.order_updates u where u.order_id = o.id and u.is_public
    ), '[]'::jsonb),
    'shareable_photos', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p.id,
        'order_item_id', p.order_item_id,
        'stage_label', p.stage_label,
        'storage_path', p.storage_path,
        'caption', p.caption,
        'created_at', p.created_at
      ) order by p.created_at desc)
      from public.garment_photos p where p.order_id = o.id and p.is_customer_shareable = true
    ), '[]'::jsonb),
    'shop', (
      select jsonb_build_object(
        'business_name', b.business_name,
        'shop_tagline', b.shop_tagline,
        'phone', b.phone,
        'address', b.address,
        'show_expected_delivery_public', b.show_expected_delivery_public,
        'show_photos_public', b.show_photos_public,
        'allow_progress_card_download', b.allow_progress_card_download
      ) from public.business_settings b where b.id = 1
    )
  )
  from public.orders o join public.customers c on c.id = o.customer_id
  where o.tracking_id = p_tracking_id and p_tracking_id ~ '^[a-f0-9]{32}$'
  limit 1
$$;
revoke all on function public.public_track_order(text) from public;
grant execute on function public.public_track_order(text) to anon, authenticated;

-- Phone-verified lookup by Order ID (e.g. DS-2026-000001 or short code) + registered mobile digits
create or replace function public.public_verify_and_track(p_order_number text, p_mobile text)
returns jsonb language sql stable security definer
set search_path = pg_catalog, public
as $$
  select public.public_track_order(o.tracking_id)
  from public.orders o
  join public.customers c on c.id = o.customer_id
  where upper(btrim(o.order_number)) = upper(btrim(p_order_number))
    and (
      regexp_replace(c.mobile, '\D', '', 'g') = regexp_replace(btrim(p_mobile), '\D', '', 'g')
      or right(regexp_replace(c.mobile, '\D', '', 'g'), 10) = right(regexp_replace(btrim(p_mobile), '\D', '', 'g'), 10)
      or (
        c.whatsapp is not null and (
          regexp_replace(c.whatsapp, '\D', '', 'g') = regexp_replace(btrim(p_mobile), '\D', '', 'g')
          or right(regexp_replace(c.whatsapp, '\D', '', 'g'), 10) = right(regexp_replace(btrim(p_mobile), '\D', '', 'g'), 10)
        )
      )
    )
    and length(regexp_replace(btrim(p_mobile), '\D', '', 'g')) >= 8
  limit 1
$$;
revoke all on function public.public_verify_and_track(text, text) from public;
grant execute on function public.public_verify_and_track(text, text) to anon, authenticated;
