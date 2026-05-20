# SoundSource Sandbox Setup

Last checked: 2026-05-12

## Goal

Use the existing SoundSource Supabase project for sandbox-scoped launch testing unless a separate Supabase sandbox is approved later. Test rows are namespaced with `sandbox-*` emails, vendor slug, payment reference, and tracking number so they can be identified cleanly.

## Status

- Stripe CLI is installed locally.
- `.env.local` has Stripe test publishable and secret keys.
- Existing SoundSource Supabase project `poevpvxvtqxzcxenlglj` has been seeded with sandbox buyer/vendor/listing/order/shipment rows.
- Local Shippo-shaped tracking webhook payload processed against `SSSANDBOXTRACK1`.
- Missing logistics webhook credentials reject with `401`.
- A paid Supabase project in the current `ZY MGMT CO` org would add cost, so do not create one there unless approved.
- Shippo test token has been generated and verified with a direct test-mode shipment/rate request.

## Required Sandbox Environment

Create `.env.sandbox.local` locally. Do not commit it.

```text
NEXT_PUBLIC_SUPABASE_URL="https://your-sandbox-ref.supabase.co"
NEXT_PUBLIC_SUPABASE_ANON_KEY="your-sandbox-anon-key"
SUPABASE_SERVICE_ROLE_KEY="your-sandbox-service-role-key"
NEXT_PUBLIC_SITE_URL="http://localhost:3001"
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY="pk_test_..."
STRIPE_SECRET_KEY="sk_test_..."
STRIPE_WEBHOOK_SECRET="whsec_..."
SHIPPO_API_TOKEN="shippo_test_..."
SHIPPO_API_BASE_URL="https://api.goshippo.com"
SHIPPO_WEBHOOK_SECRET="sandbox-shippo-webhook-secret"
SOUNDSOURCE_EMAIL_PROVIDER="sandbox"
SOUNDSOURCE_PAYOUT_MODE="manual"
SANDBOX_BUYER_EMAIL="sandbox+buyer@soundsource.store"
SANDBOX_BUYER_PASSWORD="generate-a-real-password"
SANDBOX_VENDOR_EMAIL="sandbox+vendor@soundsource.store"
SANDBOX_VENDOR_PASSWORD="generate-a-real-password"
```

## Setup Order

1. Keep using the existing SoundSource Supabase project for immediate sandbox testing.
2. If a separate Supabase sandbox is approved later, apply `supabase/schema.sql` in that sandbox SQL editor.
3. Copy the target project URL, anon key, and service-role key into `.env.sandbox.local`.
4. Run `npm run sandbox:seed`.
5. Add the Shippo test token as `SHIPPO_API_TOKEN` in local-only sandbox env when running full app checkout tests.
6. Start the app with sandbox env loaded and run a Stripe CLI webhook forwarder.
7. Run checkout, Shippo rates, label, and tracking webhook tests.

## Seeded Test Data

The seed script creates:

- Buyer: `sandbox+buyer@soundsource.store`
- Vendor: `sandbox+vendor@soundsource.store`
- Vendor slug: `sandbox-maker`
- Listing: `Small-Batch Ash Frame Drum`
- Default ship-from: Austin, Texas sandbox workshop
- Paid order and shipment with tracking number `SSSANDBOXTRACK1`

The seed listing is intentionally framed as a unique handmade/small-batch instrument, matching the launch catalog direction.

## Local Commands

```bash
set -a
source .env.sandbox.local
set +a
npm run dev -- --port 3001
```

In another terminal:

```bash
stripe listen --forward-to localhost:3001/api/payments/stripe/webhook
```

Copy the `whsec_...` value into `STRIPE_WEBHOOK_SECRET`, restart the dev server, then run checkout tests.

## Tracking Webhook Smoke Tests

Shippo:

```bash
curl -X POST "http://localhost:3001/api/logistics/webhooks/shippo?token=$SHIPPO_WEBHOOK_SECRET" \
  -H "content-type: application/json" \
  --data '{"event":"sandbox-track","data":{"tracking_number":"SSSANDBOXTRACK1","carrier":"shippo","tracking_status":{"status":"TRANSIT","status_details":"Sandbox transit event","status_date":"2026-05-12T20:00:00Z"}}}'
```
