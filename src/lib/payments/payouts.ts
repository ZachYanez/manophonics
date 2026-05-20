import type { SupabaseClient } from "@supabase/supabase-js";

import { createStripeTransfer } from "@/lib/payments/stripe";

type VendorPayoutProfile = {
  vendor_slug: string;
  stripe_connect_account_id: string | null;
  stripe_connect_charges_enabled: boolean | null;
  stripe_connect_payouts_enabled: boolean | null;
  seller_fee_bps: number | null;
  seller_incentive_fee_bps: number | null;
  seller_incentive_ends_at: string | null;
};

type VendorSubtotal = {
  vendorSlug: string;
  subtotalCents: number;
};

type PayoutRow = {
  id: string;
  order_id: string;
  vendor_slug: string;
  payout_provider: "stripe_connect" | "manual";
  payout_destination: string | null;
  seller_net_cents: number;
  shipping_label_cost_cents: number | null;
  payout_status: "pending_payment" | "awaiting_delivery" | "paid" | "failed" | "cancelled" | "manual_review";
};

type ShipmentPayoutRow = {
  id: string;
  order_id: string;
  vendor_slug: string;
  external_status: string | null;
};

export function automatedPayoutsEnabled(): boolean {
  return process.env.SOUNDSOURCE_PAYOUT_MODE === "stripe_connect";
}

function sellerFeeBps(profile: VendorPayoutProfile): number {
  const now = Date.now();
  const incentiveEndsAt = profile.seller_incentive_ends_at
    ? Date.parse(profile.seller_incentive_ends_at)
    : NaN;

  if (Number.isFinite(incentiveEndsAt) && incentiveEndsAt >= now) {
    return Number(profile.seller_incentive_fee_bps ?? 500);
  }

  return Number(profile.seller_fee_bps ?? 750);
}

function isConnectReady(profile: VendorPayoutProfile): boolean {
  return Boolean(
    profile.stripe_connect_account_id &&
      profile.stripe_connect_charges_enabled &&
      profile.stripe_connect_payouts_enabled,
  );
}

function isDeliveredStatus(status: string | null | undefined): boolean {
  return Boolean(status && status.replace(/[^a-z]/gi, "").toLowerCase().includes("delivered"));
}

export async function getVendorPayoutProfiles(
  supabase: SupabaseClient,
  vendorSlugs: string[],
): Promise<Map<string, VendorPayoutProfile>> {
  const uniqueSlugs = [...new Set(vendorSlugs)].filter(Boolean);
  if (uniqueSlugs.length === 0) {
    return new Map();
  }

  const { data, error } = await supabase
    .from("profiles")
    .select(
      "vendor_slug,stripe_connect_account_id,stripe_connect_charges_enabled,stripe_connect_payouts_enabled,seller_fee_bps,seller_incentive_fee_bps,seller_incentive_ends_at",
    )
    .eq("role", "vendor")
    .in("vendor_slug", uniqueSlugs);

  if (error) {
    throw error;
  }

  return new Map(
    ((data ?? []) as VendorPayoutProfile[])
      .filter((profile) => profile.vendor_slug)
      .map((profile) => [profile.vendor_slug, profile]),
  );
}

export function assertVendorsReadyForAutomatedPayouts(
  profiles: Map<string, VendorPayoutProfile>,
  vendorSlugs: string[],
) {
  if (!automatedPayoutsEnabled()) {
    return;
  }

  const missing = [...new Set(vendorSlugs)].filter((vendorSlug) => {
    const profile = profiles.get(vendorSlug);
    return !profile || !isConnectReady(profile);
  });

  if (missing.length > 0) {
    throw new Error(
      `Automated payouts require completed Stripe Connect setup for: ${missing.join(", ")}.`,
    );
  }
}

export function buildOrderVendorPayoutRows({
  orderId,
  vendorSubtotals,
  profiles,
}: {
  orderId: string;
  vendorSubtotals: VendorSubtotal[];
  profiles: Map<string, VendorPayoutProfile>;
}) {
  return vendorSubtotals.map(({ vendorSlug, subtotalCents }) => {
    const profile = profiles.get(vendorSlug);
    const feeBps = profile ? sellerFeeBps(profile) : 750;
    const sellerFeeCents = Math.round((subtotalCents * feeBps) / 10000);
    const sellerNetCents = Math.max(0, subtotalCents - sellerFeeCents);

    return {
      order_id: orderId,
      vendor_slug: vendorSlug,
      payout_provider: automatedPayoutsEnabled() ? "stripe_connect" : "manual",
      payout_destination: profile?.stripe_connect_account_id ?? null,
      subtotal_cents: subtotalCents,
      seller_fee_bps: feeBps,
      seller_fee_cents: sellerFeeCents,
      seller_net_cents: sellerNetCents,
      payout_status: automatedPayoutsEnabled() ? "pending_payment" : "manual_review",
      metadata: {
        payout_mode: automatedPayoutsEnabled() ? "stripe_connect" : "manual",
      },
    };
  });
}

export async function markOrderPayoutsAwaitingDelivery(
  supabase: SupabaseClient,
  orderId: string,
  paymentReference: string,
) {
  await supabase
    .from("order_vendor_payouts")
    .update({
      payout_status: "awaiting_delivery",
      payout_reference: paymentReference,
      error_message: "",
    })
    .eq("order_id", orderId)
    .eq("payout_provider", "stripe_connect")
    .eq("payout_status", "pending_payment");
}

export async function cancelOrderPayouts(supabase: SupabaseClient, orderId: string) {
  await supabase
    .from("order_vendor_payouts")
    .update({ payout_status: "cancelled" })
    .eq("order_id", orderId)
    .in("payout_status", ["pending_payment", "awaiting_delivery", "failed"]);
}

export async function maybeReleasePayoutForShipment(
  supabase: SupabaseClient,
  shipmentId: string,
) {
  if (!automatedPayoutsEnabled()) {
    return;
  }

  const { data: shipmentData, error: shipmentError } = await supabase
    .from("shipments")
    .select("id,order_id,vendor_slug,external_status")
    .eq("id", shipmentId)
    .maybeSingle();

  if (shipmentError || !shipmentData) {
    return;
  }

  const shipment = shipmentData as ShipmentPayoutRow;
  if (!isDeliveredStatus(shipment.external_status)) {
    return;
  }

  const { data: shipmentRows, error: allShipmentsError } = await supabase
    .from("shipments")
    .select("id,order_id,vendor_slug,external_status")
    .eq("order_id", shipment.order_id)
    .eq("vendor_slug", shipment.vendor_slug);

  if (allShipmentsError) {
    return;
  }

  const allVendorShipmentsDelivered = ((shipmentRows ?? []) as ShipmentPayoutRow[]).every((row) =>
    isDeliveredStatus(row.external_status),
  );
  if (!allVendorShipmentsDelivered) {
    return;
  }

  const { data: payoutData, error: payoutError } = await supabase
    .from("order_vendor_payouts")
    .select("*")
    .eq("order_id", shipment.order_id)
    .eq("vendor_slug", shipment.vendor_slug)
    .maybeSingle();

  if (payoutError || !payoutData) {
    return;
  }

  const payout = payoutData as PayoutRow;
  if (payout.payout_provider !== "stripe_connect" || payout.payout_status === "paid") {
    return;
  }

  if (payout.payout_status !== "awaiting_delivery" && payout.payout_status !== "failed") {
    return;
  }

  const amountCents = Number(payout.seller_net_cents) - Number(payout.shipping_label_cost_cents ?? 0);
  if (!payout.payout_destination || amountCents <= 0) {
    await supabase
      .from("order_vendor_payouts")
      .update({
        payout_status: "manual_review",
        error_message: "Payout destination or positive seller net amount is missing.",
      })
      .eq("id", payout.id);
    return;
  }

  try {
    const transfer = await createStripeTransfer({
      amountCents,
      currency: "usd",
      destinationAccountId: payout.payout_destination,
      transferGroup: `order_${payout.order_id}`,
      idempotencyKey: `soundsource-payout-${payout.id}`,
      metadata: {
        order_id: payout.order_id,
        vendor_slug: payout.vendor_slug,
        payout_id: payout.id,
      },
    });

    await supabase
      .from("order_vendor_payouts")
      .update({
        payout_status: "paid",
        payout_reference: transfer.id,
        error_message: "",
        paid_at: new Date().toISOString(),
        metadata: {
          stripe_transfer_id: transfer.id,
          amount_cents: amountCents,
          destination: payout.payout_destination,
        },
      })
      .eq("id", payout.id);
  } catch (error) {
    await supabase
      .from("order_vendor_payouts")
      .update({
        payout_status: "failed",
        error_message: error instanceof Error ? error.message : "Stripe transfer failed.",
      })
      .eq("id", payout.id);
  }
}
