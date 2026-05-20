#!/usr/bin/env node

import { createClient } from "@supabase/supabase-js";
import { readFileSync, existsSync } from "node:fs";

const envFile = process.argv[2] ?? ".env.sandbox.local";

function parseEnvFile(path) {
  if (!existsSync(path)) {
    return {};
  }

  const env = {};
  const content = readFileSync(path, "utf8");
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const separator = trimmed.indexOf("=");
    if (separator < 0) continue;

    const key = trimmed.slice(0, separator).trim();
    let value = trimmed.slice(separator + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    env[key] = value;
  }
  return env;
}

const fileEnv = parseEnvFile(envFile);
const env = { ...fileEnv, ...process.env };

function required(name) {
  const value = env[name];
  if (!value) {
    throw new Error(`Missing ${name}. Add it to ${envFile} or export it in your shell.`);
  }
  return value;
}

const supabaseUrl = required("NEXT_PUBLIC_SUPABASE_URL");
const serviceRoleKey = required("SUPABASE_SERVICE_ROLE_KEY");
const buyerEmail = env.SANDBOX_BUYER_EMAIL ?? "sandbox+buyer@soundsource.store";
const vendorEmail = env.SANDBOX_VENDOR_EMAIL ?? "sandbox+vendor@soundsource.store";
const buyerPassword = required("SANDBOX_BUYER_PASSWORD");
const vendorPassword = required("SANDBOX_VENDOR_PASSWORD");

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
  },
});

async function upsertUser(email, password) {
  const { data: created, error: createError } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });

  if (!createError && created.user) {
    return created.user;
  }

  const { data: users, error: listError } = await supabase.auth.admin.listUsers();
  if (listError) {
    throw listError;
  }

  const existing = users.users.find((user) => user.email?.toLowerCase() === email.toLowerCase());
  if (!existing) {
    throw createError;
  }

  const { data: updated, error: updateError } = await supabase.auth.admin.updateUserById(
    existing.id,
    {
      password,
      email_confirm: true,
    },
  );
  if (updateError) {
    throw updateError;
  }

  return updated.user;
}

async function upsertProfile(profile) {
  const { error } = await supabase.from("profiles").upsert(profile, {
    onConflict: "user_id",
  });
  if (error) throw error;
}

async function upsertDefaultShipFrom(row) {
  const { data: existing, error: lookupError } = await supabase
    .from("vendor_ship_from_addresses")
    .select("id")
    .eq("vendor_slug", row.vendor_slug)
    .eq("is_default", true)
    .maybeSingle();
  if (lookupError) throw lookupError;

  const query = existing?.id
    ? supabase.from("vendor_ship_from_addresses").update(row).eq("id", existing.id)
    : supabase.from("vendor_ship_from_addresses").insert(row);

  const { error } = await query;
  if (error) throw error;
}

async function upsertListing(row) {
  const { data: existing, error: lookupError } = await supabase
    .from("vendor_listings")
    .select("id")
    .eq("vendor_slug", row.vendor_slug)
    .eq("title", row.title)
    .maybeSingle();
  if (lookupError) throw lookupError;

  const query = existing?.id
    ? supabase.from("vendor_listings").update(row).eq("id", existing.id)
    : supabase.from("vendor_listings").insert(row);

  const { data, error } = await query.select("id").single();
  if (error) throw error;
  return data;
}

async function upsertOrder(row) {
  const { data: existing, error: lookupError } = await supabase
    .from("orders")
    .select("id")
    .eq("buyer_id", row.buyer_id)
    .eq("payment_reference", row.payment_reference)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (lookupError) throw lookupError;

  const query = existing?.id
    ? supabase.from("orders").update(row).eq("id", existing.id)
    : supabase.from("orders").insert(row);

  const { data, error } = await query.select("id").single();
  if (error) throw error;
  return data;
}

async function upsertOrderItem(row) {
  const { data: existing, error: lookupError } = await supabase
    .from("order_items")
    .select("id")
    .eq("order_id", row.order_id)
    .eq("listing_id", row.listing_id)
    .maybeSingle();
  if (lookupError) throw lookupError;

  const query = existing?.id
    ? supabase.from("order_items").update(row).eq("id", existing.id)
    : supabase.from("order_items").insert(row);

  const { error } = await query;
  if (error) throw error;
}

async function upsertShipment(row) {
  const { data: existing, error: lookupError } = await supabase
    .from("shipments")
    .select("id")
    .eq("tracking_number", row.tracking_number)
    .maybeSingle();
  if (lookupError) throw lookupError;

  const query = existing?.id
    ? supabase.from("shipments").update(row).eq("id", existing.id)
    : supabase.from("shipments").insert(row);

  const { error } = await query;
  if (error) throw error;
}

async function main() {
  const buyer = await upsertUser(buyerEmail, buyerPassword);
  const vendor = await upsertUser(vendorEmail, vendorPassword);

  await upsertProfile({
    user_id: buyer.id,
    name: "Sandbox Buyer",
    role: "buyer",
    phone: "5555550101",
    country_slug: "united-states",
    street_address: "1 Market St",
    address_line2: "",
    city: "San Francisco",
    region: "CA",
    postal_code: "94105",
    vendor_slug: null,
  });

  await upsertProfile({
    user_id: vendor.id,
    name: "Sandbox Maker",
    role: "vendor",
    phone: "5555550199",
    country_slug: "united-states",
    street_address: "88 Workshop Ave",
    address_line2: "",
    city: "Austin",
    region: "TX",
    postal_code: "78701",
    vendor_slug: "sandbox-maker",
  });

  await upsertDefaultShipFrom({
    user_id: vendor.id,
    vendor_slug: "sandbox-maker",
    label: "Sandbox workshop",
    contact_name: "Sandbox Maker",
    company: "SoundSource Sandbox",
    email: vendorEmail,
    phone: "5555550199",
    street_address: "88 Workshop Ave",
    address_line2: "",
    city: "Austin",
    region: "TX",
    postal_code: "78701",
    country_slug: "united-states",
    is_default: true,
    address_validation_status: "unverified",
    address_validation_message: "Sandbox seed address.",
  });

  const listing = await upsertListing({
    user_id: vendor.id,
    vendor_display_name: "Sandbox Maker",
    vendor_slug: "sandbox-maker",
    country_slug: "united-states",
    title: "Small-Batch Ash Frame Drum",
    instrument_type: "Frame Drum",
    size: "medium",
    price_usd: 325,
    material: "Ash shell, goatskin head",
    finish: "Hand-rubbed oil",
    description:
      "Sandbox listing for a unique handmade frame drum built in a small workshop.",
    image: "/images/instrument-placeholder.svg",
    in_stock: 3,
    package_weight_lb: 5,
    package_length_in: 20,
    package_width_in: 20,
    package_height_in: 6,
    origin_country_slug: "united-states",
    hs_code: "9206.00",
    customs_description: "Handmade percussion instrument",
    materials_declaration: "Ash wood shell and treated goatskin head",
    contains_endangered_materials: false,
    cites_permit_number: "",
    declared_value_usd: 325,
    fragile: true,
    insurance_requested: true,
    insurance_value_usd: 325,
    oversized: false,
    duty_payment_term: "dap",
    preferred_shipping_provider: "shippo",
  });

  const order = await upsertOrder({
      buyer_id: buyer.id,
      subtotal_usd: 325,
      shipping_usd: 2500,
      import_cost_usd: 0,
      total_usd: 2825,
      status: "paid",
      payment_provider: "stripe",
      payment_status: "paid",
      payment_reference: "sandbox-seed",
      payment_session_id: "cs_test_sandbox_seed",
      payment_intent_id: "pi_sandbox_seed",
      paid_at: new Date().toISOString(),
  });

  await upsertOrderItem({
    order_id: order.id,
    listing_id: listing.id,
    listing_source: "custom",
    title: "Small-Batch Ash Frame Drum",
    vendor_slug: "sandbox-maker",
    country_slug: "united-states",
    instrument_type: "Frame Drum",
    size: "medium",
    quantity: 1,
    unit_price_usd: 325,
  });

  await upsertShipment({
    order_id: order.id,
    vendor_slug: "sandbox-maker",
    listing_id: listing.id,
    buyer_name: "Sandbox Buyer",
    buyer_email: buyerEmail,
    destination_street_address: "1 Market St",
    destination_address_line2: "",
    destination_city: "San Francisco",
    destination_region: "CA",
    destination_postal_code: "94105",
    destination_phone: "5555550101",
    destination_country_slug: "united-states",
    listing_title: "Small-Batch Ash Frame Drum",
    package_weight_lb: 5,
    package_length_in: 20,
    package_width_in: 20,
    package_height_in: 6,
    origin_country_slug: "united-states",
    hs_code: "9206.00",
    customs_description: "Handmade percussion instrument",
    materials_declaration: "Ash wood shell and treated goatskin head",
    declared_value_usd: 325,
    fragile: true,
    insurance_requested: true,
    insurance_value_usd: 325,
    preferred_shipping_provider: "shippo",
    quantity: 1,
    status: "shipped",
    carrier: "sandbox-carrier",
    tracking_number: "SSSANDBOXTRACK1",
    external_shipment_id: "sandbox-shipment-1",
    selected_rate_id: "sandbox-rate-1",
    selected_rate_provider: "shippo",
    selected_rate_carrier: "sandbox-carrier",
    selected_rate_service: "Ground",
    selected_rate_amount: 25,
    selected_rate_currency: "USD",
  });

  console.log("Sandbox seed complete.");
  console.log(`Buyer: ${buyerEmail}`);
  console.log(`Vendor: ${vendorEmail}`);
  console.log("Tracking test number: SSSANDBOXTRACK1");
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
