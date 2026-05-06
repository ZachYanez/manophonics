import { getCountryBySlug } from "@/lib/marketplace-data";
import { Listing, Vendor } from "@/types/marketplace";

export const launchCountrySlugs = ["united-states", "canada", "mexico"] as const;

export const launchCountryAdminToSlug: Record<string, (typeof launchCountrySlugs)[number]> = {
  "United States of America": "united-states",
  Canada: "canada",
  Mexico: "mexico",
};

export const launchCountries = launchCountrySlugs
  .map((slug) => getCountryBySlug(slug))
  .filter((country): country is NonNullable<typeof country> => Boolean(country));

export const buyerExperienceSignals = [
  {
    eyebrow: "For Buyers",
    title: "Compare makers like a storefront, not a spreadsheet.",
    copy:
      "Launch markets are organized around responsive vendors, real inventory, and country pages that feel closer to Etsy or Shopify collections than a directory dump.",
  },
  {
    eyebrow: "Fast Decisions",
    title: "Price, stock, and shipping intent stay visible.",
    copy:
      "Every listing surfaces stock, vendor identity, price, and shipping-readiness so buyers can move from discovery to checkout without context switching.",
  },
  {
    eyebrow: "Regional Discovery",
    title: "Find instruments by maker pockets and local scenes.",
    copy:
      "The opening map highlights active states, provinces, and territories first, then routes into the broader country storefront when you want to compare options.",
  },
] as const;

export const sellerExperienceSignals = [
  {
    eyebrow: "For Vendors",
    title: "Own the storefront and the fulfillment workflow.",
    copy:
      "Maker profiles, country storefront placement, and a dedicated shipping portal keep the seller experience oriented around orders instead of just listing creation.",
  },
  {
    eyebrow: "Trust Layer",
    title: "Response time and sales history act like social proof.",
    copy:
      "High-signal marketplace cues like review rating, sales volume, and response windows make reputable shops easier to trust at a glance.",
  },
  {
    eyebrow: "Launch Focus",
    title: "North America gets the first merchandising pass.",
    copy:
      "The homepage now prioritizes launch-country merchandising, featured regions, and curated instrument collections so the marketplace feels alive from day one.",
  },
] as const;

export const editorialCollections: ReadonlyArray<{
  eyebrow: string;
  title: string;
  description: string;
  instrumentTypes: readonly string[];
}> = [
  {
    eyebrow: "Collection 01",
    title: "Stage-Ready Shells",
    description: "Concert snares, bass drums, and projection-heavy builds for touring kits.",
    instrumentTypes: ["Snare Drum", "Bass Drum", "Conga", "Taiko"],
  },
  {
    eyebrow: "Collection 02",
    title: "Compact Travel Pieces",
    description: "Portable cajons, guiros, and frame instruments built for tight footprints.",
    instrumentTypes: ["Cajon", "Guiro", "Frame Drum", "Tambourine", "Shaker"],
  },
  {
    eyebrow: "Collection 03",
    title: "Studio Texture",
    description: "Articulate, mic-friendly percussion for layered recording sessions.",
    instrumentTypes: ["Udu", "Claves", "Cowbell", "Triangle", "Bodhran", "Handpan"],
  },
];

const launchCountrySet = new Set<string>(launchCountrySlugs);

export function isLaunchCountry(slug: string): boolean {
  return launchCountrySet.has(slug);
}

export function getLaunchListings(listings: Listing[]): Listing[] {
  return listings.filter((listing) => isLaunchCountry(listing.countrySlug));
}

export function getLaunchVendors(vendors: Vendor[]): Vendor[] {
  return vendors.filter((vendor) => isLaunchCountry(vendor.countrySlug));
}

export function getLaunchRegionCount(vendors: Vendor[]): number {
  return new Set(
    vendors
      .map((vendor) => vendor.regionCode)
      .filter((regionCode): regionCode is string => Boolean(regionCode)),
  ).size;
}

export function getAverageVendorRating(vendors: Vendor[]): number {
  if (vendors.length === 0) {
    return 0;
  }

  const total = vendors.reduce((sum, vendor) => sum + vendor.rating, 0);
  return total / vendors.length;
}
