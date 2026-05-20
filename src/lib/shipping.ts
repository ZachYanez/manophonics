import { Listing, ListingShippingProfile, ShippingLabelProvider, SizeTier } from "@/types/marketplace";

export const DEFAULT_PERCUSSION_HS_CODE = "9206.00";
export const CARRIER_PACKAGE_LIMITS = {
  minWeightLb: 0.25,
  maxWeightLb: 150,
  minDimensionIn: 1,
  maxDimensionIn: 108,
  maxLengthPlusGirthIn: 165,
};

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

export function getPreferredShippingProvider(): ShippingLabelProvider {
  return "shippo";
}

function lengthPlusGirth(lengthIn: number, widthIn: number, heightIn: number): number {
  const dimensions = [lengthIn, widthIn, heightIn].sort((left, right) => right - left);
  return dimensions[0] + 2 * (dimensions[1] + dimensions[2]);
}

function isPositiveFinite(value: number): boolean {
  return Number.isFinite(value) && value > 0;
}

export function validateCarrierShippingProfile(profile: ListingShippingProfile): string[] {
  if (profile.preferredShippingProvider === "manual") {
    return [];
  }

  const errors: string[] = [];
  const providerName = "Shippo";
  const dimensions = [
    ["length", profile.lengthIn],
    ["width", profile.widthIn],
    ["height", profile.heightIn],
  ] as const;

  if (!isPositiveFinite(profile.weightLb)) {
    errors.push(`${providerName} requires a packed package weight.`);
  } else if (profile.weightLb < CARRIER_PACKAGE_LIMITS.minWeightLb) {
    errors.push(`Packed weight must be at least ${CARRIER_PACKAGE_LIMITS.minWeightLb} lb.`);
  } else if (profile.weightLb > CARRIER_PACKAGE_LIMITS.maxWeightLb) {
    errors.push(`Packed weight must be ${CARRIER_PACKAGE_LIMITS.maxWeightLb} lb or less.`);
  }

  for (const [label, value] of dimensions) {
    if (!isPositiveFinite(value)) {
      errors.push(`${providerName} requires a packed package ${label}.`);
    } else if (value < CARRIER_PACKAGE_LIMITS.minDimensionIn) {
      errors.push(`Packed package ${label} must be at least ${CARRIER_PACKAGE_LIMITS.minDimensionIn} in.`);
    } else if (value > CARRIER_PACKAGE_LIMITS.maxDimensionIn) {
      errors.push(`Packed package ${label} must be ${CARRIER_PACKAGE_LIMITS.maxDimensionIn} in or less.`);
    }
  }

  if (
    isPositiveFinite(profile.lengthIn) &&
    isPositiveFinite(profile.widthIn) &&
    isPositiveFinite(profile.heightIn) &&
    lengthPlusGirth(profile.lengthIn, profile.widthIn, profile.heightIn) >
      CARRIER_PACKAGE_LIMITS.maxLengthPlusGirthIn
  ) {
    errors.push(
      `Packed package length plus girth must be ${CARRIER_PACKAGE_LIMITS.maxLengthPlusGirthIn} in or less for carrier labels.`,
    );
  }

  if (profile.insuranceRequested && !isPositiveFinite(profile.insuranceValueUsd ?? 0)) {
    errors.push("Insurance value is required when insurance is requested.");
  }

  if (!isPositiveFinite(profile.declaredValueUsd)) {
    errors.push("Declared value is required for carrier labels.");
  }

  if (!profile.hsCode.trim()) {
    errors.push("HS code is required for carrier labels.");
  }

  if (!profile.customsDescription.trim()) {
    errors.push("Customs description is required for carrier labels.");
  }

  return errors;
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
    preferredShippingProvider: getPreferredShippingProvider(),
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
