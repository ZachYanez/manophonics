import { NextResponse } from "next/server";

import { getLogisticsRates } from "@/lib/logistics/server";
import { type VendorListingRow } from "@/lib/supabase/mappers";
import { getSupabaseAdminClient, requireAuthenticatedUser } from "@/lib/supabase/server";
import { getDefaultVendorShipFrom } from "@/lib/vendor-ship-from";
import { LogisticsRateRequest } from "@/types/logistics";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  let payload: LogisticsRateRequest;
  let auth: Awaited<ReturnType<typeof requireAuthenticatedUser>>;

  try {
    auth = await requireAuthenticatedUser(request);
  } catch (error) {
    return NextResponse.json(
      {
        rates: [],
        warnings: [error instanceof Error ? error.message : "Unauthorized."],
      },
      { status: 401 },
    );
  }

  try {
    payload = (await request.json()) as LogisticsRateRequest;
  } catch {
    return NextResponse.json(
      { rates: [], warnings: ["Invalid logistics rate request JSON."] },
      { status: 400 },
    );
  }

  const provider = payload.provider;
  if (provider !== "shippo" && provider !== "envia" && provider !== "auto") {
    return NextResponse.json(
      { rates: [], warnings: ["Choose Shippo, Envia, or automatic rate lookup."] },
      { status: 400 },
    );
  }

  const dataSupabase = getSupabaseAdminClient() ?? auth.supabase;
  const { data: listingData } = await dataSupabase
    .from("vendor_listings")
    .select("vendor_slug")
    .eq("id", payload.item.id)
    .maybeSingle();
  const listing = listingData as Pick<VendorListingRow, "vendor_slug"> | null;
  const origin = listing?.vendor_slug
    ? await getDefaultVendorShipFrom(dataSupabase, listing.vendor_slug)
    : null;

  const response = await getLogisticsRates(origin ? { ...payload, origin } : payload);
  return NextResponse.json(response);
}
