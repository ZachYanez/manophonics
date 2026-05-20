import type { SupabaseClient } from "@supabase/supabase-js";

import {
  orderConfirmationEmail,
  shipmentConfirmationEmail,
  trackingUpdateEmail,
  vendorOrderEmail,
  type EmailTemplate,
} from "@/lib/email/templates";

type JsonObject = Record<string, unknown>;

type EmailRecipient = {
  email: string;
  role: "buyer" | "vendor" | "admin";
};

type OrderRow = {
  id: string;
  total_usd: number;
  shipping_usd: number;
  import_cost_usd: number;
};

type OrderItemRow = {
  title: string;
  instrument_type: string;
  quantity: number;
  unit_price_usd: number;
  vendor_slug: string;
};

type ShipmentRow = {
  id: string;
  order_id: string;
  vendor_slug: string;
  buyer_name: string;
  buyer_email: string;
  destination_city: string | null;
  destination_region: string | null;
  destination_country_slug: string;
  listing_title: string;
  carrier: string | null;
  tracking_number: string | null;
  shipping_service: string | null;
  tracking_url: string | null;
};

type TrackingNotificationInput = {
  eventKey: string;
  shipmentId: string;
  status: string;
  statusDetail?: string | null;
};

function siteUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL || "https://soundsource.store").replace(/\/+$/g, "");
}

function fromEmail(): string {
  return process.env.SOUNDSOURCE_EMAIL_FROM || "SoundSource <orders@soundsource.store>";
}

function emailProvider(): "resend" | "sandbox" {
  return process.env.RESEND_API_KEY && process.env.SOUNDSOURCE_EMAIL_PROVIDER === "resend"
    ? "resend"
    : "sandbox";
}

function lineFromRow(row: OrderItemRow) {
  return {
    title: row.title,
    instrumentType: row.instrument_type,
    quantity: Number(row.quantity),
    unitPriceUsd: Number(row.unit_price_usd),
    vendorSlug: row.vendor_slug,
  };
}

async function sendWithProvider(recipient: string, template: EmailTemplate): Promise<{
  provider: string;
  status: "sent" | "sandboxed";
  providerMessageId?: string;
}> {
  const provider = emailProvider();

  if (provider === "sandbox") {
    console.info("[soundsource-email:sandbox]", JSON.stringify({ to: recipient, subject: template.subject }));
    return { provider, status: "sandboxed" };
  }

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: fromEmail(),
      to: [recipient],
      subject: template.subject,
      html: template.html,
      text: template.text,
    }),
  });
  const payload = (await response.json().catch(() => ({}))) as { id?: string; message?: string };
  if (!response.ok) {
    throw new Error(payload.message || "Email provider request failed.");
  }

  return { provider, status: "sent", providerMessageId: payload.id };
}

async function recordAndSendEmail(
  supabase: SupabaseClient,
  args: {
    eventKey: string;
    eventType: string;
    recipient: EmailRecipient;
    template: EmailTemplate;
    payload?: JsonObject;
  },
) {
  const { data: existing } = await supabase
    .from("email_events")
    .select("id,status")
    .eq("event_key", args.eventKey)
    .maybeSingle();

  if (existing) {
    return;
  }

  const { error: insertError } = await supabase.from("email_events").insert({
    event_key: args.eventKey,
    event_type: args.eventType,
    recipient_email: args.recipient.email,
    recipient_role: args.recipient.role,
    subject: args.template.subject,
    preview: args.template.preview,
    html: args.template.html,
    text: args.template.text,
    payload: args.payload ?? {},
    provider: emailProvider(),
    status: "queued",
  });

  if (insertError?.code === "23505") {
    return;
  }
  if (insertError) {
    throw insertError;
  }

  try {
    const result = await sendWithProvider(args.recipient.email, args.template);
    await supabase
      .from("email_events")
      .update({
        provider: result.provider,
        provider_message_id: result.providerMessageId ?? null,
        status: result.status,
        sent_at: result.status === "sent" ? new Date().toISOString() : null,
        error_message: "",
      })
      .eq("event_key", args.eventKey);
  } catch (error) {
    await supabase
      .from("email_events")
      .update({
        status: "failed",
        error_message: error instanceof Error ? error.message : "Email delivery failed.",
      })
      .eq("event_key", args.eventKey);
  }
}

async function orderData(supabase: SupabaseClient, orderId: string) {
  const { data: order } = await supabase
    .from("orders")
    .select("id,total_usd,shipping_usd,import_cost_usd")
    .eq("id", orderId)
    .maybeSingle();
  const { data: items } = await supabase
    .from("order_items")
    .select("title,instrument_type,quantity,unit_price_usd,vendor_slug")
    .eq("order_id", orderId);
  const { data: shipments } = await supabase
    .from("shipments")
    .select("id,order_id,vendor_slug,buyer_name,buyer_email,destination_city,destination_region,destination_country_slug,listing_title,carrier,tracking_number,shipping_service,tracking_url")
    .eq("order_id", orderId);

  return {
    order: order as OrderRow | null,
    items: (items ?? []) as OrderItemRow[],
    shipments: (shipments ?? []) as ShipmentRow[],
  };
}

async function vendorEmailForSlug(supabase: SupabaseClient, vendorSlug: string): Promise<string | null> {
  const { data } = await supabase
    .from("vendor_ship_from_addresses")
    .select("email")
    .eq("vendor_slug", vendorSlug)
    .eq("is_default", true)
    .maybeSingle();

  return typeof data?.email === "string" && data.email.trim() ? data.email.trim() : null;
}

export async function notifyOrderPaid(supabase: SupabaseClient, orderId: string) {
  const { order, items, shipments } = await orderData(supabase, orderId);
  const firstShipment = shipments[0];
  if (!order || !firstShipment?.buyer_email) {
    return;
  }

  const lines = items.map(lineFromRow);
  await recordAndSendEmail(supabase, {
    eventKey: `order-paid:buyer:${orderId}`,
    eventType: "order_paid_buyer",
    recipient: { email: firstShipment.buyer_email, role: "buyer" },
    template: orderConfirmationEmail({
      orderId,
      buyerName: firstShipment.buyer_name,
      totalUsd: Number(order.total_usd),
      shippingUsd: Number(order.shipping_usd),
      importCostUsd: Number(order.import_cost_usd),
      lines,
      siteUrl: siteUrl(),
    }),
    payload: { orderId },
  });

  const vendorSlugs = [...new Set(items.map((item) => item.vendor_slug))];
  for (const vendorSlug of vendorSlugs) {
    const email = await vendorEmailForSlug(supabase, vendorSlug);
    if (!email) {
      continue;
    }

    const vendorLines = items.filter((item) => item.vendor_slug === vendorSlug).map(lineFromRow);
    const vendorShipment = shipments.find((shipment) => shipment.vendor_slug === vendorSlug) ?? firstShipment;
    const destinationSummary = [
      vendorShipment.destination_city,
      vendorShipment.destination_region,
      vendorShipment.destination_country_slug,
    ]
      .filter(Boolean)
      .join(", ");

    await recordAndSendEmail(supabase, {
      eventKey: `order-paid:vendor:${orderId}:${vendorSlug}`,
      eventType: "order_paid_vendor",
      recipient: { email, role: "vendor" },
      template: vendorOrderEmail({
        orderId,
        vendorSlug,
        destinationSummary,
        lines: vendorLines,
        siteUrl: siteUrl(),
      }),
      payload: { orderId, vendorSlug },
    });
  }
}

export async function notifyShipmentLabelPurchased(supabase: SupabaseClient, shipmentId: string) {
  const { data } = await supabase
    .from("shipments")
    .select("id,order_id,vendor_slug,buyer_name,buyer_email,destination_city,destination_region,destination_country_slug,listing_title,carrier,tracking_number,shipping_service,tracking_url")
    .eq("id", shipmentId)
    .maybeSingle();
  const shipment = data as ShipmentRow | null;
  if (!shipment?.buyer_email) {
    return;
  }

  await recordAndSendEmail(supabase, {
    eventKey: `shipment-label:buyer:${shipmentId}:${shipment.tracking_number ?? "no-tracking"}`,
    eventType: "shipment_label_buyer",
    recipient: { email: shipment.buyer_email, role: "buyer" },
    template: shipmentConfirmationEmail({
      orderId: shipment.order_id,
      shipmentId,
      buyerName: shipment.buyer_name,
      listingTitle: shipment.listing_title,
      carrier: shipment.carrier,
      service: shipment.shipping_service,
      trackingNumber: shipment.tracking_number,
      trackingUrl: shipment.tracking_url,
      siteUrl: siteUrl(),
    }),
    payload: { orderId: shipment.order_id, shipmentId },
  });
}

export async function notifyTrackingUpdate(supabase: SupabaseClient, input: TrackingNotificationInput) {
  const { data } = await supabase
    .from("shipments")
    .select("id,order_id,vendor_slug,buyer_name,buyer_email,destination_city,destination_region,destination_country_slug,listing_title,carrier,tracking_number,shipping_service,tracking_url")
    .eq("id", input.shipmentId)
    .maybeSingle();
  const shipment = data as ShipmentRow | null;
  if (!shipment?.buyer_email) {
    return;
  }

  await recordAndSendEmail(supabase, {
    eventKey: input.eventKey,
    eventType: "tracking_update_buyer",
    recipient: { email: shipment.buyer_email, role: "buyer" },
    template: trackingUpdateEmail({
      orderId: shipment.order_id,
      shipmentId: input.shipmentId,
      buyerName: shipment.buyer_name,
      listingTitle: shipment.listing_title,
      carrier: shipment.carrier,
      service: shipment.shipping_service,
      trackingNumber: shipment.tracking_number,
      trackingUrl: shipment.tracking_url,
      siteUrl: siteUrl(),
      status: input.status,
      statusDetail: input.statusDetail,
    }),
    payload: { orderId: shipment.order_id, shipmentId: input.shipmentId, status: input.status },
  });
}
