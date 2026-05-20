# SoundSource Launch Listings

Last checked: 2026-05-13

## Current State

- Public launch listings: `0`
- Sandbox listing: `Small-Batch Ash Frame Drum`, kept as `draft`
- Built-in demo catalog: disabled unless `NEXT_PUBLIC_ENABLE_DEMO_CATALOG=true`
- Public catalog rule: only `vendor_listings.listing_status = 'published'` appears in storefronts or checkout

## Listing Approval Rule

Launch inventory should be unique handmade, small-batch, or workshop-made instruments. Do not publish mass-manufactured catalog products unless the listing is clearly for a unique modified, restored, customized, or otherwise maker-specific piece.

## Required Vendor Setup

Each launch vendor needs:

- Vendor account with `role = vendor`
- Stable `vendor_slug`
- Public vendor display name
- Phone and support email
- Default ship-from address
- Shippo/manual fulfillment choice

## Required Listing Fields

Each launch listing needs:

- Title
- Instrument type
- Size: `small`, `medium`, or `large`
- Price in USD
- Stock count
- Material
- Finish
- Description
- Image URL or local production asset path
- Packed weight in pounds
- Packed length, width, and height in inches
- Origin country
- HS code, usually `9206.00` for percussion instruments unless a better code applies
- Customs description
- Materials declaration
- Declared value in USD
- Fragile flag
- Insurance preference and insured value
- Oversized flag
- Duty payment term: use `dap` for launch
- Shipping provider: `shippo` or `manual`

## CSV Intake Header

```csv
vendor_email,vendor_display_name,vendor_slug,vendor_country_slug,ship_from_name,ship_from_company,ship_from_email,ship_from_phone,ship_from_street,ship_from_address_2,ship_from_city,ship_from_region,ship_from_postal_code,ship_from_country_slug,title,instrument_type,size,price_usd,in_stock,material,finish,description,image,package_weight_lb,package_length_in,package_width_in,package_height_in,origin_country_slug,hs_code,customs_description,materials_declaration,contains_endangered_materials,cites_permit_number,declared_value_usd,fragile,insurance_requested,insurance_value_usd,oversized,duty_payment_term,preferred_shipping_provider,listing_status
```

Use `listing_status=draft` while reviewing. Change to `published` only after the vendor, image, stock, packaging, and customs fields are confirmed.
