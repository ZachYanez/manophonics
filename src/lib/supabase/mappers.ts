import { marketplaceVendors } from "@/lib/marketplace-data";
import {
  DutyPaymentTerm,
  Listing,
  ShippingLabelProvider,
  ShippingOrder,
  SizeTier,
  Vendor,
  VendorShipFromAddress,
  ListingStatus,
} from "@/types/marketplace";

export type ProfileRow = {
  user_id: string;
  name: string;
  role: "buyer" | "vendor";
  phone: string | null;
  country_slug: string;
  street_address: string;
  address_line2: string | null;
  city: string;
  region: string | null;
  postal_code: string;
  vendor_slug: string | null;
  avatar_url: string | null;
};

export type VendorListingRow = {
  id: string;
  user_id: string;
  vendor_display_name: string;
  vendor_slug: string;
  vendor_avatar_url: string | null;
  country_slug: string;
  title: string;
  instrument_type: string;
  size: "small" | "medium" | "large";
  price_usd: number;
  material: string;
  finish: string;
  description: string;
  image: string;
  in_stock: number;
  listing_status: "draft" | "published" | "archived" | null;
  package_weight_lb: number | null;
  package_length_in: number | null;
  package_width_in: number | null;
  package_height_in: number | null;
  origin_country_slug: string | null;
  hs_code: string | null;
  customs_description: string | null;
  materials_declaration: string | null;
  contains_endangered_materials: boolean | null;
  cites_permit_number: string | null;
  declared_value_usd: number | null;
  fragile: boolean | null;
  insurance_requested: boolean | null;
  insurance_value_usd: number | null;
  oversized: boolean | null;
  duty_payment_term: string | null;
  preferred_shipping_provider: string | null;
};

export type ShipmentRow = {
  id: string;
  order_id: string;
  orders?: { status: "pending" | "paid" | "cancelled" } | null;
  vendor_slug: string;
  listing_id: string;
  listing_title?: string | null;
  buyer_name: string;
  buyer_email: string | null;
  destination_street_address: string | null;
  destination_address_line2: string | null;
  destination_city: string | null;
  destination_region: string | null;
  destination_postal_code: string | null;
  destination_phone: string | null;
  destination_country_slug: string;
  package_weight_lb: number | null;
  package_length_in: number | null;
  package_width_in: number | null;
  package_height_in: number | null;
  origin_country_slug: string | null;
  hs_code: string | null;
  customs_description: string | null;
  materials_declaration: string | null;
  contains_endangered_materials: boolean | null;
  cites_permit_number: string | null;
  declared_value_usd: number | null;
  fragile: boolean | null;
  insurance_requested: boolean | null;
  insurance_value_usd: number | null;
  oversized: boolean | null;
  duty_payment_term: string | null;
  preferred_shipping_provider: string | null;
  quantity: number;
  status: "pending" | "shipped";
  carrier: string | null;
  tracking_number: string | null;
  selected_rate_id: string | null;
  selected_rate_provider: string | null;
  selected_rate_carrier: string | null;
  selected_rate_service: string | null;
  selected_rate_amount: number | null;
  selected_rate_currency: string | null;
  estimated_duties_usd: number | null;
  estimated_taxes_usd: number | null;
  estimated_fees_usd: number | null;
  estimated_import_total_usd: number | null;
  estimated_import_currency: string | null;
  shipping_provider: string | null;
  shipping_service: string | null;
  label_url: string | null;
  tracking_url: string | null;
  commercial_invoice_url: string | null;
  external_shipment_id: string | null;
  external_status: string | null;
  updated_at: string;
};

export type VendorShipFromAddressRow = {
  id: string;
  user_id: string;
  vendor_slug: string;
  label: string;
  contact_name: string;
  company: string | null;
  email: string | null;
  phone: string | null;
  street_address: string;
  address_line2: string | null;
  city: string;
  region: string | null;
  postal_code: string;
  country_slug: string;
  is_default: boolean;
  address_validation_status: "unverified" | "valid" | "invalid";
  address_validation_message: string | null;
};

export function normalizeSize(size: string): SizeTier {
  if (size === "small" || size === "medium" || size === "large") {
    return size;
  }

  return "medium";
}

export function communityVendorId(vendorSlug: string): string {
  return `community-${vendorSlug}`;
}

function normalizeDutyPaymentTerm(value: string | null | undefined): DutyPaymentTerm {
  return value === "ddp" ? "ddp" : "dap";
}

function normalizeShippingProvider(value: string | null | undefined): ShippingLabelProvider {
  if (value === "shippo" || value === "manual") {
    return value;
  }

  return "shippo";
}

export function vendorListingRowToListing(row: VendorListingRow): Listing {
  return {
    id: row.id,
    vendorId: communityVendorId(row.vendor_slug),
    countrySlug: row.country_slug,
    title: row.title,
    instrumentType: row.instrument_type,
    size: normalizeSize(row.size),
    priceUsd: Number(row.price_usd),
    material: row.material,
    finish: row.finish,
    image: row.image,
    inStock: row.in_stock,
    description: row.description,
    status: normalizeListingStatus(row.listing_status),
    shippingProfile: {
      weightLb: Number(row.package_weight_lb ?? 0),
      lengthIn: Number(row.package_length_in ?? 0),
      widthIn: Number(row.package_width_in ?? 0),
      heightIn: Number(row.package_height_in ?? 0),
      originCountrySlug: row.origin_country_slug ?? row.country_slug,
      hsCode: row.hs_code ?? "",
      customsDescription: row.customs_description ?? row.description,
      materialsDeclaration: row.materials_declaration ?? row.material,
      containsEndangeredMaterials: Boolean(row.contains_endangered_materials),
      citesPermitNumber: row.cites_permit_number ?? "",
      declaredValueUsd: Number(row.declared_value_usd ?? row.price_usd),
      fragile: row.fragile ?? true,
      insuranceRequested: row.insurance_requested ?? true,
      insuranceValueUsd:
        row.insurance_value_usd !== null && row.insurance_value_usd !== undefined
          ? Number(row.insurance_value_usd)
          : undefined,
      oversized: Boolean(row.oversized),
      dutyPaymentTerm: normalizeDutyPaymentTerm(row.duty_payment_term),
      preferredShippingProvider: normalizeShippingProvider(row.preferred_shipping_provider),
    },
  };
}

export function normalizeListingStatus(value: string | null | undefined): ListingStatus {
  if (value === "published" || value === "archived") {
    return value;
  }

  return "draft";
}

export function buildCommunityVendors(rows: VendorListingRow[]): Vendor[] {
  const bySlug = new Map<string, Vendor>();

  for (const row of rows) {
    if (bySlug.has(row.vendor_slug)) {
      continue;
    }

    bySlug.set(row.vendor_slug, {
      id: communityVendorId(row.vendor_slug),
      slug: row.vendor_slug,
      displayName: row.vendor_display_name,
      profileImageUrl: row.vendor_avatar_url ?? undefined,
      countrySlug: row.country_slug,
      city: "Independent",
      bio: "Independent percussion maker on SoundSource.",
      yearsActive: 1,
      rating: 5,
      totalSales: 0,
      responseTime: "within 24 hours",
      specialties: [row.instrument_type],
    });
  }

  return [...bySlug.values()];
}

function vendorIdFromSlug(vendorSlug: string): string {
  const staticVendor = marketplaceVendors.find((vendor) => vendor.slug === vendorSlug);
  if (staticVendor) {
    return staticVendor.id;
  }

  return communityVendorId(vendorSlug);
}

export function shipmentRowToShippingOrder(row: ShipmentRow): ShippingOrder {
  return {
    id: row.id,
    orderId: row.order_id,
    orderStatus: row.orders?.status,
    vendorId: vendorIdFromSlug(row.vendor_slug),
    listingId: row.listing_id,
    buyerName: row.buyer_name,
    destinationCountrySlug: row.destination_country_slug,
    shipTo: {
      name: row.buyer_name,
      email: row.buyer_email ?? "",
      phone: row.destination_phone ?? "",
      streetAddress: row.destination_street_address ?? "",
      addressLine2: row.destination_address_line2 ?? undefined,
      city: row.destination_city ?? "",
      region: row.destination_region ?? "",
      postalCode: row.destination_postal_code ?? "",
      countrySlug: row.destination_country_slug,
    },
    shippingProfile: {
      weightLb: Number(row.package_weight_lb ?? 0),
      lengthIn: Number(row.package_length_in ?? 0),
      widthIn: Number(row.package_width_in ?? 0),
      heightIn: Number(row.package_height_in ?? 0),
      originCountrySlug: row.origin_country_slug ?? "",
      hsCode: row.hs_code ?? "",
      customsDescription: row.customs_description ?? "",
      materialsDeclaration: row.materials_declaration ?? "",
      containsEndangeredMaterials: Boolean(row.contains_endangered_materials),
      citesPermitNumber: row.cites_permit_number ?? "",
      declaredValueUsd: Number(row.declared_value_usd ?? 0),
      fragile: row.fragile ?? true,
      insuranceRequested: row.insurance_requested ?? true,
      insuranceValueUsd:
        row.insurance_value_usd !== null && row.insurance_value_usd !== undefined
          ? Number(row.insurance_value_usd)
          : undefined,
      oversized: Boolean(row.oversized),
      dutyPaymentTerm: normalizeDutyPaymentTerm(row.duty_payment_term),
      preferredShippingProvider: normalizeShippingProvider(row.preferred_shipping_provider),
    },
    quantity: row.quantity,
    status: row.status,
    carrier: row.carrier ?? undefined,
    trackingNumber: row.tracking_number ?? undefined,
    selectedRateId: row.selected_rate_id ?? undefined,
    selectedRateProvider: row.selected_rate_provider ?? undefined,
    selectedRateCarrier: row.selected_rate_carrier ?? undefined,
    selectedRateService: row.selected_rate_service ?? undefined,
    selectedRateAmount:
      row.selected_rate_amount !== null ? Number(row.selected_rate_amount) : undefined,
    selectedRateCurrency: row.selected_rate_currency ?? undefined,
    estimatedDutiesUsd:
      row.estimated_duties_usd !== null ? Number(row.estimated_duties_usd) : undefined,
    estimatedTaxesUsd:
      row.estimated_taxes_usd !== null ? Number(row.estimated_taxes_usd) : undefined,
    estimatedFeesUsd:
      row.estimated_fees_usd !== null ? Number(row.estimated_fees_usd) : undefined,
    estimatedImportTotalUsd:
      row.estimated_import_total_usd !== null ? Number(row.estimated_import_total_usd) : undefined,
    estimatedImportCurrency: row.estimated_import_currency ?? undefined,
    shippingProvider: row.shipping_provider ?? undefined,
    shippingService: row.shipping_service ?? undefined,
    labelUrl: row.label_url ?? undefined,
    trackingUrl: row.tracking_url ?? undefined,
    commercialInvoiceUrl: row.commercial_invoice_url ?? undefined,
    externalShipmentId: row.external_shipment_id ?? undefined,
    externalStatus: row.external_status ?? undefined,
    updatedAt: row.updated_at.slice(0, 10),
  };
}

export function vendorShipFromRowToAddress(row: VendorShipFromAddressRow): VendorShipFromAddress {
  return {
    id: row.id,
    label: row.label,
    contactName: row.contact_name,
    company: row.company ?? undefined,
    email: row.email ?? "",
    phone: row.phone ?? "",
    streetAddress: row.street_address,
    addressLine2: row.address_line2 ?? undefined,
    city: row.city,
    region: row.region ?? "",
    postalCode: row.postal_code,
    countrySlug: row.country_slug,
    isDefault: row.is_default,
    validationStatus: row.address_validation_status,
    validationMessage: row.address_validation_message ?? "",
  };
}
