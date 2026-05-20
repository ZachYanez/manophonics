export type SizeTier = "small" | "medium" | "large";

export type UserRole = "buyer" | "vendor";

export type ShippingLabelProvider = "shippo" | "manual";

export type DutyPaymentTerm = "dap" | "ddp";

export type ListingStatus = "draft" | "published" | "archived";

export interface ListingShippingProfile {
  weightLb: number;
  lengthIn: number;
  widthIn: number;
  heightIn: number;
  originCountrySlug: string;
  hsCode: string;
  customsDescription: string;
  materialsDeclaration: string;
  containsEndangeredMaterials: boolean;
  citesPermitNumber?: string;
  declaredValueUsd: number;
  fragile: boolean;
  insuranceRequested: boolean;
  insuranceValueUsd?: number;
  oversized: boolean;
  dutyPaymentTerm: DutyPaymentTerm;
  preferredShippingProvider: ShippingLabelProvider;
}

export interface ShipmentDestination {
  name: string;
  email: string;
  phone: string;
  streetAddress: string;
  addressLine2?: string;
  city: string;
  region: string;
  postalCode: string;
  countrySlug: string;
}

export interface MarketplaceCountry {
  slug: string;
  name: string;
  mapName: string;
  flagEmoji: string;
  intro: string;
}

export interface Vendor {
  id: string;
  slug: string;
  displayName: string;
  profileImageUrl?: string;
  countrySlug: string;
  city: string;
  regionCode?: string;
  regionName?: string;
  bio: string;
  yearsActive: number;
  rating: number;
  totalSales: number;
  responseTime: string;
  specialties: string[];
}

export interface Listing {
  id: string;
  vendorId: string;
  countrySlug: string;
  title: string;
  instrumentType: string;
  size: SizeTier;
  priceUsd: number;
  material: string;
  finish: string;
  image: string;
  inStock: number;
  description: string;
  status?: ListingStatus;
  shippingProfile?: ListingShippingProfile;
}

export interface SaleRecord {
  id: string;
  vendorId: string;
  instrument: string;
  soldToCountry: string;
  soldAt: string;
  priceUsd: number;
}

export interface ShippingOrder {
  id: string;
  orderId?: string;
  orderStatus?: BuyerOrder["status"];
  vendorId: string;
  listingId: string;
  buyerName: string;
  destinationCountrySlug: string;
  shipTo?: ShipmentDestination;
  shippingProfile?: ListingShippingProfile;
  quantity: number;
  status: "pending" | "shipped";
  carrier?: string;
  trackingNumber?: string;
  selectedRateId?: string;
  selectedRateProvider?: string;
  selectedRateCarrier?: string;
  selectedRateService?: string;
  selectedRateAmount?: number;
  selectedRateCurrency?: string;
  estimatedDutiesUsd?: number;
  estimatedTaxesUsd?: number;
  estimatedFeesUsd?: number;
  estimatedImportTotalUsd?: number;
  estimatedImportCurrency?: string;
  shippingProvider?: string;
  shippingService?: string;
  labelUrl?: string;
  trackingUrl?: string;
  commercialInvoiceUrl?: string;
  externalShipmentId?: string;
  externalStatus?: string;
  updatedAt: string;
}

export interface BuyerOrder {
  id: string;
  totalUsd: number;
  importCostUsd: number;
  status: "pending" | "paid" | "cancelled";
  createdAt: string;
  shipments: ShippingOrder[];
}

export interface CartLine {
  listingId: string;
  quantity: number;
}

export interface AccountProfile {
  name: string;
  email: string;
  phone: string;
  avatarUrl?: string;
  role: UserRole;
  countrySlug: string;
  streetAddress: string;
  addressLine2?: string;
  city: string;
  region: string;
  postalCode: string;
  vendorSlug?: string;
}

export interface VendorShipFromAddress {
  id?: string;
  label: string;
  contactName: string;
  company?: string;
  email: string;
  phone: string;
  streetAddress: string;
  addressLine2?: string;
  city: string;
  region: string;
  postalCode: string;
  countrySlug: string;
  isDefault: boolean;
  validationStatus: "unverified" | "valid" | "invalid";
  validationMessage: string;
}

export interface VendorListingInput {
  title: string;
  instrumentType: string;
  size: SizeTier;
  priceUsd: number;
  material: string;
  finish: string;
  description: string;
  inStock: number;
  image?: string;
  status?: ListingStatus;
  shippingProfile: ListingShippingProfile;
}
