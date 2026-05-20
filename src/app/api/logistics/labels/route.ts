import { NextResponse } from "next/server";

import { notifyShipmentLabelPurchased } from "@/lib/email/notifications";
import { buyLogisticsLabel, getLogisticsRates } from "@/lib/logistics/server";
import { validateCarrierShippingProfile } from "@/lib/shipping";
import { requireAuthenticatedUser } from "@/lib/supabase/server";
import { type ProfileRow, type ShipmentRow } from "@/lib/supabase/mappers";
import { getDefaultVendorShipFrom } from "@/lib/vendor-ship-from";
import {
  LogisticsContact,
  LogisticsLabelRequest,
  LogisticsRate,
  LogisticsRateRequest,
} from "@/types/logistics";

type LabelPayload = {
  shipmentId?: string;
  selectedRate?: LogisticsRate;
};

export const dynamic = "force-dynamic";

function profileOrigin(profile: ProfileRow, email: string) {
  return {
    name: profile.name,
    company: profile.vendor_slug ?? profile.name,
    email,
    phone: profile.phone ?? "",
    streetAddress: profile.street_address,
    addressLine2: profile.address_line2 ?? undefined,
    city: profile.city,
    region: profile.region ?? "",
    postalCode: profile.postal_code,
    countrySlug: profile.country_slug,
  };
}

function shipmentRateFromSnapshot(row: ShipmentRow): LogisticsRate | null {
  if (
    !row.selected_rate_id ||
    !row.selected_rate_provider ||
    !row.selected_rate_carrier ||
    !row.selected_rate_service ||
    !row.selected_rate_amount ||
    !row.selected_rate_currency
  ) {
    return null;
  }

  if (row.selected_rate_provider !== "shippo") {
    return null;
  }

  return {
    id: row.selected_rate_id,
    provider: row.selected_rate_provider,
    carrier: row.selected_rate_carrier,
    service: row.selected_rate_service,
    serviceName: row.selected_rate_service,
    amount: Number(row.selected_rate_amount),
    currency: row.selected_rate_currency,
  };
}

function requestFromShipment(
  profile: ProfileRow,
  email: string,
  row: ShipmentRow,
  selectedRate: LogisticsRate,
  originOverride?: LogisticsContact | null,
): LogisticsLabelRequest {
  const quantity = Number(row.quantity || 1);
  const request: LogisticsRateRequest = {
    provider: selectedRate.provider,
    origin: originOverride ?? profileOrigin(profile, email),
    destination: {
      name: row.buyer_name,
      email: row.buyer_email ?? "",
      phone: row.destination_phone ?? "",
      streetAddress: row.destination_street_address ?? "",
      addressLine2: row.destination_address_line2 ?? undefined,
      city: row.destination_city ?? "",
      region: row.destination_region ?? "",
      postalCode: row.destination_postal_code ?? "",
      countrySlug: row.destination_country_slug,
    },
    parcel: {
      weightLb: Number(row.package_weight_lb ?? 0) * quantity,
      lengthIn: Number(row.package_length_in ?? 0),
      widthIn: Number(row.package_width_in ?? 0),
      heightIn: Number(row.package_height_in ?? 0),
      content: row.customs_description ?? row.listing_title ?? "Handmade musical instrument",
      declaredValueUsd: Number(row.declared_value_usd ?? 0) * quantity,
      fragile: row.fragile ?? true,
      insuranceRequested: row.insurance_requested ?? true,
      insuranceValueUsd: row.insurance_value_usd
        ? Number(row.insurance_value_usd) * quantity
        : undefined,
      oversized: Boolean(row.oversized),
    },
    item: {
      id: row.listing_id,
      title: row.listing_title ?? "Handmade musical instrument",
      sku: row.listing_id,
      quantity,
      priceUsd: Number(row.declared_value_usd ?? 0),
      hsCode: row.hs_code ?? "",
      customsDescription: row.customs_description ?? "Handmade musical instrument",
      materialsDeclaration: row.materials_declaration ?? "",
      containsEndangeredMaterials: Boolean(row.contains_endangered_materials),
      citesPermitNumber: row.cites_permit_number ?? "",
      originCountrySlug: row.origin_country_slug ?? profile.country_slug,
    },
    dutyPaymentTerm: row.duty_payment_term === "ddp" ? "ddp" : "dap",
    orderReference: row.id,
  };

  return {
    ...request,
    selectedRate,
  };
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

async function notifyShipmentLabelPurchasedSafely(
  supabase: Awaited<ReturnType<typeof requireAuthenticatedUser>>["supabase"],
  shipmentId: string,
) {
  try {
    await notifyShipmentLabelPurchased(supabase, shipmentId);
  } catch (error) {
    console.error("[soundsource-email] shipment label notification failed", {
      shipmentId,
      error: error instanceof Error ? error.message : error,
    });
  }
}

export async function POST(request: Request) {
  let payload: LabelPayload;
  let auth: Awaited<ReturnType<typeof requireAuthenticatedUser>>;

  try {
    auth = await requireAuthenticatedUser(request);
  } catch (error) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : "Unauthorized." },
      { status: 401 },
    );
  }

  try {
    payload = (await request.json()) as LabelPayload;
  } catch {
    return NextResponse.json(
      { message: "Invalid logistics label request JSON." },
      { status: 400 },
    );
  }

  if (!payload.shipmentId) {
    return NextResponse.json(
      { message: "Shipment ID is required before buying a label." },
      { status: 400 },
    );
  }

  const { supabase, user } = auth;
  const { data: profileData, error: profileError } = await supabase
    .from("profiles")
    .select("*")
    .eq("user_id", user.id)
    .maybeSingle();

  if (profileError || !profileData) {
    return NextResponse.json(
      { message: profileError?.message ?? "Vendor profile not found." },
      { status: 403 },
    );
  }

  const profile = profileData as ProfileRow;
  if (profile.role !== "vendor" || !profile.vendor_slug) {
    return NextResponse.json(
      { message: "Vendor access is required before buying labels." },
      { status: 403 },
    );
  }

  const { data: shipmentData, error: shipmentError } = await supabase
    .from("shipments")
    .select("*,orders(status)")
    .eq("id", payload.shipmentId)
    .maybeSingle();

  if (shipmentError || !shipmentData) {
    return NextResponse.json(
      { message: shipmentError?.message ?? "Shipment not found for this vendor." },
      { status: 404 },
    );
  }

  const shipment = shipmentData as ShipmentRow;
  if (shipment.vendor_slug !== profile.vendor_slug) {
    return NextResponse.json(
      { message: "Shipment does not belong to this vendor." },
      { status: 403 },
    );
  }

  if (shipment.orders?.status !== "paid") {
    return NextResponse.json(
      { message: "Payment must be captured before buying a shipping label." },
      { status: 409 },
    );
  }

  const requestedRate = payload.selectedRate ?? shipmentRateFromSnapshot(shipment);
  if (!requestedRate) {
    return NextResponse.json(
      { message: "Select a Shippo rate before buying a label." },
      { status: 400 },
    );
  }

  const defaultShipFrom = await getDefaultVendorShipFrom(supabase, profile.vendor_slug);
  const baseRequest = requestFromShipment(
    profile,
    user.email ?? "",
    shipment,
    requestedRate,
    defaultShipFrom,
  );
  const carrierErrors = validateCarrierShippingProfile({
    weightLb: baseRequest.parcel.weightLb,
    lengthIn: baseRequest.parcel.lengthIn,
    widthIn: baseRequest.parcel.widthIn,
    heightIn: baseRequest.parcel.heightIn,
    originCountrySlug: baseRequest.item.originCountrySlug,
    hsCode: baseRequest.item.hsCode,
    customsDescription: baseRequest.item.customsDescription,
    materialsDeclaration: baseRequest.item.materialsDeclaration ?? "",
    containsEndangeredMaterials: Boolean(baseRequest.item.containsEndangeredMaterials),
    citesPermitNumber: baseRequest.item.citesPermitNumber,
    declaredValueUsd: baseRequest.parcel.declaredValueUsd,
    fragile: baseRequest.parcel.fragile,
    insuranceRequested: baseRequest.parcel.insuranceRequested,
    insuranceValueUsd: baseRequest.parcel.insuranceValueUsd,
    oversized: baseRequest.parcel.oversized,
    dutyPaymentTerm: baseRequest.dutyPaymentTerm,
    preferredShippingProvider: requestedRate.provider,
  });

  if (carrierErrors.length > 0) {
    return NextResponse.json(
      { message: `Shipment is not ready for carrier label purchase: ${carrierErrors[0]}` },
      { status: 409 },
    );
  }

  const freshRates = await getLogisticsRates(baseRequest);
  const selectedRate = freshRates.rates.find((rate) => rateMatches(rate, requestedRate));

  if (!selectedRate) {
    return NextResponse.json(
      { message: "The selected rate expired. Refresh rates and try again." },
      { status: 409 },
    );
  }

  try {
    const label = await buyLogisticsLabel({
      ...baseRequest,
      selectedRate,
    });
    const { error: updateError } = await supabase
      .from("shipments")
      .update({
        status: "shipped",
        carrier: label.carrier,
        tracking_number: label.trackingNumber,
        shipping_provider: label.provider,
        shipping_service: label.service,
        label_url: label.labelUrl ?? null,
        tracking_url: label.trackingUrl ?? null,
        commercial_invoice_url: label.commercialInvoiceUrl ?? null,
        external_shipment_id: label.externalShipmentId ?? null,
      })
      .eq("id", shipment.id)
      .eq("vendor_slug", profile.vendor_slug);

    if (updateError) {
      return NextResponse.json({ message: updateError.message }, { status: 500 });
    }

    await notifyShipmentLabelPurchasedSafely(supabase, shipment.id);

    return NextResponse.json(label);
  } catch (error) {
    return NextResponse.json(
      {
        message:
          error instanceof Error
            ? error.message
            : "Unable to buy a carrier label.",
      },
      { status: 502 },
    );
  }
}
