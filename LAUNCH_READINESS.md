# SoundSource Launch Readiness

Last checked: 2026-05-19

## Verified Locally

- `npm run lint` passes.
- `npm run build` passes.
- `SOUNDSOURCE_SMOKE_BASE_URL=http://localhost:3000 npm run launch:smoke` passes against the local dev server.
- Latest launch-prep changes have been deployed to Vercel production and aliased to `https://soundsource.store`.
- `npm run launch:smoke` passes against `https://soundsource.store`.
- The Next.js workspace-root tracing warning is fixed by pinning `outputFileTracingRoot`.
- Homepage, launch country pages, cart, account, and vendor portal routes load locally.
- Production homepage, United States storefront, cart, account, and vendor portal return public HTTPS `200`.
- Production browser QA found no console warnings or errors on homepage, United States storefront, cart, account, or vendor portal.
- United States, Canada, and Mexico country storefronts render without 404s or browser console errors.
- Real vendor profile navigation works for seeded vendors such as `/vendor/brooklyn-rhythm-lab`.
- Storefront search filtering works.
- Adding a listing to the cart updates the cart count and renders the cart summary.
- Unauthenticated checkout and logistics rate endpoints return expected `401` responses.
- Unauthenticated checkout, logistics rate, label, and vendor ship-from endpoints return expected `401` responses in production.
- Missing webhook secrets fail closed with `503` responses.
- Vercel CLI is authenticated, and the linked production project has the required production environment variable names configured.
- `soundsource.store` is attached to Vercel production, resolves to Vercel, and returns public HTTPS `200`.
- `www.soundsource.store` is attached to Vercel production, resolves through Vercel DNS, and returns public HTTPS `200`.
- Vercel production `NEXT_PUBLIC_SITE_URL` is set to `https://soundsource.store` and production has been redeployed.
- Google Workspace user alias domain setup is active for `soundsource.store`.
- Gmail is activated for `soundsource.store`; public DNS resolves MX `1 smtp.google.com.`.
- Public DNS resolves root SPF `v=spf1 include:_spf.google.com ~all`.
- Public DNS resolves DMARC `v=DMARC1; p=none; rua=mailto:zy@zymgmtco.com`.
- Public DNS resolves Google DKIM at `google._domainkey.soundsource.store`.
- `hello@zymgmtco.com` and `orders@zymgmtco.com` SoundSource Workspace groups have been created; both have `zy@zymgmtco.com` as a member.
- Receive tests to `hello@soundsource.store`, `support@soundsource.store`, and `orders@soundsource.store` landed in the `zy@zymgmtco.com` Workspace inbox.
- Gmail send-as identities are verified for `SoundSource <hello@soundsource.store>`, `SoundSource Support <support@soundsource.store>`, and `SoundSource Orders <orders@soundsource.store>`.
- Production Stripe webhook at `https://soundsource.store/api/payments/stripe/webhook` rejects unsigned events with `Missing Stripe signature header`, confirming the webhook secret is present.
- Stripe sandbox webhook destination `SoundSource checkout webhook` is registered for `checkout.session.completed` and `checkout.session.expired`.
- Stripe test-mode `checkout.session.completed` against production webhook handling marked sandbox order `e00ba9c5-404c-47f2-bd68-434d7e433ccf` from `pending` to `paid`, stored one `payment_events` row, and created sandbox buyer/vendor email events.
- Production Shippo webhook at `https://soundsource.store/api/logistics/webhooks/shippo` rejects missing or mismatched credentials with `401`, confirming the webhook secret is present.
- Shippo live `Track Updated` webhook is registered in the Shippo dashboard and accepts the configured tokenized URL.
- Shippo test token has been generated and verified with a direct test-mode shipment/rate request.
- Shippo live API token has been created, verified with a safe carrier-account API read, and added to Vercel production as `SHIPPO_API_TOKEN`.
- Shippo company info and print preferences are saved.
- Envia and Zonos production environment variables have been removed from Vercel; launch shipping is Shippo-only and DDP/Zonos remains deferred.
- Public launch listings are gated by `vendor_listings.listing_status = 'published'`; current production has `0` published launch listings and the sandbox listing remains draft.
- Built-in demo catalog data is disabled unless `NEXT_PUBLIC_ENABLE_DEMO_CATALOG=true`.
- Transactional email is wired through `email_events`: order confirmation, vendor order notification, label/shipping confirmation, and tracking updates record idempotency/status rows.
- Transactional email has a Resend delivery path plus `npm run email:smoke`; Resend domain verification is complete, `RESEND_API_KEY` is in Vercel production, and `SOUNDSOURCE_EMAIL_PROVIDER=resend` is set in Vercel production.
- Email notification hooks are fail-open, so email provider or `email_events` issues do not block paid-order, label, or tracking webhook success paths.
- Vercel production has `SOUNDSOURCE_EMAIL_PROVIDER=resend` and `SOUNDSOURCE_EMAIL_FROM=SoundSource <orders@soundsource.store>` configured.
- Stripe Connect payout automation is implemented behind `SOUNDSOURCE_PAYOUT_MODE=stripe_connect`: checkout records per-vendor payout rows, Stripe paid webhooks move them to awaiting delivery, and delivered tracking webhooks release Stripe transfers to connected vendors.
- Supabase production confirms `email_events` exists, RLS is enabled, and the service-only policy is present.
- Supabase production accepted a temporary sandbox `email_events` smoke write and final row count returned to `0`.
- `supabase/launch_rls_policy_fix.sql` has been applied to the current Supabase production project.
- Anonymous REST checks for `orders`, `shipments`, `order_items`, and `inventory_reservations` now return `200 []` instead of recursive RLS errors.
- Existing SoundSource Supabase project has sandbox-scoped buyer/vendor/listing/order/shipment rows.
- Local Shippo-shaped tracking webhook sample processed against `SSSANDBOXTRACK1` and inserted a `tracking_events` row.
- Public policy page exists at `/policies` with launch language for final sale, qualifying disputes, shipping damage, DOA/non-working delivery, insurance/signature thresholds, customs, restricted materials, seller payout timing, and support escalation.
- Launch seller fee is documented as 7.5% of item subtotal all-in, with a 5% vendor incentive for each vendor's first 30 calendar days after approval or activation.
- Cart checkout now requires buyer acknowledgement of SoundSource final-sale, shipping, customs, dispute, and restricted-material policies before opening Stripe Checkout.
- Checkout policy acceptance is enforced server-side and passed into Stripe Checkout/PaymentIntent metadata with policy version `launch-2026-05-18`.
- Vendor hub now shows the Stripe Connect payout timeline before fulfillment work.
- Local browser smoke confirms `/policies`, `/cart`, `/vendor/portal`, and the homepage render without app errors; `/policies` has no mobile horizontal overflow at 390px.

## Blocked Until Account Setup

- Local `.env.local` is still missing the Shippo API token by design; keep production secrets in Vercel and use a local-only sandbox env for full rate and label tests.

## Prelaunch Checklist

- Apply full `supabase/schema.sql` to any new Supabase project and verify RLS policies plus RPCs.
- Repeat the Stripe webhook setup in live mode before accepting real payments.
- Create real launch buyer/vendor accounts or convert approved launch vendors from sandbox-only data.
- Save a real default vendor ship-from address for each launch vendor.
- Add Shippo billing/card before purchasing real labels.
- Publish or approve launch listings with real stock, package dimensions, customs description, HS code, declared value, and preferred carrier.
- Keep launch catalog positioning focused on unique handmade or small-batch instruments, not mass-manufactured products.
- Apply `supabase/migrations/20260519221447_launch_connect_payouts_email_delivery.sql` to production before enabling automated payouts.
- Onboard each launch vendor to Stripe Connect, then store `stripe_connect_account_id`, `stripe_connect_charges_enabled=true`, and `stripe_connect_payouts_enabled=true` on their vendor profile.
- Set `SOUNDSOURCE_PAYOUT_MODE=stripe_connect` in production after at least one launch vendor is connected.
- Record each vendor's 5% incentive start and end dates in the seller agreement, vendor notes, or payout tracker before the first payout.
- Fetch live carrier rates for at least one Shippo route.
- Purchase one sandbox/test label where supported and verify shipment status, label URL, and tracking URL update.
- Send or replay production carrier tracking webhook samples after the first real/test provider shipment.
- Resend is configured and a live smoke email was accepted by Resend; review template content again before the final public-buyer walkthrough.
- Review `LAUNCH_EXPERIENCE_RUNBOOK.md` before the next launch walkthrough so customer, vendor/admin, and third-party responsibilities stay clear.
- Complete the final live test log and rollback fields in `LAUNCH_EXPERIENCE_RUNBOOK.md` before accepting real buyers.
- Envia has been removed from the launch plan after account deletion was requested.
- Defer Zonos/DDP until post-launch unless a specific launch shipment requires it.
- Review marketplace policies: vendor terms, refund policy, privacy policy, tax handling, customs/CITES handling, and support escalation.
- Review `LAUNCH_POLICIES_DRAFT.md` and `/policies` with counsel before broad public launch.
- Keep running `npm run launch:smoke` after each production deploy before accepting a live checkout.
