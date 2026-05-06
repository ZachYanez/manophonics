import { type SupabaseClient } from "@supabase/supabase-js";

import { type VendorShipFromAddressRow } from "@/lib/supabase/mappers";
import { LogisticsContact } from "@/types/logistics";

export function vendorShipFromRowToLogisticsContact(row: VendorShipFromAddressRow): LogisticsContact {
  return {
    name: row.contact_name,
    company: row.company ?? undefined,
    email: row.email ?? "",
    phone: row.phone ?? "",
    streetAddress: row.street_address,
    addressLine2: row.address_line2 ?? undefined,
    city: row.city,
    region: row.region ?? "",
    postalCode: row.postal_code,
    countrySlug: row.country_slug,
  };
}

export async function getDefaultVendorShipFrom(
  supabase: SupabaseClient,
  vendorSlug: string,
): Promise<LogisticsContact | null> {
  const { data, error } = await supabase
    .from("vendor_ship_from_addresses")
    .select("*")
    .eq("vendor_slug", vendorSlug)
    .eq("is_default", true)
    .maybeSingle();

  if (error || !data) {
    return null;
  }

  return vendorShipFromRowToLogisticsContact(data as VendorShipFromAddressRow);
}
