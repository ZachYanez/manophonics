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

drop policy if exists orders_vendor_select on public.orders;
create policy orders_vendor_select on public.orders
for select
using (public.current_user_is_order_vendor(orders.id));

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
