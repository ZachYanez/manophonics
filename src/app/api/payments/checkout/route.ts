import { NextResponse } from "next/server";

import { createStripeCheckoutSession, isStripeConfigured } from "@/lib/payments/stripe";
import { requireAuthenticatedUser } from "@/lib/supabase/server";

type PaymentCheckoutPayload = {
  orderId?: string;
};

type OrderPaymentRow = {
  id: string;
  buyer_id: string;
  total_usd: number;
  status: "pending" | "paid" | "cancelled";
  payment_session_id: string | null;
};

export const dynamic = "force-dynamic";

function requestBaseUrl(request: Request): string {
  return (
    process.env.NEXT_PUBLIC_SITE_URL ||
    request.headers.get("origin") ||
    new URL(request.url).origin
  ).replace(/\/+$/g, "");
}

export async function POST(request: Request) {
  let payload: PaymentCheckoutPayload;
  let auth: Awaited<ReturnType<typeof requireAuthenticatedUser>>;

  try {
    auth = await requireAuthenticatedUser(request);
  } catch (error) {
    return NextResponse.json(
      { ok: false, message: error instanceof Error ? error.message : "Unauthorized." },
      { status: 401 },
    );
  }

  try {
    payload = (await request.json()) as PaymentCheckoutPayload;
  } catch {
    return NextResponse.json(
      { ok: false, message: "Invalid payment checkout request JSON." },
      { status: 400 },
    );
  }

  if (!payload.orderId) {
    return NextResponse.json(
      { ok: false, message: "Order ID is required before starting payment." },
      { status: 400 },
    );
  }

  const { supabase, user } = auth;
  const { data, error } = await supabase
    .from("orders")
    .select("id,buyer_id,total_usd,status,payment_session_id")
    .eq("id", payload.orderId)
    .maybeSingle();

  if (error || !data) {
    return NextResponse.json(
      { ok: false, message: error?.message ?? "Order not found." },
      { status: 404 },
    );
  }

  const order = data as OrderPaymentRow;
  if (order.buyer_id !== user.id) {
    return NextResponse.json(
      { ok: false, message: "Order does not belong to the current user." },
      { status: 403 },
    );
  }

  if (order.status !== "pending") {
    return NextResponse.json(
      { ok: false, message: "Only pending orders can be paid." },
      { status: 409 },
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

  try {
    const baseUrl = requestBaseUrl(request);
    const session = await createStripeCheckoutSession({
      orderId: order.id,
      buyerEmail: user.email ?? "",
      totalUsd: Number(order.total_usd),
      successUrl: `${baseUrl}/account?payment=success&order=${order.id}`,
      cancelUrl: `${baseUrl}/cart?payment=cancelled&order=${order.id}`,
    });

    const { error: updateError } = await supabase
      .from("orders")
      .update({
        payment_provider: "stripe",
        payment_status: "checkout_started",
        payment_session_id: session.id,
        payment_intent_id: session.payment_intent ?? null,
        payment_reference: session.url ?? session.id,
      })
      .eq("id", order.id)
      .eq("buyer_id", user.id)
      .eq("status", "pending");

    if (updateError) {
      return NextResponse.json({ ok: false, message: updateError.message }, { status: 500 });
    }

    return NextResponse.json({
      ok: true,
      orderId: order.id,
      paymentUrl: session.url,
      message: "Stripe Checkout session created.",
    });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        message: error instanceof Error ? error.message : "Unable to start Stripe Checkout.",
      },
      { status: 502 },
    );
  }
}
