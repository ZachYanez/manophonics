create extension if not exists "pgcrypto";

create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  name text not null,
  role text not null check (role in ('buyer', 'vendor')),
  phone text not null default '',
  country_slug text not null,
  street_address text not null,
  address_line2 text not null default '',
  city text not null,
  region text not null default '',
  postal_code text not null,
  vendor_slug text,
  avatar_url text,
  stripe_connect_account_id text,
  stripe_connect_charges_enabled boolean not null default false,
  stripe_connect_payouts_enabled boolean not null default false,
  seller_fee_bps integer not null default 750 check (seller_fee_bps >= 0 and seller_fee_bps <= 5000),
  seller_incentive_fee_bps integer not null default 500 check (seller_incentive_fee_bps >= 0 and seller_incentive_fee_bps <= 5000),
  seller_incentive_ends_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.vendor_listings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  vendor_display_name text not null,
  vendor_slug text not null,
  vendor_avatar_url text,
  country_slug text not null,
  title text not null,
  instrument_type text not null,
  size text not null check (size in ('small', 'medium', 'large')),
  price_usd integer not null check (price_usd > 0),
  material text not null,
  finish text not null,
  description text not null,
  image text not null,
  in_stock integer not null check (in_stock > 0),
  listing_status text not null default 'draft' check (listing_status in ('draft', 'published', 'archived')),
  package_weight_lb numeric(8, 2) not null default 1 check (package_weight_lb > 0),
  package_length_in numeric(8, 2) not null default 1 check (package_length_in > 0),
  package_width_in numeric(8, 2) not null default 1 check (package_width_in > 0),
  package_height_in numeric(8, 2) not null default 1 check (package_height_in > 0),
  origin_country_slug text not null,
  hs_code text not null default '9206.00',
  customs_description text not null,
  materials_declaration text not null default '',
  contains_endangered_materials boolean not null default false,
  cites_permit_number text not null default '',
  declared_value_usd integer not null check (declared_value_usd > 0),
  fragile boolean not null default true,
  insurance_requested boolean not null default true,
  insurance_value_usd integer check (insurance_value_usd is null or insurance_value_usd >= 0),
  oversized boolean not null default false,
  duty_payment_term text not null default 'dap' check (duty_payment_term in ('dap', 'ddp')),
  preferred_shipping_provider text not null default 'shippo' check (preferred_shipping_provider in ('shippo', 'manual')),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  buyer_id uuid not null references auth.users(id) on delete cascade,
  subtotal_usd integer not null check (subtotal_usd >= 0),
  shipping_usd integer not null check (shipping_usd >= 0),
  import_cost_usd integer not null default 0 check (import_cost_usd >= 0),
  total_usd integer not null check (total_usd >= 0),
  status text not null default 'pending' check (status in ('pending', 'paid', 'cancelled')),
  payment_provider text not null default 'stripe',
  payment_status text not null default 'unpaid' check (payment_status in ('unpaid', 'checkout_started', 'paid', 'failed', 'cancelled')),
  payment_reference text,
  payment_session_id text,
  payment_intent_id text,
  paid_at timestamptz,
  payment_expires_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.inventory_reservations (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  listing_id uuid not null references public.vendor_listings(id) on delete cascade,
  quantity integer not null check (quantity > 0),
  status text not null default 'reserved' check (status in ('reserved', 'captured', 'released')),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (order_id, listing_id)
);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  listing_id text not null,
  listing_source text not null check (listing_source in ('static', 'custom')),
  title text not null,
  vendor_slug text not null,
  country_slug text not null,
  instrument_type text not null,
  size text not null check (size in ('small', 'medium', 'large')),
  quantity integer not null check (quantity > 0),
  unit_price_usd integer not null check (unit_price_usd > 0),
  created_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.shipments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  vendor_slug text not null,
  listing_id text not null,
  buyer_name text not null,
  buyer_email text not null default '',
  destination_street_address text not null default '',
  destination_address_line2 text not null default '',
  destination_city text not null default '',
  destination_region text not null default '',
  destination_postal_code text not null default '',
  destination_phone text not null default '',
  destination_country_slug text not null,
  listing_title text not null,
  package_weight_lb numeric(8, 2) not null default 1 check (package_weight_lb > 0),
  package_length_in numeric(8, 2) not null default 1 check (package_length_in > 0),
  package_width_in numeric(8, 2) not null default 1 check (package_width_in > 0),
  package_height_in numeric(8, 2) not null default 1 check (package_height_in > 0),
  origin_country_slug text not null default '',
  hs_code text not null default '9206.00',
  customs_description text not null default '',
  materials_declaration text not null default '',
  contains_endangered_materials boolean not null default false,
  cites_permit_number text not null default '',
  declared_value_usd integer not null default 1 check (declared_value_usd > 0),
  fragile boolean not null default true,
  insurance_requested boolean not null default true,
  insurance_value_usd integer check (insurance_value_usd is null or insurance_value_usd >= 0),
  oversized boolean not null default false,
  duty_payment_term text not null default 'dap' check (duty_payment_term in ('dap', 'ddp')),
  preferred_shipping_provider text not null default 'shippo' check (preferred_shipping_provider in ('shippo', 'manual')),
  quantity integer not null check (quantity > 0),
  status text not null default 'pending' check (status in ('pending', 'shipped')),
  carrier text,
  tracking_number text,
  selected_rate_id text,
  selected_rate_provider text,
  selected_rate_carrier text,
  selected_rate_service text,
  selected_rate_amount numeric(10, 2),
  selected_rate_currency text,
  estimated_duties_usd numeric(10, 2),
  estimated_taxes_usd numeric(10, 2),
  estimated_fees_usd numeric(10, 2),
  estimated_import_total_usd numeric(10, 2),
  estimated_import_currency text,
  shipping_provider text,
  shipping_service text,
  label_url text,
  tracking_url text,
  commercial_invoice_url text,
  external_shipment_id text,
  external_status text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.vendor_ship_from_addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  vendor_slug text not null,
  label text not null default 'Primary workshop',
  contact_name text not null,
  company text not null default '',
  email text not null default '',
  phone text not null default '',
  street_address text not null,
  address_line2 text not null default '',
  city text not null,
  region text not null default '',
  postal_code text not null,
  country_slug text not null,
  is_default boolean not null default true,
  address_validation_status text not null default 'unverified' check (address_validation_status in ('unverified', 'valid', 'invalid')),
  address_validation_message text not null default '',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.payment_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  event_id text not null,
  event_type text not null,
  order_id uuid references public.orders(id) on delete set null,
  payload jsonb not null default '{}'::jsonb,
  processed_at timestamptz not null default timezone('utc', now()),
  unique (provider, event_id)
);

create table if not exists public.tracking_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  event_id text,
  shipment_id uuid references public.shipments(id) on delete cascade,
  tracking_number text,
  status text not null default '',
  status_detail text not null default '',
  location text not null default '',
  occurred_at timestamptz,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.email_events (
  id uuid primary key default gen_random_uuid(),
  event_key text not null unique,
  event_type text not null,
  recipient_email text not null,
  recipient_role text not null check (recipient_role in ('buyer', 'vendor', 'admin')),
  subject text not null,
  preview text not null default '',
  html text not null default '',
  text text not null default '',
  provider text not null default 'sandbox',
  provider_message_id text,
  status text not null default 'queued' check (status in ('queued', 'sent', 'sandboxed', 'skipped', 'failed')),
  error_message text not null default '',
  payload jsonb not null default '{}'::jsonb,
  sent_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.order_vendor_payouts (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  vendor_slug text not null,
  payout_provider text not null default 'stripe_connect' check (payout_provider in ('stripe_connect', 'manual')),
  payout_destination text,
  subtotal_cents integer not null default 0 check (subtotal_cents >= 0),
  seller_fee_bps integer not null default 750 check (seller_fee_bps >= 0 and seller_fee_bps <= 5000),
  seller_fee_cents integer not null default 0 check (seller_fee_cents >= 0),
  seller_net_cents integer not null default 0 check (seller_net_cents >= 0),
  shipping_label_cost_cents integer not null default 0 check (shipping_label_cost_cents >= 0),
  payout_status text not null default 'pending_payment' check (
    payout_status in ('pending_payment', 'awaiting_delivery', 'paid', 'failed', 'cancelled', 'manual_review')
  ),
  payout_reference text,
  error_message text not null default '',
  metadata jsonb not null default '{}'::jsonb,
  paid_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (order_id, vendor_slug)
);

alter table public.profiles add column if not exists phone text not null default '';
alter table public.profiles add column if not exists address_line2 text not null default '';
alter table public.profiles add column if not exists region text not null default '';
alter table public.profiles add column if not exists avatar_url text;
alter table public.profiles add column if not exists stripe_connect_account_id text;
alter table public.profiles add column if not exists stripe_connect_charges_enabled boolean not null default false;
alter table public.profiles add column if not exists stripe_connect_payouts_enabled boolean not null default false;
alter table public.profiles add column if not exists seller_fee_bps integer not null default 750 check (seller_fee_bps >= 0 and seller_fee_bps <= 5000);
alter table public.profiles add column if not exists seller_incentive_fee_bps integer not null default 500 check (seller_incentive_fee_bps >= 0 and seller_incentive_fee_bps <= 5000);
alter table public.profiles add column if not exists seller_incentive_ends_at timestamptz;

alter table public.vendor_listings add column if not exists package_weight_lb numeric(8, 2) not null default 1 check (package_weight_lb > 0);
alter table public.vendor_listings add column if not exists vendor_avatar_url text;
alter table public.vendor_listings add column if not exists package_length_in numeric(8, 2) not null default 1 check (package_length_in > 0);
alter table public.vendor_listings add column if not exists package_width_in numeric(8, 2) not null default 1 check (package_width_in > 0);
alter table public.vendor_listings add column if not exists package_height_in numeric(8, 2) not null default 1 check (package_height_in > 0);
alter table public.vendor_listings add column if not exists origin_country_slug text not null default '';
alter table public.vendor_listings add column if not exists hs_code text not null default '9206.00';
alter table public.vendor_listings add column if not exists customs_description text not null default '';
alter table public.vendor_listings add column if not exists materials_declaration text not null default '';
alter table public.vendor_listings add column if not exists contains_endangered_materials boolean not null default false;
alter table public.vendor_listings add column if not exists cites_permit_number text not null default '';
alter table public.vendor_listings add column if not exists declared_value_usd integer not null default 1 check (declared_value_usd > 0);
alter table public.vendor_listings add column if not exists fragile boolean not null default true;
alter table public.vendor_listings add column if not exists insurance_requested boolean not null default true;
alter table public.vendor_listings add column if not exists insurance_value_usd integer check (insurance_value_usd is null or insurance_value_usd >= 0);
alter table public.vendor_listings add column if not exists oversized boolean not null default false;
alter table public.vendor_listings add column if not exists duty_payment_term text not null default 'dap' check (duty_payment_term in ('dap', 'ddp'));
alter table public.vendor_listings add column if not exists preferred_shipping_provider text not null default 'shippo' check (preferred_shipping_provider in ('shippo', 'manual'));
alter table public.vendor_listings add column if not exists listing_status text not null default 'draft' check (listing_status in ('draft', 'published', 'archived'));

alter table public.shipments add column if not exists buyer_email text not null default '';
alter table public.shipments add column if not exists destination_street_address text not null default '';
alter table public.shipments add column if not exists destination_address_line2 text not null default '';
alter table public.shipments add column if not exists destination_city text not null default '';
alter table public.shipments add column if not exists destination_region text not null default '';
alter table public.shipments add column if not exists destination_postal_code text not null default '';
alter table public.shipments add column if not exists destination_phone text not null default '';
alter table public.shipments add column if not exists package_weight_lb numeric(8, 2) not null default 1 check (package_weight_lb > 0);
alter table public.shipments add column if not exists package_length_in numeric(8, 2) not null default 1 check (package_length_in > 0);
alter table public.shipments add column if not exists package_width_in numeric(8, 2) not null default 1 check (package_width_in > 0);
alter table public.shipments add column if not exists package_height_in numeric(8, 2) not null default 1 check (package_height_in > 0);
alter table public.shipments add column if not exists origin_country_slug text not null default '';
alter table public.shipments add column if not exists hs_code text not null default '9206.00';
alter table public.shipments add column if not exists customs_description text not null default '';
alter table public.shipments add column if not exists materials_declaration text not null default '';
alter table public.shipments add column if not exists contains_endangered_materials boolean not null default false;
alter table public.shipments add column if not exists cites_permit_number text not null default '';
alter table public.shipments add column if not exists declared_value_usd integer not null default 1 check (declared_value_usd > 0);
alter table public.shipments add column if not exists fragile boolean not null default true;
alter table public.shipments add column if not exists insurance_requested boolean not null default true;
alter table public.shipments add column if not exists insurance_value_usd integer check (insurance_value_usd is null or insurance_value_usd >= 0);
alter table public.shipments add column if not exists oversized boolean not null default false;
alter table public.shipments add column if not exists duty_payment_term text not null default 'dap' check (duty_payment_term in ('dap', 'ddp'));
alter table public.shipments add column if not exists preferred_shipping_provider text not null default 'shippo' check (preferred_shipping_provider in ('shippo', 'manual'));
alter table public.orders add column if not exists import_cost_usd integer not null default 0 check (import_cost_usd >= 0);
alter table public.orders add column if not exists payment_provider text not null default 'stripe';
alter table public.orders add column if not exists payment_status text not null default 'unpaid' check (payment_status in ('unpaid', 'checkout_started', 'paid', 'failed', 'cancelled'));
alter table public.orders add column if not exists payment_reference text;
alter table public.orders add column if not exists payment_session_id text;
alter table public.orders add column if not exists payment_intent_id text;
alter table public.orders add column if not exists paid_at timestamptz;
alter table public.orders add column if not exists payment_expires_at timestamptz;
alter table public.shipments add column if not exists selected_rate_id text;
alter table public.shipments add column if not exists selected_rate_provider text;
alter table public.shipments add column if not exists selected_rate_carrier text;
alter table public.shipments add column if not exists selected_rate_service text;
alter table public.shipments add column if not exists selected_rate_amount numeric(10, 2);
alter table public.shipments add column if not exists selected_rate_currency text;
alter table public.shipments add column if not exists estimated_duties_usd numeric(10, 2);
alter table public.shipments add column if not exists estimated_taxes_usd numeric(10, 2);
alter table public.shipments add column if not exists estimated_fees_usd numeric(10, 2);
alter table public.shipments add column if not exists estimated_import_total_usd numeric(10, 2);
alter table public.shipments add column if not exists estimated_import_currency text;
alter table public.shipments add column if not exists shipping_provider text;
alter table public.shipments add column if not exists shipping_service text;
alter table public.shipments add column if not exists label_url text;
alter table public.shipments add column if not exists tracking_url text;
alter table public.shipments add column if not exists commercial_invoice_url text;
alter table public.shipments add column if not exists external_shipment_id text;
alter table public.shipments add column if not exists external_status text;

create index if not exists vendor_listings_country_idx on public.vendor_listings (country_slug);
create index if not exists vendor_listings_vendor_slug_idx on public.vendor_listings (vendor_slug);
create index if not exists vendor_listings_status_idx on public.vendor_listings (listing_status);
create unique index if not exists profiles_vendor_slug_unique_idx
  on public.profiles (vendor_slug)
  where vendor_slug is not null;
create index if not exists orders_buyer_idx on public.orders (buyer_id);
create index if not exists order_items_order_idx on public.order_items (order_id);
create index if not exists shipments_vendor_slug_idx on public.shipments (vendor_slug);
create index if not exists inventory_reservations_order_idx on public.inventory_reservations (order_id);
create index if not exists inventory_reservations_listing_idx on public.inventory_reservations (listing_id);
create index if not exists vendor_ship_from_addresses_vendor_slug_idx on public.vendor_ship_from_addresses (vendor_slug);
create index if not exists shipments_order_idx on public.shipments (order_id);
create index if not exists vendor_listings_user_idx on public.vendor_listings (user_id);
create index if not exists vendor_ship_from_addresses_user_idx on public.vendor_ship_from_addresses (user_id);
create index if not exists payment_events_order_idx on public.payment_events (order_id);
create index if not exists order_vendor_payouts_order_idx on public.order_vendor_payouts (order_id);
create index if not exists order_vendor_payouts_vendor_slug_idx on public.order_vendor_payouts (vendor_slug);
create index if not exists order_vendor_payouts_status_idx on public.order_vendor_payouts (payout_status);
create unique index if not exists vendor_ship_from_default_unique_idx
  on public.vendor_ship_from_addresses (vendor_slug)
  where is_default;
create index if not exists tracking_events_shipment_idx on public.tracking_events (shipment_id);
create index if not exists tracking_events_tracking_number_idx on public.tracking_events (tracking_number);
create index if not exists email_events_event_type_idx on public.email_events (event_type);
create index if not exists email_events_status_idx on public.email_events (status);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
before update on public.profiles
for each row
execute procedure public.set_updated_at();

drop trigger if exists trg_vendor_listings_updated_at on public.vendor_listings;
create trigger trg_vendor_listings_updated_at
before update on public.vendor_listings
for each row
execute procedure public.set_updated_at();

drop trigger if exists trg_orders_updated_at on public.orders;
create trigger trg_orders_updated_at
before update on public.orders
for each row
execute procedure public.set_updated_at();

drop trigger if exists trg_shipments_updated_at on public.shipments;
create trigger trg_shipments_updated_at
before update on public.shipments
for each row
execute procedure public.set_updated_at();

drop trigger if exists trg_inventory_reservations_updated_at on public.inventory_reservations;
create trigger trg_inventory_reservations_updated_at
before update on public.inventory_reservations
for each row
execute procedure public.set_updated_at();

drop trigger if exists trg_vendor_ship_from_addresses_updated_at on public.vendor_ship_from_addresses;
create trigger trg_vendor_ship_from_addresses_updated_at
before update on public.vendor_ship_from_addresses
for each row
execute procedure public.set_updated_at();

drop trigger if exists trg_email_events_updated_at on public.email_events;
create trigger trg_email_events_updated_at
before update on public.email_events
for each row
execute procedure public.set_updated_at();

drop trigger if exists trg_order_vendor_payouts_updated_at on public.order_vendor_payouts;
create trigger trg_order_vendor_payouts_updated_at
before update on public.order_vendor_payouts
for each row
execute procedure public.set_updated_at();

alter table public.profiles enable row level security;
alter table public.vendor_listings enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.shipments enable row level security;
alter table public.inventory_reservations enable row level security;
alter table public.vendor_ship_from_addresses enable row level security;
alter table public.payment_events enable row level security;
alter table public.tracking_events enable row level security;
alter table public.email_events enable row level security;
alter table public.order_vendor_payouts enable row level security;

create or replace function public.current_user_is_order_buyer(p_order_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.orders
    where orders.id = p_order_id
      and orders.buyer_id = auth.uid()
  );
$$;

create or replace function public.current_user_is_order_vendor(p_order_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.shipments
    join public.profiles on profiles.vendor_slug = shipments.vendor_slug
    where shipments.order_id = p_order_id
      and profiles.user_id = auth.uid()
      and profiles.role = 'vendor'
  );
$$;

create or replace function public.current_user_is_vendor_slug(p_vendor_slug text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where profiles.user_id = auth.uid()
      and profiles.role = 'vendor'
      and profiles.vendor_slug = p_vendor_slug
  );
$$;

create or replace function public.current_user_can_update_shipment(
  p_order_id uuid,
  p_vendor_slug text
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.current_user_is_vendor_slug(p_vendor_slug)
    and exists (
      select 1
      from public.orders
      where orders.id = p_order_id
        and orders.status = 'paid'
    );
$$;

create or replace function public.current_user_can_modify_pending_order(p_order_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.orders
    where orders.id = p_order_id
      and orders.buyer_id = auth.uid()
      and orders.status = 'pending'
  );
$$;

revoke all on function public.current_user_is_order_buyer(uuid) from public;
revoke all on function public.current_user_is_order_vendor(uuid) from public;
revoke all on function public.current_user_is_vendor_slug(text) from public;
revoke all on function public.current_user_can_update_shipment(uuid, text) from public;
revoke all on function public.current_user_can_modify_pending_order(uuid) from public;
grant execute on function public.current_user_is_order_buyer(uuid) to authenticated;
grant execute on function public.current_user_is_order_vendor(uuid) to authenticated;
grant execute on function public.current_user_is_vendor_slug(text) to authenticated;
grant execute on function public.current_user_can_update_shipment(uuid, text) to authenticated;
grant execute on function public.current_user_can_modify_pending_order(uuid) to authenticated;

drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own on public.profiles
for select
using (auth.uid() = user_id);

drop policy if exists profiles_insert_own on public.profiles;
create policy profiles_insert_own on public.profiles
for insert
with check (auth.uid() = user_id);

drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles
for update
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

drop policy if exists vendor_listings_read_all on public.vendor_listings;
create policy vendor_listings_read_all on public.vendor_listings
for select
using (listing_status = 'published' or auth.uid() = user_id);

drop policy if exists vendor_listings_insert_own on public.vendor_listings;
create policy vendor_listings_insert_own on public.vendor_listings
for insert
with check (auth.uid() = user_id);

drop policy if exists vendor_listings_update_own on public.vendor_listings;
create policy vendor_listings_update_own on public.vendor_listings
for update
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'vendor-profile-images',
  'vendor-profile-images',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists vendor_profile_images_public_read on storage.objects;
create policy vendor_profile_images_public_read on storage.objects
for select
using (bucket_id = 'vendor-profile-images');

drop policy if exists vendor_profile_images_insert_own on storage.objects;
create policy vendor_profile_images_insert_own on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'vendor-profile-images'
  and (storage.foldername(name))[1] = auth.uid()::text
);

drop policy if exists vendor_profile_images_update_own on storage.objects;
create policy vendor_profile_images_update_own on storage.objects
for update
to authenticated
using (
  bucket_id = 'vendor-profile-images'
  and (storage.foldername(name))[1] = auth.uid()::text
)
with check (
  bucket_id = 'vendor-profile-images'
  and (storage.foldername(name))[1] = auth.uid()::text
);

drop policy if exists vendor_profile_images_delete_own on storage.objects;
create policy vendor_profile_images_delete_own on storage.objects
for delete
to authenticated
using (
  bucket_id = 'vendor-profile-images'
  and (storage.foldername(name))[1] = auth.uid()::text
);

drop policy if exists orders_select_own on public.orders;
create policy orders_select_own on public.orders
for select
using (auth.uid() = buyer_id);

drop policy if exists orders_vendor_select on public.orders;
create policy orders_vendor_select on public.orders
for select
using (public.current_user_is_order_vendor(orders.id));

drop policy if exists orders_insert_own on public.orders;
create policy orders_insert_own on public.orders
for insert
with check (auth.uid() = buyer_id);

drop policy if exists orders_delete_own_pending on public.orders;
create policy orders_delete_own_pending on public.orders
for delete
using (auth.uid() = buyer_id and status = 'pending');

drop policy if exists order_items_select_order_owner on public.order_items;
create policy order_items_select_order_owner on public.order_items
for select
using (public.current_user_is_order_buyer(order_items.order_id));

drop policy if exists order_items_insert_order_owner on public.order_items;
create policy order_items_insert_order_owner on public.order_items
for insert
with check (public.current_user_is_order_buyer(order_items.order_id));

drop policy if exists order_items_delete_order_owner on public.order_items;
create policy order_items_delete_order_owner on public.order_items
for delete
using (public.current_user_can_modify_pending_order(order_items.order_id));

drop policy if exists shipments_insert_order_owner on public.shipments;
create policy shipments_insert_order_owner on public.shipments
for insert
with check (public.current_user_is_order_buyer(shipments.order_id));

drop policy if exists shipments_delete_order_owner on public.shipments;
create policy shipments_delete_order_owner on public.shipments
for delete
using (public.current_user_can_modify_pending_order(shipments.order_id));

drop policy if exists shipments_vendor_select on public.shipments;
create policy shipments_vendor_select on public.shipments
for select
using (public.current_user_is_vendor_slug(shipments.vendor_slug));

drop policy if exists shipments_buyer_select on public.shipments;
create policy shipments_buyer_select on public.shipments
for select
using (public.current_user_is_order_buyer(shipments.order_id));

drop policy if exists shipments_vendor_update on public.shipments;
create policy shipments_vendor_update on public.shipments
for update
using (public.current_user_can_update_shipment(shipments.order_id, shipments.vendor_slug))
with check (public.current_user_can_update_shipment(shipments.order_id, shipments.vendor_slug));

drop policy if exists inventory_reservations_select_order_owner on public.inventory_reservations;
create policy inventory_reservations_select_order_owner on public.inventory_reservations
for select
using (public.current_user_is_order_buyer(inventory_reservations.order_id));

drop policy if exists vendor_ship_from_addresses_select_own on public.vendor_ship_from_addresses;
create policy vendor_ship_from_addresses_select_own on public.vendor_ship_from_addresses
for select
using (auth.uid() = user_id);

drop policy if exists vendor_ship_from_addresses_insert_own on public.vendor_ship_from_addresses;
create policy vendor_ship_from_addresses_insert_own on public.vendor_ship_from_addresses
for insert
with check (
  auth.uid() = user_id
  and exists (
    select 1
    from public.profiles
    where profiles.user_id = auth.uid()
      and profiles.role = 'vendor'
      and profiles.vendor_slug = vendor_ship_from_addresses.vendor_slug
  )
);

drop policy if exists vendor_ship_from_addresses_update_own on public.vendor_ship_from_addresses;
create policy vendor_ship_from_addresses_update_own on public.vendor_ship_from_addresses
for update
using (auth.uid() = user_id)
with check (
  auth.uid() = user_id
  and exists (
    select 1
    from public.profiles
    where profiles.user_id = auth.uid()
      and profiles.role = 'vendor'
      and profiles.vendor_slug = vendor_ship_from_addresses.vendor_slug
  )
);

drop policy if exists vendor_ship_from_addresses_delete_own on public.vendor_ship_from_addresses;
create policy vendor_ship_from_addresses_delete_own on public.vendor_ship_from_addresses
for delete
using (auth.uid() = user_id);

drop policy if exists tracking_events_select_related on public.tracking_events;
create policy tracking_events_select_related on public.tracking_events
for select
using (
  exists (
    select 1
    from public.shipments
    join public.orders on orders.id = shipments.order_id
    left join public.profiles on profiles.vendor_slug = shipments.vendor_slug
    where shipments.id = tracking_events.shipment_id
      and (
        orders.buyer_id = auth.uid()
        or (profiles.user_id = auth.uid() and profiles.role = 'vendor')
      )
  )
);

drop policy if exists payment_events_service_role_only on public.payment_events;
create policy payment_events_service_role_only on public.payment_events
for all
to service_role
using (true)
with check (true);

drop policy if exists email_events_service_role_only on public.email_events;
create policy email_events_service_role_only on public.email_events
for all
to service_role
using (true)
with check (true);

drop policy if exists order_vendor_payouts_buyer_select on public.order_vendor_payouts;
create policy order_vendor_payouts_buyer_select on public.order_vendor_payouts
for select
using (public.current_user_is_order_buyer(order_vendor_payouts.order_id));

drop policy if exists order_vendor_payouts_vendor_select on public.order_vendor_payouts;
create policy order_vendor_payouts_vendor_select on public.order_vendor_payouts
for select
using (public.current_user_is_vendor_slug(order_vendor_payouts.vendor_slug));

drop policy if exists order_vendor_payouts_insert_order_owner on public.order_vendor_payouts;
create policy order_vendor_payouts_insert_order_owner on public.order_vendor_payouts
for insert
with check (public.current_user_is_order_buyer(order_vendor_payouts.order_id));

drop policy if exists order_vendor_payouts_service_role_all on public.order_vendor_payouts;
create policy order_vendor_payouts_service_role_all on public.order_vendor_payouts
for all
to service_role
using (true)
with check (true);

create or replace function public.reserve_vendor_listing_stock(
  p_order_id uuid,
  p_listing_id uuid,
  p_quantity integer
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_buyer_id uuid;
  v_listing_id uuid;
begin
  if p_quantity <= 0 then
    raise exception 'Quantity must be greater than zero.';
  end if;

  select buyer_id into v_buyer_id
  from public.orders
  where id = p_order_id
    and status = 'pending';

  if v_buyer_id is null then
    raise exception 'Pending order not found.';
  end if;

  if auth.uid() is not null and auth.uid() <> v_buyer_id then
    raise exception 'Order does not belong to the current user.';
  end if;

  if exists (
    select 1
    from public.inventory_reservations
    where order_id = p_order_id
      and listing_id = p_listing_id
  ) then
    raise exception 'Inventory is already reserved for this order line.';
  end if;

  update public.vendor_listings
  set in_stock = in_stock - p_quantity
  where id = p_listing_id
    and in_stock >= p_quantity
  returning id into v_listing_id;

  if v_listing_id is null then
    raise exception 'Insufficient inventory for listing %.', p_listing_id;
  end if;

  insert into public.inventory_reservations (order_id, listing_id, quantity, status)
  values (p_order_id, p_listing_id, p_quantity, 'reserved');

  return true;
end;
$$;

revoke all on function public.reserve_vendor_listing_stock(uuid, uuid, integer) from public;
grant execute on function public.reserve_vendor_listing_stock(uuid, uuid, integer) to authenticated;
grant execute on function public.reserve_vendor_listing_stock(uuid, uuid, integer) to service_role;

create or replace function public.release_order_inventory(p_order_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_buyer_id uuid;
begin
  select buyer_id into v_buyer_id
  from public.orders
  where id = p_order_id
    and status = 'pending';

  if v_buyer_id is null then
    return false;
  end if;

  if auth.uid() is not null and auth.uid() <> v_buyer_id then
    raise exception 'Order does not belong to the current user.';
  end if;

  with released as (
    update public.inventory_reservations
    set status = 'released'
    where order_id = p_order_id
      and status = 'reserved'
    returning listing_id, quantity
  )
  update public.vendor_listings
  set in_stock = vendor_listings.in_stock + released.quantity
  from released
  where vendor_listings.id = released.listing_id;

  return true;
end;
$$;

revoke all on function public.release_order_inventory(uuid) from public;
grant execute on function public.release_order_inventory(uuid) to authenticated;
grant execute on function public.release_order_inventory(uuid) to service_role;

create or replace function public.cancel_order_and_release_inventory(p_order_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_buyer_id uuid;
begin
  select buyer_id into v_buyer_id
  from public.orders
  where id = p_order_id
    and status = 'pending';

  if v_buyer_id is null then
    return false;
  end if;

  if auth.uid() is not null and auth.uid() <> v_buyer_id then
    raise exception 'Order does not belong to the current user.';
  end if;

  perform public.release_order_inventory(p_order_id);

  update public.orders
  set status = 'cancelled',
      payment_status = 'cancelled'
  where id = p_order_id
    and status = 'pending';

  return true;
end;
$$;

revoke all on function public.cancel_order_and_release_inventory(uuid) from public;
grant execute on function public.cancel_order_and_release_inventory(uuid) to authenticated;
grant execute on function public.cancel_order_and_release_inventory(uuid) to service_role;

create or replace function public.mark_order_paid(
  p_order_id uuid,
  p_payment_provider text,
  p_payment_session_id text default null,
  p_payment_intent_id text default null,
  p_payment_reference text default null
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.orders
  set status = 'paid',
      payment_status = 'paid',
      payment_provider = coalesce(nullif(p_payment_provider, ''), payment_provider),
      payment_session_id = coalesce(nullif(p_payment_session_id, ''), payment_session_id),
      payment_intent_id = coalesce(nullif(p_payment_intent_id, ''), payment_intent_id),
      payment_reference = coalesce(nullif(p_payment_reference, ''), payment_reference),
      paid_at = coalesce(paid_at, timezone('utc', now()))
  where id = p_order_id
    and status in ('pending', 'paid');

  if not found then
    return false;
  end if;

  update public.inventory_reservations
  set status = 'captured'
  where order_id = p_order_id
    and status = 'reserved';

  return true;
end;
$$;

revoke all on function public.mark_order_paid(uuid, text, text, text, text) from public;
revoke execute on function public.mark_order_paid(uuid, text, text, text, text) from authenticated;
grant execute on function public.mark_order_paid(uuid, text, text, text, text) to service_role;
