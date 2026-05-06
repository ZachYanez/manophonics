import { DutyPaymentTerm, ShippingLabelProvider } from "@/types/marketplace";

export type LogisticsProvider = Extract<ShippingLabelProvider, "shippo" | "envia">;

export type LogisticsProviderPreference = LogisticsProvider | "auto";

export interface LogisticsContact {
  name: string;
  company?: string;
  email: string;
  phone: string;
  streetAddress: string;
  addressLine2?: string;
  city: string;
  region: string;
  postalCode: string;
  countrySlug: string;
}

export interface LogisticsParcel {
  weightLb: number;
  lengthIn: number;
  widthIn: number;
  heightIn: number;
  content: string;
  declaredValueUsd: number;
  fragile: boolean;
  insuranceRequested: boolean;
  insuranceValueUsd?: number;
  oversized: boolean;
}

export interface LogisticsItem {
  id: string;
  title: string;
  sku: string;
  quantity: number;
  priceUsd: number;
  hsCode: string;
  customsDescription: string;
  materialsDeclaration?: string;
  containsEndangeredMaterials?: boolean;
  citesPermitNumber?: string;
  originCountrySlug: string;
}

export interface LogisticsRateRequest {
  provider: LogisticsProviderPreference;
  origin: LogisticsContact;
  destination: LogisticsContact;
  parcel: LogisticsParcel;
  item: LogisticsItem;
  dutyPaymentTerm: DutyPaymentTerm;
  orderReference?: string;
}

export interface LogisticsRate {
  id: string;
  provider: LogisticsProvider;
  carrier: string;
  service: string;
  serviceName: string;
  amount: number;
  currency: string;
  eta?: string;
  durationTerms?: string;
  raw?: unknown;
}

export interface LogisticsLandedCost {
  provider: "zonos";
  id?: string;
  duties: number;
  taxes: number;
  fees: number;
  totalImportCost: number;
  currency: string;
  raw?: unknown;
}

export interface LogisticsRatesResponse {
  rates: LogisticsRate[];
  landedCost?: LogisticsLandedCost;
  warnings: string[];
}

export interface LogisticsRateSelection {
  listingId: string;
  quantity: number;
  rate: LogisticsRate;
  landedCost?: LogisticsLandedCost;
}

export interface LogisticsLabelRequest extends LogisticsRateRequest {
  selectedRate: LogisticsRate;
}

export interface LogisticsLabelResponse {
  provider: LogisticsProvider;
  carrier: string;
  service: string;
  trackingNumber: string;
  trackingUrl?: string;
  labelUrl?: string;
  commercialInvoiceUrl?: string;
  externalShipmentId?: string;
  raw?: unknown;
}
