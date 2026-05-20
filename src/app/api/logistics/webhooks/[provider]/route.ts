import { NextResponse } from "next/server";

import { notifyTrackingUpdate } from "@/lib/email/notifications";
import { maybeReleasePayoutForShipment } from "@/lib/payments/payouts";
import { getSupabaseAdminClient } from "@/lib/supabase/server";

type WebhookProvider = "shippo";

type TrackingUpdate = {
  eventId?: string;
  trackingNumber?: string;
  externalShipmentId?: string;
  carrier?: string;
  status: string;
  statusDetail?: string;
  location?: string;
  occurredAt?: string;
  payload: unknown;
};

export const dynamic = "force-dynamic";

function asObject(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function stringValue(value: unknown): string | undefined {
  if (typeof value === "string" && value.trim()) {
    return value.trim();
  }

  if (typeof value === "number" && Number.isFinite(value)) {
    return String(value);
  }

  return undefined;
}

function webhookSecret(): string | undefined {
  return process.env.SHIPPO_WEBHOOK_SECRET;
}

function isAuthorized(request: Request): boolean {
  const secret = webhookSecret();
  if (!secret) {
    return false;
  }

  const url = new URL(request.url);
  return (
    request.headers.get("x-soundsource-webhook-secret") === secret ||
    request.headers.get("x-webhook-secret") === secret ||
    url.searchParams.get("token") === secret
  );
}

function shippoUpdate(payload: unknown): TrackingUpdate | null {
  const object = asObject(payload);
  const data = asObject(object.data ?? payload);
  const trackingStatus = asObject(data.tracking_status ?? data.trackingStatus);
  const status =
    stringValue(trackingStatus.status) ??
    stringValue(data.tracking_status) ??
    stringValue(data.status);

  if (!status) {
    return null;
  }

  return {
    eventId: stringValue(object.event) ?? stringValue(object.object_id) ?? stringValue(data.object_id),
    trackingNumber:
      stringValue(data.tracking_number) ??
      stringValue(data.trackingNumber) ??
      stringValue(object.tracking_number),
    externalShipmentId:
      stringValue(data.transaction) ??
      stringValue(data.object_id) ??
      stringValue(object.object_id),
    carrier:
      stringValue(data.carrier) ??
      stringValue(data.carrier_name) ??
      stringValue(data.provider),
    status,
    statusDetail:
      stringValue(trackingStatus.status_details) ??
      stringValue(trackingStatus.statusDetail) ??
      stringValue(data.status_details),
    location:
      stringValue(trackingStatus.location) ??
      stringValue(asObject(trackingStatus.location).city),
    occurredAt:
      stringValue(trackingStatus.status_date) ??
      stringValue(trackingStatus.object_created) ??
      stringValue(data.updated_at),
    payload,
  };
}

function trackingUpdates(payload: unknown): TrackingUpdate[] {
  const update = shippoUpdate(payload);
  return update ? [update] : [];
}

async function findShipmentId(
  supabase: NonNullable<ReturnType<typeof getSupabaseAdminClient>>,
  update: TrackingUpdate,
): Promise<string | null> {
  if (!update.trackingNumber && !update.externalShipmentId) {
    return null;
  }

  const filters = [
    update.trackingNumber ? `tracking_number.eq.${update.trackingNumber}` : "",
    update.externalShipmentId ? `external_shipment_id.eq.${update.externalShipmentId}` : "",
  ].filter(Boolean);

  if (filters.length === 0) {
    return null;
  }

  const { data } = await supabase
    .from("shipments")
    .select("id")
    .or(filters.join(","))
    .maybeSingle();

  return typeof data?.id === "string" ? data.id : null;
}

async function notifyTrackingUpdateSafely(
  supabase: NonNullable<ReturnType<typeof getSupabaseAdminClient>>,
  input: Parameters<typeof notifyTrackingUpdate>[1],
) {
  try {
    await notifyTrackingUpdate(supabase, input);
  } catch (error) {
    console.error("[soundsource-email] tracking notification failed", {
      shipmentId: input.shipmentId,
      status: input.status,
      error: error instanceof Error ? error.message : error,
    });
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ provider: string }> },
) {
  const { provider: providerParam } = await context.params;
  if (providerParam !== "shippo") {
    return NextResponse.json({ ok: false, message: "Unsupported logistics webhook provider." }, { status: 404 });
  }

  const provider = providerParam as WebhookProvider;
  if (!isAuthorized(request)) {
    return NextResponse.json(
      { ok: false, message: `${provider.toUpperCase()} webhook secret is not configured or did not match.` },
      { status: webhookSecret() ? 401 : 503 },
    );
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ ok: false, message: "Invalid webhook JSON." }, { status: 400 });
  }

  const supabase = getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json(
      { ok: false, message: "Supabase service role is not configured." },
      { status: 503 },
    );
  }

  const updates = trackingUpdates(payload);
  if (updates.length === 0) {
    return NextResponse.json({ ok: true, processed: 0 });
  }

  let processed = 0;
  for (const update of updates) {
    const shipmentId = await findShipmentId(supabase, update);
    const { error: eventError } = await supabase.from("tracking_events").insert({
      provider,
      event_id: update.eventId ?? null,
      shipment_id: shipmentId,
      tracking_number: update.trackingNumber ?? null,
      status: update.status,
      status_detail: update.statusDetail ?? "",
      location: update.location ?? "",
      occurred_at: update.occurredAt ?? null,
      payload: update.payload,
    });

    if (eventError) {
      return NextResponse.json({ ok: false, message: eventError.message }, { status: 500 });
    }

    if (shipmentId) {
      await supabase
        .from("shipments")
        .update({
          carrier: update.carrier ?? undefined,
          tracking_number: update.trackingNumber ?? undefined,
          external_shipment_id: update.externalShipmentId ?? undefined,
          external_status: update.status,
        })
        .eq("id", shipmentId);

      await notifyTrackingUpdateSafely(supabase, {
        eventKey: `tracking:${shipmentId}:${update.status}:${update.occurredAt ?? update.eventId ?? update.trackingNumber ?? "event"}`,
        shipmentId,
        status: update.status,
        statusDetail: update.statusDetail,
      });
      await maybeReleasePayoutForShipment(supabase, shipmentId);
    }

    processed += 1;
  }

  return NextResponse.json({ ok: true, processed });
}
