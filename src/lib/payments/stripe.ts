import crypto from "node:crypto";

type StripeCheckoutSessionInput = {
  orderId: string;
  buyerEmail: string;
  totalUsd: number;
  successUrl: string;
  cancelUrl: string;
  policyVersion?: string;
  policyAcceptedAt?: string;
};

export type StripeCheckoutSession = {
  id: string;
  url?: string;
  payment_intent?: string | null;
};

export type StripeWebhookEvent = {
  id: string;
  type: string;
  data: {
    object: {
      id?: string;
      object?: string;
      payment_status?: string;
      payment_intent?: string | null;
      client_reference_id?: string | null;
      metadata?: Record<string, string | undefined> | null;
    };
  };
};

type StripeTransferInput = {
  amountCents: number;
  currency: string;
  destinationAccountId: string;
  transferGroup: string;
  idempotencyKey: string;
  metadata?: Record<string, string>;
};

export type StripeTransfer = {
  id: string;
  amount?: number;
  currency?: string;
  destination?: string;
};

const STRIPE_API_BASE_URL = "https://api.stripe.com/v1";
const STRIPE_WEBHOOK_TOLERANCE_SECONDS = 300;

export function isStripeConfigured(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY);
}

export function stripeWebhookConfigured(): boolean {
  return Boolean(process.env.STRIPE_WEBHOOK_SECRET);
}

function stripeSecretKey(): string {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) {
    throw new Error("Stripe is not configured. Set STRIPE_SECRET_KEY.");
  }

  return key;
}

function stripeWebhookSecret(): string {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) {
    throw new Error("Stripe webhook verification is not configured. Set STRIPE_WEBHOOK_SECRET.");
  }

  return secret;
}

function appendMetadata(params: URLSearchParams, prefix: string, metadata: Record<string, string>) {
  for (const [key, value] of Object.entries(metadata)) {
    params.append(`${prefix}[metadata][${key}]`, value);
  }
}

async function readStripeResponse(response: Response): Promise<unknown> {
  const body = await response.text();
  if (!body) {
    return {};
  }

  try {
    return JSON.parse(body);
  } catch {
    return { error: { message: body } };
  }
}

function stripeErrorMessage(payload: unknown): string {
  const object = payload && typeof payload === "object" ? (payload as Record<string, unknown>) : {};
  const error = object.error && typeof object.error === "object"
    ? (object.error as Record<string, unknown>)
    : {};
  const message = error.message;

  return typeof message === "string" && message.trim()
    ? message
    : "Stripe request failed.";
}

export async function createStripeCheckoutSession({
  orderId,
  buyerEmail,
  totalUsd,
  successUrl,
  cancelUrl,
  policyVersion,
  policyAcceptedAt,
}: StripeCheckoutSessionInput): Promise<StripeCheckoutSession> {
  const amountCents = Math.round(totalUsd * 100);
  if (amountCents <= 0) {
    throw new Error("Stripe Checkout requires a positive order total.");
  }

  const params = new URLSearchParams();
  params.append("mode", "payment");
  params.append("client_reference_id", orderId);
  params.append("customer_email", buyerEmail);
  params.append("success_url", successUrl);
  params.append("cancel_url", cancelUrl);
  params.append("line_items[0][quantity]", "1");
  params.append("line_items[0][price_data][currency]", "usd");
  params.append("line_items[0][price_data][unit_amount]", String(amountCents));
  params.append(
    "line_items[0][price_data][product_data][name]",
    `SoundSource order ${orderId.slice(0, 8)}`,
  );
  params.append(
    "line_items[0][price_data][product_data][description]",
    "Handmade and boutique electronic instruments, shipping, and any selected import-cost estimate.",
  );
  const metadata = {
    order_id: orderId,
    ...(policyVersion ? { policy_version: policyVersion } : {}),
    ...(policyAcceptedAt ? { policy_accepted_at: policyAcceptedAt } : {}),
  };
  params.append("metadata[order_id]", orderId);
  if (policyVersion) {
    params.append("metadata[policy_version]", policyVersion);
  }
  if (policyAcceptedAt) {
    params.append("metadata[policy_accepted_at]", policyAcceptedAt);
  }
  appendMetadata(params, "payment_intent_data", metadata);

  const response = await fetch(`${STRIPE_API_BASE_URL}/checkout/sessions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${stripeSecretKey()}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: params.toString(),
    cache: "no-store",
  });
  const payload = await readStripeResponse(response);

  if (!response.ok) {
    throw new Error(stripeErrorMessage(payload));
  }

  const session = payload as StripeCheckoutSession;
  if (!session.id) {
    throw new Error("Stripe did not return a checkout session ID.");
  }

  return session;
}

export async function createStripeTransfer({
  amountCents,
  currency,
  destinationAccountId,
  transferGroup,
  idempotencyKey,
  metadata = {},
}: StripeTransferInput): Promise<StripeTransfer> {
  if (amountCents <= 0) {
    throw new Error("Stripe transfer requires a positive seller payout amount.");
  }

  if (!destinationAccountId) {
    throw new Error("Stripe Connect destination account is missing.");
  }

  const params = new URLSearchParams();
  params.append("amount", String(amountCents));
  params.append("currency", currency.toLowerCase());
  params.append("destination", destinationAccountId);
  params.append("transfer_group", transferGroup);
  for (const [key, value] of Object.entries(metadata)) {
    params.append(`metadata[${key}]`, value);
  }

  const response = await fetch(`${STRIPE_API_BASE_URL}/transfers`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${stripeSecretKey()}`,
      "Content-Type": "application/x-www-form-urlencoded",
      "Idempotency-Key": idempotencyKey,
    },
    body: params.toString(),
    cache: "no-store",
  });
  const payload = await readStripeResponse(response);

  if (!response.ok) {
    throw new Error(stripeErrorMessage(payload));
  }

  const transfer = payload as StripeTransfer;
  if (!transfer.id) {
    throw new Error("Stripe did not return a transfer ID.");
  }

  return transfer;
}

function parseStripeSignature(header: string): { timestamp?: string; signatures: string[] } {
  return header.split(",").reduce(
    (acc, part) => {
      const [key, value] = part.split("=");
      if (key === "t") {
        acc.timestamp = value;
      }
      if (key === "v1" && value) {
        acc.signatures.push(value);
      }
      return acc;
    },
    { signatures: [] } as { timestamp?: string; signatures: string[] },
  );
}

function timingSafeEqualHex(left: string, right: string): boolean {
  try {
    const leftBuffer = Buffer.from(left, "hex");
    const rightBuffer = Buffer.from(right, "hex");
    return leftBuffer.length === rightBuffer.length && crypto.timingSafeEqual(leftBuffer, rightBuffer);
  } catch {
    return false;
  }
}

export function verifyStripeWebhookSignature(payload: string, signatureHeader: string | null): void {
  if (!signatureHeader) {
    throw new Error("Missing Stripe signature header.");
  }

  const { timestamp, signatures } = parseStripeSignature(signatureHeader);
  if (!timestamp || signatures.length === 0) {
    throw new Error("Invalid Stripe signature header.");
  }

  const timestampSeconds = Number(timestamp);
  if (!Number.isFinite(timestampSeconds)) {
    throw new Error("Invalid Stripe signature timestamp.");
  }

  const ageSeconds = Math.abs(Date.now() / 1000 - timestampSeconds);
  if (ageSeconds > STRIPE_WEBHOOK_TOLERANCE_SECONDS) {
    throw new Error("Stripe webhook signature timestamp is outside the tolerance window.");
  }

  const expected = crypto
    .createHmac("sha256", stripeWebhookSecret())
    .update(`${timestamp}.${payload}`, "utf8")
    .digest("hex");

  if (!signatures.some((signature) => timingSafeEqualHex(signature, expected))) {
    throw new Error("Stripe webhook signature verification failed.");
  }
}

export function parseStripeEvent(payload: string): StripeWebhookEvent {
  const event = JSON.parse(payload) as StripeWebhookEvent;
  if (!event.id || !event.type) {
    throw new Error("Invalid Stripe webhook event.");
  }

  return event;
}
