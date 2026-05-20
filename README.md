# SoundSource

SoundSource is a marketplace for handmade percussion instruments, built around geographic discovery, country-based browsing, and vendor-managed listings.

The experience is designed to make global instrument discovery feel visual and curated rather than catalog-heavy, while still supporting commerce workflows like carts, orders, and shipment tracking.

## Highlights

- Interactive globe and country-based marketplace discovery
- Filtering by instrument type, price, and size
- Vendor listings, profiles, and shipment status workflows
- Buyer cart and checkout flow with account-aware gating
- Supabase-backed persistence for listings, orders, and shipping records

## Tech Stack

- Next.js 15 (App Router)
- TypeScript
- Supabase
- Framer Motion
- react-simple-maps and world-atlas

## Local Development

```bash
npm install
npm run dev
```

Open `http://localhost:3000` after the app starts.

## Environment Setup

Create a local environment file from `.env.example` and provide the required Supabase values:

```bash
cp .env.example .env.local
```

Expected local variables for browsing, account, and persisted marketplace data include:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`

Checkout, payment webhooks, live Shippo rates, labels, and tracking also require:

- `SUPABASE_SERVICE_ROLE_KEY`
- `NEXT_PUBLIC_SITE_URL`
- `STRIPE_SECRET_KEY`
- `STRIPE_WEBHOOK_SECRET`
- `SHIPPO_API_TOKEN`
- `SHIPPO_WEBHOOK_SECRET`
- `SOUNDSOURCE_EMAIL_PROVIDER`
- `SOUNDSOURCE_EMAIL_FROM`

Deferred provider options include `ZONOS_CREDENTIAL_TOKEN`.
Keep this empty unless intentionally enabling DDP landed-cost estimates.

Email delivery defaults to `SOUNDSOURCE_EMAIL_PROVIDER="sandbox"`, which records email events
without sending. Set `SOUNDSOURCE_EMAIL_PROVIDER="resend"` and `RESEND_API_KEY` only when
branded transactional emails are ready to go live.

If you are standing up the full data layer locally, apply the schema in `supabase/schema.sql` first.

## Data Model Notes

The current marketplace flow uses tables for:

- `profiles`
- `vendor_listings`
- `orders`
- `order_items`
- `shipments`

## Repository Note

The repo includes static starter marketplace data alongside Supabase-backed flows, which makes it easy to iterate on the browsing experience while the marketplace dataset grows.
