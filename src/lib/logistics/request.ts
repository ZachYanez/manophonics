import { getListingShippingProfile } from "@/lib/shipping";
import {
  LogisticsProviderPreference,
  LogisticsRateRequest,
} from "@/types/logistics";
import {
  AccountProfile,
  Listing,
  ShippingOrder,
  ShippingLabelProvider,
} from "@/types/marketplace";

function providerPreference(
  provider: ShippingLabelProvider,
): LogisticsProviderPreference {
  return provider === "manual" ? "auto" : provider;
}

export function isAccountReadyForLiveShipping(
  account: AccountProfile | null,
): boolean {
  return Boolean(
    account?.name &&
      account.email &&
      account.phone &&
      account.streetAddress &&
      account.city &&
      account.region &&
      account.postalCode &&
      account.countrySlug,
  );
}

export function buildListingLogisticsRequest(args: {
  account: AccountProfile;
  listing: Listing;
  quantity: number;
  orderReference?: string;
}): LogisticsRateRequest {
  const { account, listing, quantity, orderReference } = args;
  const shippingProfile = getListingShippingProfile(listing);

  return {
    provider: providerPreference(shippingProfile.preferredShippingProvider),
    origin: {
      name: "",
      company: "",
      email: "",
      phone: "",
      streetAddress: "",
      addressLine2: "",
      city: "",
      region: "",
      postalCode: "",
      countrySlug: shippingProfile.originCountrySlug,
    },
    destination: {
      name: account.name,
      email: account.email,
      phone: account.phone,
      streetAddress: account.streetAddress,
      addressLine2: account.addressLine2,
      city: account.city,
      region: account.region,
      postalCode: account.postalCode,
      countrySlug: account.countrySlug,
    },
    parcel: {
      weightLb: shippingProfile.weightLb * quantity,
      lengthIn: shippingProfile.lengthIn,
      widthIn: shippingProfile.widthIn,
      heightIn: shippingProfile.heightIn,
      content: shippingProfile.customsDescription || listing.title,
      declaredValueUsd: shippingProfile.declaredValueUsd * quantity,
      fragile: shippingProfile.fragile,
      insuranceRequested: shippingProfile.insuranceRequested,
      insuranceValueUsd: shippingProfile.insuranceValueUsd
        ? shippingProfile.insuranceValueUsd * quantity
        : undefined,
      oversized: shippingProfile.oversized,
    },
    item: {
      id: listing.id,
      title: listing.title,
      sku: listing.id,
      quantity,
      priceUsd: listing.priceUsd,
      hsCode: shippingProfile.hsCode,
      customsDescription:
        shippingProfile.customsDescription || listing.instrumentType,
      materialsDeclaration: shippingProfile.materialsDeclaration,
      containsEndangeredMaterials: shippingProfile.containsEndangeredMaterials,
      citesPermitNumber: shippingProfile.citesPermitNumber,
      originCountrySlug: shippingProfile.originCountrySlug,
    },
    dutyPaymentTerm: shippingProfile.dutyPaymentTerm,
    orderReference,
  };
}

export function buildOrderLogisticsRequest(args: {
  account: AccountProfile;
  order: ShippingOrder;
  listing?: Listing;
}): LogisticsRateRequest | null {
  const { account, order, listing } = args;
  const shippingProfile =
    order.shippingProfile ?? (listing ? getListingShippingProfile(listing) : undefined);

  if (!shippingProfile || !order.shipTo) {
    return null;
  }

  return {
    provider: providerPreference(shippingProfile.preferredShippingProvider),
    origin: {
      name: account.name,
      company: account.vendorSlug ?? account.name,
      email: account.email,
      phone: account.phone,
      streetAddress: account.streetAddress,
      addressLine2: account.addressLine2,
      city: account.city,
      region: account.region,
      postalCode: account.postalCode,
      countrySlug: account.countrySlug || shippingProfile.originCountrySlug,
    },
    destination: {
      name: order.shipTo.name,
      email: order.shipTo.email,
      phone: order.shipTo.phone,
      streetAddress: order.shipTo.streetAddress,
      addressLine2: order.shipTo.addressLine2,
      city: order.shipTo.city,
      region: order.shipTo.region,
      postalCode: order.shipTo.postalCode,
      countrySlug: order.shipTo.countrySlug,
    },
    parcel: {
      weightLb: shippingProfile.weightLb * order.quantity,
      lengthIn: shippingProfile.lengthIn,
      widthIn: shippingProfile.widthIn,
      heightIn: shippingProfile.heightIn,
      content: shippingProfile.customsDescription || listing?.title || "Handmade musical instrument",
      declaredValueUsd: shippingProfile.declaredValueUsd * order.quantity,
      fragile: shippingProfile.fragile,
      insuranceRequested: shippingProfile.insuranceRequested,
      insuranceValueUsd: shippingProfile.insuranceValueUsd
        ? shippingProfile.insuranceValueUsd * order.quantity
        : undefined,
      oversized: shippingProfile.oversized,
    },
    item: {
      id: listing?.id ?? order.listingId,
      title: listing?.title ?? "Handmade musical instrument",
      sku: order.listingId,
      quantity: order.quantity,
      priceUsd: listing?.priceUsd ?? shippingProfile.declaredValueUsd,
      hsCode: shippingProfile.hsCode,
      customsDescription:
        shippingProfile.customsDescription ||
        listing?.instrumentType ||
        "Handmade musical instrument",
      materialsDeclaration: shippingProfile.materialsDeclaration,
      containsEndangeredMaterials: shippingProfile.containsEndangeredMaterials,
      citesPermitNumber: shippingProfile.citesPermitNumber,
      originCountrySlug: shippingProfile.originCountrySlug,
    },
    dutyPaymentTerm: shippingProfile.dutyPaymentTerm,
    orderReference: order.id,
  };
}
