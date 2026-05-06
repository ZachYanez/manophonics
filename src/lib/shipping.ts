import { Listing, ListingShippingProfile, ShippingLabelProvider, SizeTier } from "@/types/marketplace";

export const DEFAULT_PERCUSSION_HS_CODE = "9206.00";

const packageDefaultsBySize: Record<
  SizeTier,
  Pick<ListingShippingProfile, "weightLb" | "lengthIn" | "widthIn" | "heightIn">
> = {
  small: {
    weightLb: 3,
    lengthIn: 12,
    widthIn: 8,
    heightIn: 6,
  },
  medium: {
    weightLb: 9,
    lengthIn: 22,
    widthIn: 16,
    heightIn: 12,
  },
  large: {
    weightLb: 32,
    lengthIn: 36,
    widthIn: 24,
    heightIn: 20,
  },
};

export function getPreferredShippingProvider(countrySlug: string): ShippingLabelProvider {
  return countrySlug === "mexico" ? "envia" : "shippo";
}

export function getListingShippingProfile(listing: Listing): ListingShippingProfile {
  if (listing.shippingProfile) {
    return listing.shippingProfile;
  }

  return {
    ...packageDefaultsBySize[listing.size],
    originCountrySlug: listing.countrySlug,
    hsCode: DEFAULT_PERCUSSION_HS_CODE,
    customsDescription: `${listing.material} ${listing.instrumentType}`.trim(),
    materialsDeclaration: listing.material,
    containsEndangeredMaterials: false,
    citesPermitNumber: "",
    declaredValueUsd: Math.round(listing.priceUsd),
    fragile: true,
    insuranceRequested: listing.priceUsd >= 250,
    insuranceValueUsd: listing.priceUsd >= 250 ? Math.round(listing.priceUsd) : undefined,
    oversized: listing.size === "large",
    dutyPaymentTerm: "dap",
    preferredShippingProvider: getPreferredShippingProvider(listing.countrySlug),
  };
}

const sizeBaseRate: Record<SizeTier, number> = {
  small: 9,
  medium: 16,
  large: 28,
};

export function calculateLineShipping(
  listing: Listing,
  quantity: number,
  destinationCountrySlug?: string,
): number {
  const base = sizeBaseRate[listing.size] * quantity;
  const packaging = 4 * quantity;
  const distanceMultiplier =
    destinationCountrySlug && destinationCountrySlug !== listing.countrySlug ? 1.45 : 1;

  return Number(((base + packaging) * distanceMultiplier).toFixed(2));
}

export function calculateCartShipping(
  lines: Array<{ listing: Listing; quantity: number }>,
  destinationCountrySlug?: string,
): number {
  const total = lines.reduce(
    (sum, line) => sum + calculateLineShipping(line.listing, line.quantity, destinationCountrySlug),
    0,
  );

  return Number(total.toFixed(2));
}
