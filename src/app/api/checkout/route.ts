import { NextResponse } from "next/server";

import { buildListingLogisticsRequest } from "@/lib/logistics/request";
import { getLogisticsRates } from "@/lib/logistics/server";
import { marketplaceListings, marketplaceVendors } from "@/lib/marketplace-data";
import {
  assertVendorsReadyForAutomatedPayouts,
  automatedPayoutsEnabled,
  buildOrderVendorPayoutRows,
  getVendorPayoutProfiles,
} from "@/lib/payments/payouts";
import { createStripeCheckoutSession, isStripeConfigured } from "@/lib/payments/stripe";
import {
  calculateCartShipping,
  getListingShippingProfile,
  validateCarrierShippingProfile,
} from "@/lib/shipping";
import { getSupabaseAdminClient, requireAuthenticatedUser } from "@/lib/supabase/server";
import {
  type ProfileRow,
  type VendorListingRow,
  vendorListingRowToListing,
} from "@/lib/supabase/mappers";
import { getDefaultVendorShipFrom } from "@/lib/vendor-ship-from";
import { CartLine, Listing, AccountProfile } from "@/types/marketplace";
import { LogisticsContact, LogisticsRate, LogisticsRateSelection } from "@/types/logistics";

type CheckoutPayload = {
  lines?: CartLine[];
  selectedRates?: LogisticsRateSelection[];
  policyAccepted?: boolean;
};

type CheckoutLine = {
  listing: Listing;
  quantity: number;
  selectedRate?: LogisticsRate;
};

export const dynamic = "force-dynamic";

const CHECKOUT_POLICY_VERSION = "launch-2026-05-18";

function profileRowToAccount(row: ProfileRow, email: string): AccountProfile {
  return {
    name: row.name,
    email,
    phone: row.phone ?? "",
    role: row.role,
    countrySlug: row.country_slug,
    streetAddress: row.street_address,
    addressLine2: row.address_line2 ?? undefined,
    city: row.city,
    region: row.region ?? "",
    postalCode: row.postal_code,
    vendorSlug: row.vendor_slug ?? undefined,
  };
}

function vendorSlugForListing(listing: Listing): string {
  const staticVendor = marketplaceVendors.find((vendor) => vendor.id === listing.vendorId);
  if (staticVendor) {
    return staticVendor.slug;
  }

  return listing.vendorId.replace(/^community-/, "");
}

function listingSourceForListing(listing: Listing): "static" | "custom" {
  return marketplaceVendors.some((vendor) => vendor.id === listing.vendorId) ? "static" : "custom";
}

function isReadyForCheckout(account: AccountProfile): boolean {
  return Boolean(
    account.name &&
      account.email &&
      account.phone &&
      account.streetAddress &&
      account.city &&
      account.region &&
      account.postalCode &&
      account.countrySlug,
  );
}

function rateMatches(left: LogisticsRate, right: LogisticsRate): boolean {
  return (
    left.id === right.id &&
    left.provider === right.provider &&
    left.carrier === right.carrier &&
    left.service === right.service &&
    left.currency === right.currency &&
    Math.abs(left.amount - right.amount) < 0.01
  );
}

async function cleanupOrder(supabase: Awaited<ReturnType<typeof requireAuthenticatedUser>>["supabase"], orderId: string) {
  try {
    await supabase.rpc("release_order_inventory", { p_order_id: orderId });
  } catch {
    // Best-effort cleanup; the following deletes still remove incomplete local rows.
  }
  await supabase.from("order_vendor_payouts").delete().eq("order_id", orderId);
  await supabase.from("shipments").delete().eq("order_id", orderId);
  await supabase.from("order_items").delete().eq("order_id", orderId);
  await supabase.from("orders").delete().eq("id", orderId);
}

function requestBaseUrl(request: Request): string {
  return (
    process.env.NEXT_PUBLIC_SITE_URL ||
    request.headers.get("origin") ||
    new URL(request.url).origin
  ).replace(/\/+$/g, "");
}

async function vendorOriginForListing(
  supabase: Awaited<ReturnType<typeof requireAuthenticatedUser>>["supabase"],
  listing: Listing,
): Promise<LogisticsContact | null> {
  const vendorSlug = vendorSlugForListing(listing);
  return getDefaultVendorShipFrom(supabase, vendorSlug);
}

export async function POST(request: Request) {
  let auth: Awaited<ReturnType<typeof requireAuthenticatedUser>>;
  let payload: CheckoutPayload;

  try {
    auth = await requireAuthenticatedUser(request);
  } catch (error) {
    return NextResponse.json(
      { ok: false, message: error instanceof Error ? error.message : "Unauthorized." },
      { status: 401 },
    );
  }

  try {
    payload = (await request.json()) as CheckoutPayload;
  } catch {
    return NextResponse.json(
      { ok: false, message: "Invalid checkout request JSON." },
      { status: 400 },
    );
  }

  const lines = payload.lines ?? [];
  if (lines.length === 0) {
    return NextResponse.json({ ok: false, message: "Your cart is empty." }, { status: 400 });
  }

  if (!payload.policyAccepted) {
    return NextResponse.json(
      {
        ok: false,
        message: "Accept SoundSource final-sale, shipping, customs, and dispute policies before checkout.",
      },
      { status: 400 },
    );
  }

  if (!isStripeConfigured()) {
    return NextResponse.json(
      {
        ok: false,
        message: "Stripe is not configured. Set STRIPE_SECRET_KEY before collecting payment.",
      },
      { status: 503 },
    );
  }

  const { supabase, user } = auth;
  const dataSupabase = getSupabaseAdminClient() ?? supabase;
  const { data: profileRow, error: profileError } = await supabase
    .from("profiles")
    .select("*")
    .eq("user_id", user.id)
    .maybeSingle();

  if (profileError || !profileRow) {
    return NextResponse.json(
      { ok: false, message: profileError?.message ?? "Complete your profile before checkout." },
      { status: 400 },
    );
  }

  const account = profileRowToAccount(profileRow as ProfileRow, user.email ?? "");
  if (!isReadyForCheckout(account)) {
    return NextResponse.json(
      { ok: false, message: "Add your phone, region, and full shipping address first." },
      { status: 400 },
    );
  }

  const { data: vendorRows, error: listingError } = await dataSupabase
    .from("vendor_listings")
    .select("*")
    .eq("listing_status", "published");

  if (listingError) {
    return NextResponse.json(
      { ok: false, message: listingError.message },
      { status: 500 },
    );
  }

  const allListings = [
    ...marketplaceListings,
    ...((vendorRows ?? []) as VendorListingRow[]).map(vendorListingRowToListing),
  ];
  const selectedRateByListingId = new Map(
    (payload.selectedRates ?? []).map((selection) => [selection.listingId, selection.rate]),
  );
  const checkoutLines: CheckoutLine[] = [];

  for (const line of lines) {
    const listing = allListings.find((entry) => entry.id === line.listingId);
    if (!listing || line.quantity <= 0) {
      return NextResponse.json(
        { ok: false, message: "One or more cart items is no longer available." },
        { status: 400 },
      );
    }

    if (line.quantity > listing.inStock) {
      return NextResponse.json(
        { ok: false, message: `${listing.title} only has ${listing.inStock} available.` },
        { status: 400 },
      );
    }

    checkoutLines.push({
      listing,
      quantity: line.quantity,
      selectedRate: selectedRateByListingId.get(listing.id),
    });
  }

  const vendorSlugs = checkoutLines.map((line) => vendorSlugForListing(line.listing));
  let vendorPayoutProfiles = new Map();
  if (automatedPayoutsEnabled()) {
    if (!getSupabaseAdminClient()) {
      return NextResponse.json(
        {
          ok: false,
          message: "Automated payouts require the Supabase service role on the checkout server.",
        },
        { status: 503 },
      );
    }

    try {
      vendorPayoutProfiles = await getVendorPayoutProfiles(dataSupabase, vendorSlugs);
      assertVendorsReadyForAutomatedPayouts(vendorPayoutProfiles, vendorSlugs);
    } catch (error) {
      return NextResponse.json(
        {
          ok: false,
          message:
            error instanceof Error
              ? error.message
              : "Automated payout setup is incomplete for this vendor.",
        },
        { status: 409 },
      );
    }
  }

  const validatedSelections = new Map<string, LogisticsRateSelection>();

  for (const line of checkoutLines) {
    const shippingProfile = getListingShippingProfile(line.listing);
    if (shippingProfile.preferredShippingProvider === "manual") {
      continue;
    }

    const carrierErrors = validateCarrierShippingProfile(shippingProfile);
    if (carrierErrors.length > 0) {
      return NextResponse.json(
        {
          ok: false,
          message: `${line.listing.title} is not ready for live shipping: ${carrierErrors[0]}`,
        },
        { status: 409 },
      );
    }

    if (!line.selectedRate) {
      return NextResponse.json(
        { ok: false, message: `Select a live carrier rate for ${line.listing.title}.` },
        { status: 400 },
      );
    }

    const rateRequest = buildListingLogisticsRequest({
      account,
      listing: line.listing,
      quantity: line.quantity,
      orderReference: `checkout-${line.listing.id}`,
    });
    const origin = await vendorOriginForListing(dataSupabase, line.listing);
    if (listingSourceForListing(line.listing) === "custom" && !origin) {
      return NextResponse.json(
        {
          ok: false,
          message: `${line.listing.title} needs a vendor ship-from address before live shipping can be quoted.`,
        },
        { status: 409 },
      );
    }

    const freshRates = await getLogisticsRates(origin ? { ...rateRequest, origin } : rateRequest);
    const matchedRate = freshRates.rates.find((rate) => rateMatches(rate, line.selectedRate!));

    if (!matchedRate) {
      return NextResponse.json(
        {
          ok: false,
          message: `The selected shipping rate for ${line.listing.title} expired. Refresh rates and try again.`,
        },
        { status: 409 },
      );
    }

    if (shippingProfile.dutyPaymentTerm === "ddp" && !freshRates.landedCost) {
      return NextResponse.json(
        {
          ok: false,
          message: `DDP landed cost is required before checking out ${line.listing.title}.`,
        },
        { status: 409 },
      );
    }

    if (
      matchedRate.currency !== "USD" ||
      (freshRates.landedCost && freshRates.landedCost.currency !== "USD")
    ) {
      return NextResponse.json(
        { ok: false, message: "Only USD-denominated shipping quotes are supported." },
        { status: 409 },
      );
    }

    validatedSelections.set(line.listing.id, {
      listingId: line.listing.id,
      quantity: line.quantity,
      rate: matchedRate,
      landedCost: freshRates.landedCost,
    });
  }

  const subtotal = Math.round(
    checkoutLines.reduce((sum, line) => sum + line.listing.priceUsd * line.quantity, 0),
  );
  const manualLines = checkoutLines
    .filter((line) => getListingShippingProfile(line.listing).preferredShippingProvider === "manual")
    .map((line) => ({ listing: line.listing, quantity: line.quantity }));
  const manualShipping = calculateCartShipping(manualLines, account.countrySlug);
  const liveShipping = [...validatedSelections.values()].reduce(
    (sum, selection) => sum + selection.rate.amount,
    0,
  );
  const importCost = [...validatedSelections.values()].reduce(
    (sum, selection) => sum + (selection.landedCost?.totalImportCost ?? 0),
    0,
  );
  const shipping = Math.round(manualShipping + liveShipping);
  const roundedImportCost = Math.round(importCost);
  const total = subtotal + shipping + roundedImportCost;

  const { data: order, error: orderError } = await supabase
    .from("orders")
    .insert({
      buyer_id: user.id,
      subtotal_usd: subtotal,
      shipping_usd: shipping,
      import_cost_usd: roundedImportCost,
      total_usd: total,
      status: "pending",
    })
    .select("id")
    .single();

  if (orderError || !order) {
    return NextResponse.json(
      { ok: false, message: orderError?.message ?? "Failed to create order." },
      { status: 500 },
    );
  }

  const orderId = order.id as string;

  for (const line of checkoutLines) {
    if (listingSourceForListing(line.listing) !== "custom") {
      continue;
    }

    const { error: reserveError } = await supabase.rpc("reserve_vendor_listing_stock", {
      p_order_id: orderId,
      p_listing_id: line.listing.id,
      p_quantity: line.quantity,
    });

    if (reserveError) {
      await cleanupOrder(supabase, orderId);
      return NextResponse.json({ ok: false, message: reserveError.message }, { status: 409 });
    }
  }

  const orderItemsPayload = checkoutLines.map((line) => ({
    order_id: orderId,
    listing_id: line.listing.id,
    listing_source: listingSourceForListing(line.listing),
    title: line.listing.title,
    vendor_slug: vendorSlugForListing(line.listing),
    country_slug: line.listing.countrySlug,
    instrument_type: line.listing.instrumentType,
    size: line.listing.size,
    quantity: line.quantity,
    unit_price_usd: Math.round(line.listing.priceUsd),
  }));
  const { error: orderItemError } = await supabase.from("order_items").insert(orderItemsPayload);

  if (orderItemError) {
    await cleanupOrder(supabase, orderId);
    return NextResponse.json({ ok: false, message: orderItemError.message }, { status: 500 });
  }

  const subtotalCentsByVendor = new Map<string, number>();
  for (const line of checkoutLines) {
    const vendorSlug = vendorSlugForListing(line.listing);
    const lineSubtotalCents = Math.round(line.listing.priceUsd * line.quantity * 100);
    subtotalCentsByVendor.set(
      vendorSlug,
      (subtotalCentsByVendor.get(vendorSlug) ?? 0) + lineSubtotalCents,
    );
  }

  const payoutRows = buildOrderVendorPayoutRows({
    orderId,
    vendorSubtotals: [...subtotalCentsByVendor.entries()].map(([vendorSlug, subtotalCents]) => ({
      vendorSlug,
      subtotalCents,
    })),
    profiles: vendorPayoutProfiles,
  });
  const { error: payoutError } = await supabase.from("order_vendor_payouts").insert(payoutRows);

  if (payoutError) {
    await cleanupOrder(supabase, orderId);
    return NextResponse.json({ ok: false, message: payoutError.message }, { status: 500 });
  }

  const shipmentsPayload = checkoutLines.map((line) => {
    const shippingProfile = getListingShippingProfile(line.listing);
    const selection = validatedSelections.get(line.listing.id);

    return {
      order_id: orderId,
      vendor_slug: vendorSlugForListing(line.listing),
      listing_id: line.listing.id,
      buyer_name: account.name,
      buyer_email: account.email,
      destination_street_address: account.streetAddress,
      destination_address_line2: account.addressLine2 ?? "",
      destination_city: account.city,
      destination_region: account.region,
      destination_postal_code: account.postalCode,
      destination_phone: account.phone,
      destination_country_slug: account.countrySlug,
      listing_title: line.listing.title,
      package_weight_lb: shippingProfile.weightLb,
      package_length_in: shippingProfile.lengthIn,
      package_width_in: shippingProfile.widthIn,
      package_height_in: shippingProfile.heightIn,
      origin_country_slug: shippingProfile.originCountrySlug,
      hs_code: shippingProfile.hsCode,
      customs_description: shippingProfile.customsDescription,
      materials_declaration: shippingProfile.materialsDeclaration,
      contains_endangered_materials: shippingProfile.containsEndangeredMaterials,
      cites_permit_number: shippingProfile.citesPermitNumber ?? "",
      declared_value_usd: Math.round(shippingProfile.declaredValueUsd),
      fragile: shippingProfile.fragile,
      insurance_requested: shippingProfile.insuranceRequested,
      insurance_value_usd: shippingProfile.insuranceValueUsd
        ? Math.round(shippingProfile.insuranceValueUsd)
        : null,
      oversized: shippingProfile.oversized,
      duty_payment_term: shippingProfile.dutyPaymentTerm,
      preferred_shipping_provider: shippingProfile.preferredShippingProvider,
      selected_rate_id: selection?.rate.id ?? null,
      selected_rate_provider: selection?.rate.provider ?? null,
      selected_rate_carrier: selection?.rate.carrier ?? null,
      selected_rate_service: selection?.rate.service ?? null,
      selected_rate_amount: selection?.rate.amount ?? null,
      selected_rate_currency: selection?.rate.currency ?? null,
      estimated_duties_usd: selection?.landedCost?.duties ?? null,
      estimated_taxes_usd: selection?.landedCost?.taxes ?? null,
      estimated_fees_usd: selection?.landedCost?.fees ?? null,
      estimated_import_total_usd: selection?.landedCost?.totalImportCost ?? null,
      estimated_import_currency: selection?.landedCost?.currency ?? null,
      quantity: line.quantity,
      status: "pending",
    };
  });
  const { error: shipmentError } = await supabase.from("shipments").insert(shipmentsPayload);

  if (shipmentError) {
    await cleanupOrder(supabase, orderId);
    return NextResponse.json({ ok: false, message: shipmentError.message }, { status: 500 });
  }

  try {
    const baseUrl = requestBaseUrl(request);
    const session = await createStripeCheckoutSession({
      orderId,
      buyerEmail: account.email,
      totalUsd: total,
      successUrl: `${baseUrl}/account?payment=success&order=${orderId}`,
      cancelUrl: `${baseUrl}/cart?payment=cancelled&order=${orderId}`,
      policyVersion: CHECKOUT_POLICY_VERSION,
      policyAcceptedAt: new Date().toISOString(),
    });

    const { error: paymentUpdateError } = await supabase
      .from("orders")
      .update({
        payment_provider: "stripe",
        payment_status: "checkout_started",
        payment_session_id: session.id,
        payment_intent_id: session.payment_intent ?? null,
        payment_reference: session.url ?? session.id,
      })
      .eq("id", orderId)
      .eq("buyer_id", user.id)
      .eq("status", "pending");

    if (paymentUpdateError) {
      await cleanupOrder(supabase, orderId);
      return NextResponse.json({ ok: false, message: paymentUpdateError.message }, { status: 500 });
    }

    return NextResponse.json({
      ok: true,
      orderId,
      paymentUrl: session.url,
      message: `Order reserved. Redirecting to Stripe Checkout for ${shipmentsPayload.length} shipment${shipmentsPayload.length === 1 ? "" : "s"}.`,
    });
  } catch (error) {
    await cleanupOrder(supabase, orderId);
    return NextResponse.json(
      {
        ok: false,
        message: error instanceof Error ? error.message : "Unable to start Stripe Checkout.",
      },
      { status: 502 },
    );
  }
}
