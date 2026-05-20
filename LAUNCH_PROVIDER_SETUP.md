# SoundSource Provider Setup

Last checked: 2026-05-13

## Current Deploy Target

- Vercel project: `soundsourcepercussion`
- Latest ready production deployment: `https://soundsourcepercussion-8miyq00yy-zach-yanezs-projects.vercel.app`
- Public production base URL: `https://soundsource.store`
- Current Vercel aliases:
  - `https://soundsource.store`
  - `https://www.soundsource.store`
  - `https://soundsourcepercussion-zach-yanezs-projects.vercel.app`
  - `https://soundsourcepercussion-zachyanez-3134-zach-yanezs-projects.vercel.app`

Generated Vercel URLs remain protected by Vercel SSO. The custom domains are public and should be used for customer traffic and provider webhooks.

## Webhook Endpoints

Use `https://soundsource.store` for provider dashboards. Do not register generated Vercel deployment URLs or the dead `https://manophonics.vercel.app` URL.

Stripe:

```text
https://soundsource.store/api/payments/stripe/webhook
```

Shippo:

```text
https://soundsource.store/api/logistics/webhooks/shippo?token={SHIPPO_WEBHOOK_SECRET}
```

If a logistics provider supports custom headers, prefer `x-soundsource-webhook-secret: {PROVIDER_WEBHOOK_SECRET}` instead of the `token` query parameter. The app accepts both.

## Verified Runtime Behavior

- Stripe webhook endpoint returns `400` for unsigned events, confirming `STRIPE_WEBHOOK_SECRET` is active at runtime.
- Stripe sandbox destination `SoundSource checkout webhook` is active for `checkout.session.completed` and `checkout.session.expired`.
- Shippo webhook endpoint returns `401` for missing or mismatched token/header, confirming `SHIPPO_WEBHOOK_SECRET` is active at runtime.
- Shippo live `Track Updated` webhook is registered and the configured tokenized URL returns `200` for an authorized empty test payload.
- Shippo test token has been generated and verified against Shippo's test shipment/rate API.
- Shippo live API token has been created, verified with a safe carrier-account API read, and added to Vercel production as `SHIPPO_API_TOKEN`.
- Shippo company info and print preferences are saved.
- Envia and Zonos production environment variables have been removed from Vercel so launch shipping stays Shippo-only.
- Transactional email is configured for Resend in Vercel production. The app records `email_events`; `RESEND_API_KEY` is present, `SOUNDSOURCE_EMAIL_PROVIDER=resend` is set, and a live `npm run email:smoke` was accepted by Resend.
- Automated seller payouts are implemented through Stripe Connect transfers after delivered tracking. Enable with `SOUNDSOURCE_PAYOUT_MODE=stripe_connect` only after applying the payout migration and storing connected-account IDs plus enabled flags on vendor profiles.
- Google Workspace has `soundsource.store` added as a user alias domain under `zy@zymgmtco.com`'s Workspace admin account.
- Gmail is activated for `soundsource.store`; public MX resolves to `1 smtp.google.com.`.
- Namecheap DNS has Google verification, SPF, DMARC, and Google DKIM TXT records published for `soundsource.store`.
- Workspace group `hello@zymgmtco.com` has been created for SoundSource and receives the alias-domain address `hello@soundsource.store`.
- Existing Workspace group `support@zymgmtco.com` should receive the alias-domain address `support@soundsource.store`; do not rename it until confirming whether other brands rely on the current group.
- Workspace group `orders@zymgmtco.com` has been created for SoundSource and receives the alias-domain address `orders@soundsource.store`; `zy@zymgmtco.com` has been added as a member.
- Receive tests from Gmail to `hello@soundsource.store`, `support@soundsource.store`, and `orders@soundsource.store` landed in the `zy@zymgmtco.com` Workspace inbox.
- Gmail send-as identities are verified for `SoundSource <hello@soundsource.store>`, `SoundSource Support <support@soundsource.store>`, and `SoundSource Orders <orders@soundsource.store>`.
- Public listings are now published-only; current production has `0` published launch listings.
- `https://soundsource.store` returns public HTTPS `200`.
- `https://www.soundsource.store` returns public HTTPS `200`.
- Vercel production `NEXT_PUBLIC_SITE_URL` is set to `https://soundsource.store`.
- Existing SoundSource Supabase project has sandbox-scoped buyer/vendor/listing/order/shipment rows for launch testing.
- Stripe test-mode `checkout.session.completed` was triggered against production webhook handling for sandbox order `e00ba9c5-404c-47f2-bd68-434d7e433ccf`; Supabase marked the order `paid`, stored one `payment_events` row, and created sandbox buyer/vendor email events.
- Local Shippo-shaped tracking webhook payload processed and inserted a row into `tracking_events` for `SSSANDBOXTRACK1`.

## Setup Order

1. Add Shippo billing/card before purchasing real labels.
2. Repeat the Stripe webhook setup in live mode before accepting real payments; keep vendor payouts manual for MVP.
3. Fetch live carrier rates through Shippo for one real route.
4. Purchase one sandbox/test label where supported, or one low-risk live label after Shippo billing is added.
5. Confirm listing data for launch inventory reflects unique handmade or small-batch instruments, not mass-manufactured products.
6. Review Resend template content and sender behavior during the final controlled checkout walkthrough.
7. Apply the Stripe Connect payout migration, onboard launch vendors, store connected-account IDs and enabled flags, then set `SOUNDSOURCE_PAYOUT_MODE=stripe_connect`.
