import { NextResponse } from "next/server";

import {
  parseStripeEvent,
  stripeWebhookConfigured,
  verifyStripeWebhookSignature,
} from "@/lib/payments/stripe";
import { cancelOrderPayouts, markOrderPayoutsAwaitingDelivery } from "@/lib/payments/payouts";
import { notifyOrderPaid } from "@/lib/email/notifications";
import { getSupabaseAdminClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

function orderIdFromEventObject(object: {
  client_reference_id?: string | null;
  metadata?: Record<string, string | undefined> | null;
}): string | undefined {
  return object.metadata?.order_id ?? object.client_reference_id ?? undefined;
}

async function notifyOrderPaidSafely(
  supabase: NonNullable<ReturnType<typeof getSupabaseAdminClient>>,
  orderId: string,
) {
  try {
    await notifyOrderPaid(supabase, orderId);
  } catch (error) {
    console.error("[soundsource-email] order paid notification failed", {
      orderId,
      error: error instanceof Error ? error.message : error,
    });
  }
}

export async function POST(request: Request) {
  const rawBody = await request.text();

  try {
    if (!stripeWebhookConfigured()) {
      return NextResponse.json(
        { received: false, message: "Stripe webhook secret is not configured." },
        { status: 503 },
      );
    }

    verifyStripeWebhookSignature(rawBody, request.headers.get("stripe-signature"));
  } catch (error) {
    return NextResponse.json(
      { received: false, message: error instanceof Error ? error.message : "Invalid signature." },
      { status: 400 },
    );
  }

  let event: ReturnType<typeof parseStripeEvent>;
  try {
    event = parseStripeEvent(rawBody);
  } catch (error) {
    return NextResponse.json(
      { received: false, message: error instanceof Error ? error.message : "Invalid event." },
      { status: 400 },
    );
  }

  const supabase = getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json(
      { received: false, message: "Supabase service role is not configured." },
      { status: 503 },
    );
  }

  const object = event.data.object;
  const orderId = orderIdFromEventObject(object);

  const { error: eventError } = await supabase.from("payment_events").insert({
    provider: "stripe",
    event_id: event.id,
    event_type: event.type,
    order_id: orderId ?? null,
    payload: event,
  });

  if (eventError?.code === "23505") {
    return NextResponse.json({ received: true, duplicate: true });
  }

  if (eventError) {
    return NextResponse.json(
      { received: false, message: eventError.message },
      { status: 500 },
    );
  }

  if (
    (event.type === "checkout.session.completed" && object.payment_status === "paid") ||
    event.type === "payment_intent.succeeded"
  ) {
    if (!orderId) {
      return NextResponse.json(
        { received: false, message: "Stripe event is missing order metadata." },
        { status: 400 },
      );
    }

    const { data, error } = await supabase.rpc("mark_order_paid", {
      p_order_id: orderId,
      p_payment_provider: "stripe",
      p_payment_session_id: object.object === "checkout.session" ? object.id ?? null : null,
      p_payment_intent_id:
        typeof object.payment_intent === "string" ? object.payment_intent : object.id ?? null,
      p_payment_reference: object.id ?? event.id,
    });

    if (error || data !== true) {
      return NextResponse.json(
        { received: false, message: error?.message ?? "Order was not marked paid." },
        { status: 500 },
      );
    }

    await notifyOrderPaidSafely(supabase, orderId);
    await markOrderPayoutsAwaitingDelivery(supabase, orderId, object.id ?? event.id);
  }

  if (event.type === "checkout.session.expired" && orderId) {
    await supabase.rpc("cancel_order_and_release_inventory", {
      p_order_id: orderId,
    });
    await cancelOrderPayouts(supabase, orderId);
  }

  return NextResponse.json({ received: true });
}
