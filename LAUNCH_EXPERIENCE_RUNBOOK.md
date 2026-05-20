# SoundSource Launch Experience Runbook

Last checked: 2026-05-19

## Current Scope

SoundSource is a minimal marketplace stack: Next.js on Vercel, Supabase for auth/data/RLS, Stripe Checkout for payment capture, Stripe Connect transfers for automated seller payouts, Shippo for rates/labels/tracking, and a transactional email layer that can run in sandbox mode or send through Resend.

Launch positioning remains curated handmade, small-batch, restored, customized, or workshop-made instruments. Do not publish generic mass-manufactured listings unless the item has a clear maker-specific story.

## Customer Purchase Path

1. Customer browses only `published` listings.
2. Customer adds item to cart.
3. Checkout requires authentication, a destination address, and policy acknowledgement.
4. Logistics rates are fetched through Shippo where possible.
5. Stripe Checkout collects payment and receives order/policy metadata.
6. Stripe webhook records the event and marks the order paid.
7. Buyer order-confirmation email is recorded, and sent when `SOUNDSOURCE_EMAIL_PROVIDER=resend`.
8. Vendor fulfillment email is recorded, and sent when `SOUNDSOURCE_EMAIL_PROVIDER=resend`.
9. Vendor buys or records shipment label.
10. Buyer receives shipment/tracking email events, and connected sellers are paid automatically after delivered tracking clears the payout rules.

## Vendor And Admin Path

1. Vendor profile has `role = vendor`, `vendor_slug`, contact details, and a default ship-from address.
2. Vendor listings stay `draft` until image, stock, packaging, customs, and shipping fields are reviewed.
3. Admin or database operator publishes launch-ready listings by setting `listing_status = 'published'`.
4. Vendor portal shows paid shipments and allows Shippo label purchase once payment is captured.
5. Stripe Connect payout rows are created per vendor; paid orders wait for delivery before transfer.
6. Support/admin work happens through Supabase table review, Stripe Dashboard, Shippo Dashboard, and branded inboxes until a dedicated admin console is worth building.

## Automated Payout Process

Stripe Connect transfers are the automated seller payout path when `SOUNDSOURCE_PAYOUT_MODE=stripe_connect`. Checkout fails closed for connected-payout listings unless the vendor profile has a `stripe_connect_account_id` and both `stripe_connect_charges_enabled` and `stripe_connect_payouts_enabled` are true.

Launch seller fee:
- Standard seller fee is 7.5% of item subtotal, inclusive of SoundSource's standard payment processing cost.
- Do not deduct a separate standard card-processing fee from the seller payout unless a separate seller agreement explicitly says so.
- Vendor incentive fee is 5% of item subtotal, all-in, for a vendor's first 30 calendar days after approval or activation.
- Record each vendor's incentive start and end dates in the seller agreement, vendor notes, or payout tracker before the first payout.
- Shipping label costs charged to the seller, insurance, refunds, chargebacks, carrier-claim shortfalls, repair contributions, taxes, duties, and import fees remain pass-through deductions or adjustments where applicable.

For each payout:

1. Checkout creates one `order_vendor_payouts` row per vendor with the launch seller fee, net amount, payout destination, and `pending_payment` status.
2. A signed Stripe paid webhook marks the order paid and moves connected payout rows to `awaiting_delivery`.
3. A Shippo tracking webhook updates shipment status. When every shipment for that order/vendor is delivered, the app creates an idempotent Stripe transfer to the connected account.
4. Successful transfers set `order_vendor_payouts.payout_status = 'paid'` with the Stripe transfer ID.
5. Missing connected-account data, zero/negative payout amounts, failed transfers, disputes, chargebacks, carrier claims, customs exceptions, and policy reviews should be moved to `manual_review` or handled directly in Stripe/Supabase.

Hold payout if any required evidence is missing, the item is not delivered, a buyer dispute or chargeback exists, the shipment is in customs exception, or the seller account is under review.

## Third-Party Responsibilities

Supabase:
- Source of truth for users, profiles, listings, carts, orders, shipments, tracking events, and email events.
- RLS protects public tables; service-role server routes handle privileged writes.

Stripe:
- Hosted payment collection through Checkout.
- Webhook source for paid and expired checkout sessions.
- Stripe receipts can remain enabled, but SoundSource email owns marketplace-specific buyer/vendor context.
- Stripe Connect transfers release seller payouts after delivery when connected-account data is complete.

Shippo:
- Carrier rates, labels, tracking numbers, label URLs, and tracking webhooks.
- Billing/card is required before real labels can be purchased.
- Use sandbox/test paths wherever available before buying any live labels.

Vercel:
- Hosts the app and stores runtime environment variables.
- `soundsource.store` and `www.soundsource.store` are the public production URLs.

Email Provider:
- Current production mode is `SOUNDSOURCE_EMAIL_PROVIDER=resend`; provider sends are enabled after Resend domain verification, `RESEND_API_KEY`, and a production redeploy.
- Email templates and idempotency records are stored in `email_events`.
- Before broad launch, review the email templates and confirm the buyer/vendor messages in the final controlled checkout walkthrough.

Google Workspace:
- Human inboxes for support, vendor communication, and founder/admin correspondence.
- `soundsource.store` is configured as a user alias domain.
- Gmail is activated through Google MX, with SPF, DMARC, and Google DKIM published in DNS.
- `hello@soundsource.store` maps through the `hello@zymgmtco.com` group.
- `support@soundsource.store` should map through the existing `support@zymgmtco.com` group.
- `orders@soundsource.store` maps through the `orders@zymgmtco.com` group, with `zy@zymgmtco.com` added as a member.
- Receive tests for all three branded aliases landed in the `zy@zymgmtco.com` Workspace inbox.
- Gmail send-as is verified for `hello@soundsource.store`, `support@soundsource.store`, and `orders@soundsource.store`.

## No-Charge Test Plan

Run these without incurring live provider charges:

1. `npm run lint`
2. `npm run build`
3. `SOUNDSOURCE_SMOKE_BASE_URL=http://localhost:3000 npm run launch:smoke` for local no-charge smoke checks.
4. Public route smoke: `/`, `/country/united-states`, `/policies`, `/cart`, `/account`, `/vendor/portal`
5. Unsigned Stripe webhook returns `400` or a fail-closed configuration error.
6. Missing Shippo webhook secret returns `401` or a fail-closed configuration error.
7. Supabase confirms `email_events` exists, RLS is enabled, and sandbox records can be written by service role.
8. Stripe test-mode webhook replay against production webhook handling.
9. Shippo test shipment/rate request using Shippo test token.
10. Shippo tracking webhook sample against a sandbox tracking number.
11. `npm run email:smoke` with sandbox mode, then with Resend after provider credentials are configured.

## Final Live Test Log

Complete this immediately before accepting real buyers. Keep values in the private operations tracker, not in public docs if they contain sensitive customer data.

| Field | Value |
| --- | --- |
| Test date/time | TBD |
| Operator | TBD |
| Production deploy URL / commit | TBD |
| Live test order ID | TBD |
| Stripe Checkout Session ID | TBD |
| Stripe PaymentIntent ID | TBD |
| Stripe webhook event ID | TBD |
| Shippo shipment ID | TBD |
| Shippo selected rate ID | TBD |
| Shippo label or transaction ID | TBD |
| Carrier / service | TBD |
| Tracking number | TBD |
| Label URL stored on shipment | yes/no |
| Tracking URL stored on shipment | yes/no |
| Buyer email event recorded/sent | yes/no |
| Vendor email event recorded/sent | yes/no |
| Refund/void required after test | yes/no |
| Final result | pass/fail |

Minimum pass criteria:

1. Production checkout creates a Stripe Checkout Session and returns the buyer to SoundSource.
2. Signed Stripe webhook marks the order paid and records a `payment_events` row.
3. Inventory reservation is captured or otherwise accounted for.
4. Vendor shipment appears in the vendor portal.
5. Shippo rate lookup returns at least one valid carrier rate.
6. Label purchase stores carrier, service, tracking number, label URL, tracking URL, and external shipment ID.
7. Tracking webhook sample records a `tracking_events` row and updates shipment status.
8. Buyer and vendor transactional email events are recorded, and live email sends if the provider is enabled.

## Rollback Steps

Use this sequence if the live test fails after payment capture or label purchase:

1. Pause buyer traffic by removing public launch links, unpublishing affected listings, or rolling back the Vercel alias to the last known-good deployment.
2. In Stripe Dashboard, stop or pause the failing webhook destination only if it is causing repeated bad writes; otherwise leave it active and fix idempotently.
3. Refund the live test payment in Stripe if the test should not settle.
4. Void the Shippo label when supported, or mark it as test-only in the operations tracker if voiding is not available.
5. In Supabase, return affected `vendor_listings.in_stock`, `orders.status`, `payment_status`, `shipments.status`, and tracking fields to the intended state. Prefer explicit SQL updates over deletes so audit context remains understandable.
6. Record the incident with the order ID, provider IDs, root cause, corrective change, and whether any customer/vendor communication is needed.
7. Re-run `npm run lint`, `npm run build`, production `npm run launch:smoke`, signed Stripe webhook replay, Shippo rate/label test, and tracking webhook test before re-opening traffic.

## Remaining Setup Decisions

1. Transactional email provider: Resend or Postmark.
2. Transactional provider DNS records after provider choice.
3. First launch vendors and listings.
4. Shippo billing/card for real labels.
5. Stripe live webhook confirmation and one low-risk live checkout when ready.
6. Support policies: review `LAUNCH_POLICIES_DRAFT.md` and `/policies`, then finalize refunds, shipping damage, customs/CITES, returns, privacy, and vendor terms.
7. Admin comfort level: continue using dashboards/Supabase table review, or add a lightweight internal admin view.
