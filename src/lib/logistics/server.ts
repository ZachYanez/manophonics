import {
  LogisticsContact,
  LogisticsLabelRequest,
  LogisticsLabelResponse,
  LogisticsLandedCost,
  LogisticsProvider,
  LogisticsRate,
  LogisticsRateRequest,
  LogisticsRatesResponse,
} from "@/types/logistics";

type JsonObject = Record<string, unknown>;

type ProviderResult<T> = {
  data?: T;
  warnings: string[];
};

const countryCodeBySlug: Record<string, string> = {
  brazil: "BR",
  canada: "CA",
  ghana: "GH",
  india: "IN",
  indonesia: "ID",
  japan: "JP",
  mexico: "MX",
  nigeria: "NG",
  spain: "ES",
  turkey: "TR",
  "united-states": "US",
};

function trimTrailingSlash(value: string): string {
  return value.replace(/\/+$/g, "");
}

function apiUrl(baseUrl: string, path: string): string {
  return `${trimTrailingSlash(baseUrl)}/${path.replace(/^\/+/g, "")}`;
}

function asObject(value: unknown): JsonObject {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as JsonObject)
    : {};
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function stringValue(value: unknown): string | undefined {
  if (typeof value === "string" && value.trim()) {
    return value.trim();
  }

  if (typeof value === "number" && Number.isFinite(value)) {
    return String(value);
  }

  return undefined;
}

function numberValue(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === "string") {
    const parsed = Number(value.replace(/,/g, ""));
    return Number.isFinite(parsed) ? parsed : undefined;
  }

  return undefined;
}

function moneyValue(value: unknown): number {
  return Number((numberValue(value) ?? 0).toFixed(2));
}

function countryCode(countrySlug: string): string {
  return countryCodeBySlug[countrySlug] ?? countrySlug.toUpperCase();
}

function poundsToKilograms(weightLb: number): number {
  return Number((weightLb * 0.45359237).toFixed(3));
}

function inchesToCentimeters(lengthIn: number): number {
  return Number((lengthIn * 2.54).toFixed(2));
}

function requiredContactFields(contact: LogisticsContact, label: string): string[] {
  const missing: string[] = [];
  const required: Array<keyof LogisticsContact> = [
    "name",
    "email",
    "phone",
    "streetAddress",
    "city",
    "region",
    "postalCode",
    "countrySlug",
  ];

  for (const field of required) {
    const value = contact[field];
    if (typeof value !== "string" || !value.trim()) {
      missing.push(`${label}.${field}`);
    }
  }

  return missing;
}

function withOriginFallback(origin: LogisticsContact): LogisticsContact {
  return {
    name:
      origin.name ||
      process.env.SOUNDSOURCE_ORIGIN_NAME ||
      "SoundSource Fulfillment",
    company:
      origin.company ||
      process.env.SOUNDSOURCE_ORIGIN_COMPANY ||
      "SoundSource",
    email: origin.email || process.env.SOUNDSOURCE_ORIGIN_EMAIL || "",
    phone: origin.phone || process.env.SOUNDSOURCE_ORIGIN_PHONE || "",
    streetAddress:
      origin.streetAddress || process.env.SOUNDSOURCE_ORIGIN_STREET_ADDRESS || "",
    addressLine2:
      origin.addressLine2 || process.env.SOUNDSOURCE_ORIGIN_ADDRESS_LINE_2 || undefined,
    city: origin.city || process.env.SOUNDSOURCE_ORIGIN_CITY || "",
    region: origin.region || process.env.SOUNDSOURCE_ORIGIN_REGION || "",
    postalCode: origin.postalCode || process.env.SOUNDSOURCE_ORIGIN_POSTAL_CODE || "",
    countrySlug:
      origin.countrySlug || process.env.SOUNDSOURCE_ORIGIN_COUNTRY_SLUG || "united-states",
  };
}

export function normalizeLogisticsRequest(request: LogisticsRateRequest): {
  request: LogisticsRateRequest;
  warnings: string[];
} {
  const nextRequest = {
    ...request,
    origin: withOriginFallback(request.origin),
  };
  const missing = [
    ...requiredContactFields(nextRequest.origin, "origin"),
    ...requiredContactFields(nextRequest.destination, "destination"),
  ];

  return {
    request: nextRequest,
    warnings: missing.length
      ? [`Missing carrier-required shipping fields: ${missing.join(", ")}.`]
      : [],
  };
}

function isCrossBorder(request: LogisticsRateRequest): boolean {
  return countryCode(request.origin.countrySlug) !== countryCode(request.destination.countrySlug);
}

function shippoAddress(contact: LogisticsContact): JsonObject {
  return {
    name: contact.name,
    company: contact.company,
    street1: contact.streetAddress,
    street2: contact.addressLine2,
    city: contact.city,
    state: contact.region,
    zip: contact.postalCode,
    country: countryCode(contact.countrySlug),
    phone: contact.phone,
    email: contact.email,
  };
}

function complianceDescription(request: LogisticsRateRequest): string {
  const parts = [
    request.item.customsDescription,
    request.item.materialsDeclaration
      ? `Materials: ${request.item.materialsDeclaration}`
      : "",
    request.item.containsEndangeredMaterials ? "Potential CITES material" : "",
    request.item.citesPermitNumber ? `CITES: ${request.item.citesPermitNumber}` : "",
  ].filter(Boolean);

  return parts.join(" | ").slice(0, 240);
}

function shippoShipmentPayload(request: LogisticsRateRequest): JsonObject {
  const payload: JsonObject = {
    address_from: shippoAddress(request.origin),
    address_to: shippoAddress(request.destination),
    parcels: [
      {
        length: String(request.parcel.lengthIn),
        width: String(request.parcel.widthIn),
        height: String(request.parcel.heightIn),
        distance_unit: "in",
        weight: String(Number((request.parcel.weightLb * 16).toFixed(2))),
        mass_unit: "oz",
      },
    ],
    async: false,
    metadata: request.orderReference?.slice(0, 100),
  };

  if (isCrossBorder(request)) {
    payload.customs_declaration = {
      contents_type: "MERCHANDISE",
      non_delivery_option: "RETURN",
      certify: true,
      certify_signer: request.origin.name,
      incoterm: request.dutyPaymentTerm.toUpperCase(),
      items: [
        {
          description: complianceDescription(request),
          quantity: request.item.quantity,
          net_weight: String(request.parcel.weightLb),
          mass_unit: "lb",
          value_amount: String(request.item.priceUsd),
          value_currency: "USD",
          origin_country: countryCode(request.item.originCountrySlug),
          tariff_number: request.item.hsCode,
        },
      ],
    };
  }

  return payload;
}

function enviaAddress(contact: LogisticsContact): JsonObject {
  return {
    name: contact.name,
    company: contact.company,
    email: contact.email,
    phone: contact.phone,
    street: contact.streetAddress,
    number: "",
    district: contact.addressLine2 ?? "",
    city: contact.city,
    state: contact.region,
    country: countryCode(contact.countrySlug),
    postalCode: contact.postalCode,
    reference: contact.addressLine2 ?? "",
  };
}

function enviaPackage(request: LogisticsRateRequest): JsonObject {
  const packageData: JsonObject = {
    type: "box",
    content: request.parcel.content || request.item.customsDescription || request.item.title,
    amount: request.item.quantity,
    declaredValue: request.parcel.declaredValueUsd,
    lengthUnit: "CM",
    weightUnit: "KG",
    weight: poundsToKilograms(request.parcel.weightLb),
    dimensions: {
      length: inchesToCentimeters(request.parcel.lengthIn),
      width: inchesToCentimeters(request.parcel.widthIn),
      height: inchesToCentimeters(request.parcel.heightIn),
    },
  };

  if (request.parcel.insuranceRequested) {
    packageData.insurance = request.parcel.insuranceValueUsd ?? request.parcel.declaredValueUsd;
  }

  if (isCrossBorder(request)) {
    packageData.items = [
      {
        description: complianceDescription(request),
        quantity: request.item.quantity,
        value: request.item.priceUsd,
        hsCode: request.item.hsCode,
        countryOfOrigin: countryCode(request.item.originCountrySlug),
      },
    ];
  }

  return packageData;
}

function enviaShipmentPayload(request: LogisticsRateRequest, carrier: string, service?: string): JsonObject {
  const payload: JsonObject = {
    origin: enviaAddress(request.origin),
    destination: enviaAddress(request.destination),
    packages: [enviaPackage(request)],
    shipment: {
      type: 1,
      carrier,
      service,
    },
    settings: {
      currency: "USD",
      comments: request.orderReference ?? "",
    },
  };

  if (isCrossBorder(request)) {
    payload.customsSettings = {
      contentType: "MERCHANDISE",
      incoterm: request.dutyPaymentTerm.toUpperCase(),
      dutiesPayment: request.dutyPaymentTerm.toUpperCase(),
    };
  }

  return payload;
}

async function readJsonResponse(response: Response): Promise<unknown> {
  const body = await response.text();
  if (!body) {
    return {};
  }

  try {
    return JSON.parse(body);
  } catch {
    return { message: body };
  }
}

function providerError(provider: string, status: number, body: unknown): Error {
  const object = asObject(body);
  const detail =
    stringValue(object.detail) ??
    stringValue(object.message) ??
    stringValue(object.error) ??
    JSON.stringify(body).slice(0, 240);

  return new Error(`${provider} returned ${status}: ${detail}`);
}

async function postJson(url: string, headers: HeadersInit, body: JsonObject): Promise<unknown> {
  const response = await fetch(url, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
    cache: "no-store",
  });
  const json = await readJsonResponse(response);

  if (!response.ok) {
    throw providerError(new URL(url).hostname, response.status, json);
  }

  return json;
}

function mapShippoRates(json: unknown): LogisticsRate[] {
  const object = asObject(json);
  const rawRates = asArray(object.rates);

  return rawRates
    .map((rateValue, index): LogisticsRate | null => {
      const rate = asObject(rateValue);
      const serviceLevel = asObject(rate.servicelevel);
      const amount = moneyValue(rate.amount);
      const carrier = stringValue(rate.provider) ?? stringValue(rate.carrier) ?? "Shippo";
      const service =
        stringValue(serviceLevel.token) ??
        stringValue(serviceLevel.name) ??
        stringValue(rate.service) ??
        `shippo-service-${index}`;

      if (!amount) {
        return null;
      }

      return {
        id:
          stringValue(rate.object_id) ??
          stringValue(rate.objectId) ??
          `shippo-${carrier}-${service}-${index}`,
        provider: "shippo",
        carrier,
        service,
        serviceName:
          stringValue(serviceLevel.name) ?? stringValue(rate.service_name) ?? service,
        amount,
        currency: stringValue(rate.currency) ?? "USD",
        eta: stringValue(rate.estimated_days)
          ? `${stringValue(rate.estimated_days)} business days`
          : undefined,
        durationTerms: stringValue(rate.duration_terms),
      };
    })
    .filter((rate): rate is LogisticsRate => Boolean(rate));
}

function mapEnviaRate(rateValue: unknown, carrierFallback: string, index: number): LogisticsRate | null {
  const rate = asObject(rateValue);
  const amount =
    moneyValue(rate.totalPrice) ||
    moneyValue(rate.price) ||
    moneyValue(rate.amount) ||
    moneyValue(rate.cost);
  const carrier = stringValue(rate.carrier) ?? carrierFallback;
  const service =
    stringValue(rate.service) ??
    stringValue(rate.serviceCode) ??
    stringValue(rate.service_code) ??
    `envia-service-${index}`;

  if (!amount) {
    return null;
  }

  return {
    id: stringValue(rate.id) ?? `envia-${carrier}-${service}-${index}`,
    provider: "envia",
    carrier,
    service,
    serviceName:
      stringValue(rate.serviceDescription) ??
      stringValue(rate.service_name) ??
      stringValue(rate.name) ??
      service,
    amount,
    currency: stringValue(rate.currency) ?? "USD",
    eta: stringValue(rate.deliveryEstimate) ?? stringValue(rate.eta),
    durationTerms: stringValue(rate.deliveryTerms) ?? stringValue(rate.duration_terms),
  };
}

function mapEnviaRates(json: unknown, carrier: string): LogisticsRate[] {
  const object = asObject(json);
  const data = object.data ?? object.rates ?? object.results;
  const rawRates = Array.isArray(data) ? data : [data].filter(Boolean);

  return rawRates
    .map((rate, index) => mapEnviaRate(rate, carrier, index))
    .filter((rate): rate is LogisticsRate => Boolean(rate));
}

export async function getShippoRates(request: LogisticsRateRequest): Promise<ProviderResult<LogisticsRate[]>> {
  const token = process.env.SHIPPO_API_TOKEN;
  if (!token) {
    return { warnings: ["Shippo is not configured. Set SHIPPO_API_TOKEN."] };
  }

  try {
    const json = await postJson(
      apiUrl(process.env.SHIPPO_API_BASE_URL ?? "https://api.goshippo.com", "/shipments/"),
      {
        Authorization: `ShippoToken ${token}`,
        "Content-Type": "application/json",
        "SHIPPO-API-VERSION": "2018-02-08",
      },
      shippoShipmentPayload(request),
    );

    return { data: mapShippoRates(json), warnings: [] };
  } catch (error) {
    return {
      warnings: [error instanceof Error ? error.message : "Shippo rate lookup failed."],
    };
  }
}

export async function buyShippoLabel(request: LogisticsLabelRequest): Promise<LogisticsLabelResponse> {
  const token = process.env.SHIPPO_API_TOKEN;
  if (!token) {
    throw new Error("Shippo is not configured. Set SHIPPO_API_TOKEN.");
  }

  const json = await postJson(
    apiUrl(process.env.SHIPPO_API_BASE_URL ?? "https://api.goshippo.com", "/transactions/"),
    {
      Authorization: `ShippoToken ${token}`,
      "Content-Type": "application/json",
      "SHIPPO-API-VERSION": "2018-02-08",
    },
    {
      rate: request.selectedRate.id,
      async: false,
      label_file_type: "PDF",
      metadata: request.orderReference?.slice(0, 100),
    },
  );
  const object = asObject(json);
  const trackingNumber =
    stringValue(object.tracking_number) ?? stringValue(object.trackingNumber) ?? "";

  if (!trackingNumber) {
    throw new Error("Shippo purchased a label but did not return a tracking number.");
  }

  return {
    provider: "shippo",
    carrier: request.selectedRate.carrier,
    service: request.selectedRate.serviceName,
    trackingNumber,
    trackingUrl:
      stringValue(object.tracking_url_provider) ?? stringValue(object.trackingUrl),
    labelUrl: stringValue(object.label_url) ?? stringValue(object.labelUrl),
    commercialInvoiceUrl:
      stringValue(object.commercial_invoice_url) ?? stringValue(object.commercialInvoiceUrl),
    externalShipmentId:
      stringValue(object.object_id) ?? stringValue(object.objectId) ?? stringValue(object.id),
  };
}

function enviaCarriers(selected?: string): string[] {
  if (selected) {
    return [selected];
  }

  const configured = process.env.ENVIA_DEFAULT_CARRIERS ?? "dhl,ups,fedex";
  return configured
    .split(",")
    .map((carrier) => carrier.trim())
    .filter(Boolean);
}

export async function getEnviaRates(request: LogisticsRateRequest): Promise<ProviderResult<LogisticsRate[]>> {
  const token = process.env.ENVIA_API_KEY;
  if (!token) {
    return { warnings: ["Envia is not configured. Set ENVIA_API_KEY."] };
  }

  const rates: LogisticsRate[] = [];
  const warnings: string[] = [];
  const url = apiUrl(process.env.ENVIA_API_BASE_URL ?? "https://api.envia.com", "/ship/rate/");

  await Promise.all(
    enviaCarriers().map(async (carrier) => {
      try {
        const json = await postJson(
          url,
          {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          enviaShipmentPayload(request, carrier),
        );
        rates.push(...mapEnviaRates(json, carrier));
      } catch (error) {
        warnings.push(error instanceof Error ? error.message : `Envia ${carrier} rate lookup failed.`);
      }
    }),
  );

  return { data: rates, warnings };
}

export async function buyEnviaLabel(request: LogisticsLabelRequest): Promise<LogisticsLabelResponse> {
  const token = process.env.ENVIA_API_KEY;
  if (!token) {
    throw new Error("Envia is not configured. Set ENVIA_API_KEY.");
  }

  const json = await postJson(
    apiUrl(process.env.ENVIA_API_BASE_URL ?? "https://api.envia.com", "/ship/generate/"),
    {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    {
      ...enviaShipmentPayload(
        request,
        request.selectedRate.carrier,
        request.selectedRate.service,
      ),
      settings: {
        currency: request.selectedRate.currency,
        printFormat: "PDF",
        comments: request.orderReference ?? "",
      },
    },
  );

  const object = asObject(json);
  const dataObject = Array.isArray(object.data) ? asObject(object.data[0]) : asObject(object.data);
  const shipment = Object.keys(dataObject).length ? dataObject : object;
  const trackingNumber =
    stringValue(shipment.trackingNumber) ??
    stringValue(shipment.tracking_number) ??
    stringValue(shipment.tracking) ??
    stringValue(shipment.waybill) ??
    "";

  if (!trackingNumber) {
    throw new Error("Envia purchased a label but did not return a tracking number.");
  }

  return {
    provider: "envia",
    carrier: request.selectedRate.carrier,
    service: request.selectedRate.serviceName,
    trackingNumber,
    trackingUrl:
      stringValue(shipment.trackingUrl) ??
      stringValue(shipment.tracking_url) ??
      stringValue(shipment.trackUrl),
    labelUrl:
      stringValue(shipment.labelUrl) ??
      stringValue(shipment.label_url) ??
      stringValue(shipment.label) ??
      stringValue(shipment.downloadUrl),
    commercialInvoiceUrl:
      stringValue(shipment.commercialInvoiceUrl) ??
      stringValue(shipment.commercial_invoice_url) ??
      stringValue(shipment.invoiceUrl),
    externalShipmentId:
      stringValue(shipment.id) ??
      stringValue(shipment.shipmentId) ??
      stringValue(shipment.shipment_id),
  };
}

function sumAmounts(values: unknown): number {
  return Number(
    asArray(values)
      .reduce<number>((sum, value) => sum + moneyValue(asObject(value).amount), 0)
      .toFixed(2),
  );
}

function firstCurrency(values: unknown, fallback: string): string {
  const first = asObject(asArray(values)[0]);
  return stringValue(first.currency) ?? stringValue(first.currencyCode) ?? fallback;
}

function zonosVariables(request: LogisticsRateRequest, shippingRate?: LogisticsRate): JsonObject {
  const shippingAmount = shippingRate?.amount ?? 0;
  const shippingCurrency = shippingRate?.currency ?? "USD";

  return {
    parties: [
      {
        type: "ORIGIN",
        name: request.origin.name,
        email: request.origin.email,
        phone: request.origin.phone,
        countryCode: countryCode(request.origin.countrySlug),
        administrativeArea: request.origin.region,
        locality: request.origin.city,
        postalCode: request.origin.postalCode,
        address1: request.origin.streetAddress,
        address2: request.origin.addressLine2 ?? "",
      },
      {
        type: "DESTINATION",
        name: request.destination.name,
        email: request.destination.email,
        phone: request.destination.phone,
        countryCode: countryCode(request.destination.countrySlug),
        administrativeArea: request.destination.region,
        locality: request.destination.city,
        postalCode: request.destination.postalCode,
        address1: request.destination.streetAddress,
        address2: request.destination.addressLine2 ?? "",
      },
    ],
    items: [
      {
        productId: request.item.id,
        sku: request.item.sku,
        name: request.item.title,
        description: complianceDescription(request),
        quantity: request.item.quantity,
        amount: request.item.priceUsd,
        currencyCode: "USD",
        countryOfOrigin: countryCode(request.item.originCountrySlug),
        hsCode: request.item.hsCode,
        measurements: [
          { type: "WEIGHT", value: request.parcel.weightLb, unitOfMeasure: "POUND" },
          { type: "LENGTH", value: request.parcel.lengthIn, unitOfMeasure: "INCH" },
          { type: "WIDTH", value: request.parcel.widthIn, unitOfMeasure: "INCH" },
          { type: "HEIGHT", value: request.parcel.heightIn, unitOfMeasure: "INCH" },
        ],
      },
    ],
    shipmentRating: {
      amount: shippingAmount,
      currencyCode: shippingCurrency,
      serviceLevelCode:
        shippingRate?.service?.toUpperCase().replace(/[^A-Z0-9_]+/g, "_") ?? "MANUAL",
    },
    landedCostConfig: {
      calculationMethod: request.dutyPaymentTerm === "ddp" ? "DDP_PREFERRED" : "DAP",
      endUse: "NOT_FOR_RESALE",
      tariffRate: "ZONOS_PREFERRED",
    },
  };
}

export async function getZonosLandedCost(
  request: LogisticsRateRequest,
  shippingRate?: LogisticsRate,
): Promise<ProviderResult<LogisticsLandedCost>> {
  const token = process.env.ZONOS_CREDENTIAL_TOKEN || process.env.ZONOS_API_KEY;
  if (!token) {
    return { warnings: ["Zonos is not configured. Set ZONOS_CREDENTIAL_TOKEN."] };
  }

  if (!isCrossBorder(request)) {
    return { warnings: [] };
  }

  const query = `
    mutation CalculateLandedCost(
      $parties: [PartyCreateWorkflowInput!]!
      $items: [ItemCreateWorkflowInput!]!
      $shipmentRating: ShipmentRatingCreateWorkflowInput!
      $landedCostConfig: LandedCostWorkFlowInput!
    ) {
      partyCreateWorkflow(input: $parties) {
        type
        id
        organization
      }
      itemCreateWorkflow(input: $items) {
        id
        amount
        productId
      }
      shipmentRatingCreateWorkflow(input: $shipmentRating) {
        id
        amount
      }
      landedCostCalculateWorkflow(input: $landedCostConfig) {
        id
        duties {
          amount
          currency
        }
        taxes {
          amount
          currency
        }
        fees {
          amount
          currency
        }
      }
    }
  `;

  try {
    const json = await postJson(
      process.env.ZONOS_GRAPHQL_URL ?? "https://api.zonos.com/graphql",
      {
        "Content-Type": "application/json",
        credentialToken: token,
      },
      {
        query,
        variables: zonosVariables(request, shippingRate),
      },
    );
    const object = asObject(json);
    const errors = asArray(object.errors);

    if (errors.length) {
      const messages = errors
        .map((error) => stringValue(asObject(error).message))
        .filter(Boolean)
        .join("; ");
      return { warnings: [`Zonos landed-cost calculation failed: ${messages}`] };
    }

    const data = asObject(object.data);
    const landedCost = asObject(data.landedCostCalculateWorkflow);
    const duties = sumAmounts(landedCost.duties);
    const taxes = sumAmounts(landedCost.taxes);
    const fees = sumAmounts(landedCost.fees);
    const currency =
      firstCurrency(landedCost.duties, "") ||
      firstCurrency(landedCost.taxes, "") ||
      firstCurrency(landedCost.fees, shippingRate?.currency ?? "USD");

    return {
      data: {
        provider: "zonos",
        id: stringValue(landedCost.id),
        duties,
        taxes,
        fees,
        totalImportCost: Number((duties + taxes + fees).toFixed(2)),
        currency,
      },
      warnings: [],
    };
  } catch (error) {
    return {
      warnings: [
        error instanceof Error ? error.message : "Zonos landed-cost calculation failed.",
      ],
    };
  }
}

export async function getLogisticsRates(request: LogisticsRateRequest): Promise<LogisticsRatesResponse> {
  const normalized = normalizeLogisticsRequest(request);
  const warnings = [...normalized.warnings];
  const providers: LogisticsProvider[] =
    normalized.request.provider === "auto"
      ? ["shippo", "envia"]
      : [normalized.request.provider];

  const providerResults = await Promise.all(
    providers.map((provider) =>
      provider === "shippo"
        ? getShippoRates(normalized.request)
        : getEnviaRates(normalized.request),
    ),
  );
  const rates = providerResults.flatMap((result) => result.data ?? []);
  warnings.push(...providerResults.flatMap((result) => result.warnings));

  const cheapestRate = rates.reduce<LogisticsRate | undefined>((best, rate) => {
    if (!best) {
      return rate;
    }

    if (rate.currency === best.currency && rate.amount < best.amount) {
      return rate;
    }

    return best;
  }, undefined);
  let landedCostResult: ProviderResult<LogisticsLandedCost> = { warnings: [] };
  if (normalized.request.dutyPaymentTerm === "ddp") {
    landedCostResult = await getZonosLandedCost(normalized.request, cheapestRate);
  }
  warnings.push(...landedCostResult.warnings);

  return {
    rates: rates.sort((a, b) =>
      a.currency === b.currency ? a.amount - b.amount : a.currency.localeCompare(b.currency),
    ),
    landedCost: landedCostResult.data,
    warnings,
  };
}

export async function buyLogisticsLabel(
  request: LogisticsLabelRequest,
): Promise<LogisticsLabelResponse> {
  const normalized = normalizeLogisticsRequest(request);
  const provider = request.selectedRate.provider;

  if (provider === "shippo") {
    return buyShippoLabel({ ...request, ...normalized.request });
  }

  return buyEnviaLabel({ ...request, ...normalized.request });
}
