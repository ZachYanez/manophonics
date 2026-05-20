alter table public.profiles add column if not exists stripe_connect_account_id text;
alter table public.profiles add column if not exists stripe_connect_charges_enabled boolean not null default false;
alter table public.profiles add column if not exists stripe_connect_payouts_enabled boolean not null default false;
alter table public.profiles add column if not exists seller_fee_bps integer not null default 750 check (seller_fee_bps >= 0 and seller_fee_bps <= 5000);
alter table public.profiles add column if not exists seller_incentive_fee_bps integer not null default 500 check (seller_incentive_fee_bps >= 0 and seller_incentive_fee_bps <= 5000);
alter table public.profiles add column if not exists seller_incentive_ends_at timestamptz;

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

create index if not exists order_vendor_payouts_order_idx on public.order_vendor_payouts (order_id);
create index if not exists order_vendor_payouts_vendor_slug_idx on public.order_vendor_payouts (vendor_slug);
create index if not exists order_vendor_payouts_status_idx on public.order_vendor_payouts (payout_status);

drop trigger if exists trg_order_vendor_payouts_updated_at on public.order_vendor_payouts;
create trigger trg_order_vendor_payouts_updated_at
before update on public.order_vendor_payouts
for each row
execute procedure public.set_updated_at();

alter table public.order_vendor_payouts enable row level security;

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
