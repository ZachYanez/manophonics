import { NextResponse } from "next/server";

import { requireAuthenticatedUser } from "@/lib/supabase/server";
import { type ProfileRow } from "@/lib/supabase/mappers";

type ShipFromPayload = {
  id?: string;
  label?: string;
  contactName?: string;
  company?: string;
  email?: string;
  phone?: string;
  streetAddress?: string;
  addressLine2?: string;
  city?: string;
  region?: string;
  postalCode?: string;
  countrySlug?: string;
  isDefault?: boolean;
};

export const dynamic = "force-dynamic";

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function validationMessage(payload: ShipFromPayload): string {
  const missing: string[] = [];
  const required: Array<[keyof ShipFromPayload, string]> = [
    ["contactName", "contact name"],
    ["email", "email"],
    ["phone", "phone"],
    ["streetAddress", "street address"],
    ["city", "city"],
    ["region", "state or province"],
    ["postalCode", "postal code"],
    ["countrySlug", "country"],
  ];

  for (const [key, label] of required) {
    if (!text(payload[key])) {
      missing.push(label);
    }
  }

  if (missing.length) {
    return `Missing ${missing.join(", ")}.`;
  }

  if (!/^\S+@\S+\.\S+$/.test(text(payload.email))) {
    return "Enter a valid shipping contact email.";
  }

  return "";
}

export async function GET(request: Request) {
  let auth: Awaited<ReturnType<typeof requireAuthenticatedUser>>;
  try {
    auth = await requireAuthenticatedUser(request);
  } catch (error) {
    return NextResponse.json(
      { ok: false, message: error instanceof Error ? error.message : "Unauthorized.", addresses: [] },
      { status: 401 },
    );
  }

  const { supabase, user } = auth;
  const { data: profileData, error: profileError } = await supabase
    .from("profiles")
    .select("*")
    .eq("user_id", user.id)
    .maybeSingle();

  const profile = profileData as ProfileRow | null;
  if (profileError || !profile || profile.role !== "vendor" || !profile.vendor_slug) {
    return NextResponse.json(
      { ok: false, message: profileError?.message ?? "Vendor profile is required.", addresses: [] },
      { status: 403 },
    );
  }

  const { data, error } = await supabase
    .from("vendor_ship_from_addresses")
    .select("*")
    .eq("vendor_slug", profile.vendor_slug)
    .order("is_default", { ascending: false })
    .order("updated_at", { ascending: false });

  if (error) {
    return NextResponse.json({ ok: false, message: error.message, addresses: [] }, { status: 500 });
  }

  return NextResponse.json({ ok: true, addresses: data ?? [] });
}

export async function POST(request: Request) {
  let auth: Awaited<ReturnType<typeof requireAuthenticatedUser>>;
  let payload: ShipFromPayload;

  try {
    auth = await requireAuthenticatedUser(request);
  } catch (error) {
    return NextResponse.json(
      { ok: false, message: error instanceof Error ? error.message : "Unauthorized." },
      { status: 401 },
    );
  }

  try {
    payload = (await request.json()) as ShipFromPayload;
  } catch {
    return NextResponse.json({ ok: false, message: "Invalid ship-from JSON." }, { status: 400 });
  }

  const message = validationMessage(payload);
  if (message) {
    return NextResponse.json({ ok: false, message }, { status: 400 });
  }

  const { supabase, user } = auth;
  const { data: profileData, error: profileError } = await supabase
    .from("profiles")
    .select("*")
    .eq("user_id", user.id)
    .maybeSingle();

  const profile = profileData as ProfileRow | null;
  if (profileError || !profile || profile.role !== "vendor" || !profile.vendor_slug) {
    return NextResponse.json(
      { ok: false, message: profileError?.message ?? "Vendor profile is required." },
      { status: 403 },
    );
  }

  const isDefault = payload.isDefault !== false;
  if (isDefault) {
    await supabase
      .from("vendor_ship_from_addresses")
      .update({ is_default: false })
      .eq("vendor_slug", profile.vendor_slug);
  }

  const row = {
    user_id: user.id,
    vendor_slug: profile.vendor_slug,
    label: text(payload.label) || "Primary workshop",
    contact_name: text(payload.contactName),
    company: text(payload.company),
    email: text(payload.email),
    phone: text(payload.phone),
    street_address: text(payload.streetAddress),
    address_line2: text(payload.addressLine2),
    city: text(payload.city),
    region: text(payload.region),
    postal_code: text(payload.postalCode),
    country_slug: text(payload.countrySlug),
    is_default: isDefault,
    address_validation_status: "valid",
    address_validation_message:
      "Required carrier fields are present. Run provider sandbox validation before production shipping.",
  };

  const query = payload.id
    ? supabase
        .from("vendor_ship_from_addresses")
        .update(row)
        .eq("id", payload.id)
        .eq("user_id", user.id)
        .select("*")
        .single()
    : supabase.from("vendor_ship_from_addresses").insert(row).select("*").single();

  const { data, error } = await query;
  if (error || !data) {
    return NextResponse.json(
      { ok: false, message: error?.message ?? "Unable to save ship-from address." },
      { status: 500 },
    );
  }

  return NextResponse.json({
    ok: true,
    message: "Ship-from address saved.",
    address: data,
  });
}
