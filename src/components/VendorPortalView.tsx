"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { buildOrderLogisticsRequest } from "@/lib/logistics/request";
import { getCountryNameBySlug } from "@/lib/marketplace-data";
import { useMarketplace } from "@/lib/marketplace-store";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  LogisticsLabelResponse,
  LogisticsRate,
  LogisticsRatesResponse,
} from "@/types/logistics";
import { Listing, ShippingOrder } from "@/types/marketplace";

export function VendorPortalView() {
  const {
    account,
    authReady,
    supabaseConfigured,
    allVendors,
    shippingOrders,
    getListingById,
    confirmShipment,
    loadVendorShipments,
  } = useMarketplace();

  const [inputs, setInputs] = useState<Record<string, { carrier: string; tracking: string }>>({});
  const [statusMessage, setStatusMessage] = useState("");
  const [rateResults, setRateResults] = useState<Record<string, LogisticsRatesResponse>>({});
  const [selectedRates, setSelectedRates] = useState<Record<string, LogisticsRate>>({});
  const [logisticsMessages, setLogisticsMessages] = useState<Record<string, string>>({});
  const [loadingRates, setLoadingRates] = useState<Record<string, boolean>>({});
  const [buyingLabels, setBuyingLabels] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (account?.role === "vendor") {
      void loadVendorShipments();
    }
  }, [account?.role, loadVendorShipments]);

  const vendorIds = useMemo(() => {
    if (!account || account.role !== "vendor") {
      return new Set<string>();
    }

    const matches = allVendors.filter((vendor) => {
      const bySlug = account.vendorSlug
        ? vendor.slug.toLowerCase() === account.vendorSlug.toLowerCase()
        : false;
      const byName = vendor.displayName.toLowerCase() === account.name.toLowerCase();
      return bySlug || byName;
    });

    return new Set(matches.map((vendor) => vendor.id));
  }, [account, allVendors]);

  const myOrders = useMemo(() => {
    return shippingOrders.filter((order) => vendorIds.has(order.vendorId));
  }, [shippingOrders, vendorIds]);

  async function handleConfirm(orderId: string) {
    const input = inputs[orderId];
    if (!input || !input.carrier || !input.tracking) {
      return;
    }

    const ok = await confirmShipment(orderId, input.carrier, input.tracking);
    setStatusMessage(ok ? "Shipment confirmed." : "Unable to confirm shipment.");
  }

  function setLogisticsMessage(orderId: string, message: string) {
    setLogisticsMessages((prev) => ({ ...prev, [orderId]: message }));
  }

  async function getAuthorizationHeader(): Promise<string | null> {
    const supabase = getSupabaseBrowserClient();
    const { data } = supabase ? await supabase.auth.getSession() : { data: { session: null } };
    return data.session?.access_token ? `Bearer ${data.session.access_token}` : null;
  }

  async function handleRateLookup(order: ShippingOrder, listing?: Listing) {
    const request = account
      ? buildOrderLogisticsRequest({ account, order, listing })
      : null;

    if (!request) {
      setLogisticsMessage(order.id, "Shipment is missing a destination or package profile.");
      return;
    }

    setLoadingRates((prev) => ({ ...prev, [order.id]: true }));
    setLogisticsMessage(order.id, "");

    try {
      const authorization = await getAuthorizationHeader();
      if (!authorization) {
        setLogisticsMessage(order.id, "Sign in before fetching live rates.");
        return;
      }

      const response = await fetch("/api/logistics/rates", {
        method: "POST",
        headers: {
          Authorization: authorization,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(request),
      });
      const payload = (await response.json()) as LogisticsRatesResponse;

      setRateResults((prev) => ({ ...prev, [order.id]: payload }));

      if (!response.ok) {
        setLogisticsMessage(order.id, payload.warnings.join(" ") || "Rate lookup failed.");
        return;
      }

      const matchedRate =
        payload.rates.find(
          (rate) =>
            rate.provider === order.selectedRateProvider &&
            rate.carrier === order.selectedRateCarrier &&
            rate.service === order.selectedRateService,
        ) ?? payload.rates[0];
      const firstRate = matchedRate;
      if (firstRate) {
        setSelectedRates((prev) => ({ ...prev, [order.id]: firstRate }));
      }

      const warningText = payload.warnings.filter(Boolean).join(" ");
      setLogisticsMessage(
        order.id,
        firstRate
          ? warningText
          : warningText || "No live rates returned for this shipment.",
      );
    } catch (error) {
      setLogisticsMessage(
        order.id,
        error instanceof Error ? error.message : "Rate lookup failed.",
      );
    } finally {
      setLoadingRates((prev) => ({ ...prev, [order.id]: false }));
    }
  }

  async function handleBuyLabel(order: ShippingOrder, listing?: Listing) {
    const request = account
      ? buildOrderLogisticsRequest({ account, order, listing })
      : null;
    const selectedRate = selectedRates[order.id];

    if (order.orderStatus !== "paid") {
      setLogisticsMessage(order.id, "Payment must be captured before buying a label.");
      return;
    }

    if (!request || !selectedRate) {
      setLogisticsMessage(order.id, "Select a live rate before buying a label.");
      return;
    }

    setBuyingLabels((prev) => ({ ...prev, [order.id]: true }));
    setLogisticsMessage(order.id, "");

    try {
      const authorization = await getAuthorizationHeader();
      if (!authorization) {
        setLogisticsMessage(order.id, "Sign in before buying a label.");
        return;
      }

      const response = await fetch("/api/logistics/labels", {
        method: "POST",
        headers: {
          Authorization: authorization,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ shipmentId: order.id, selectedRate }),
      });
      const payload = (await response.json()) as LogisticsLabelResponse & { message?: string };

      if (!response.ok) {
        setLogisticsMessage(order.id, payload.message ?? "Label purchase failed.");
        return;
      }

      await loadVendorShipments();
      setStatusMessage("Label purchased and shipment confirmed.");
      setLogisticsMessage(
        order.id,
        payload.labelUrl ? `Label ready: ${payload.labelUrl}` : "Label purchased.",
      );
    } catch (error) {
      setLogisticsMessage(
        order.id,
        error instanceof Error ? error.message : "Label purchase failed.",
      );
    } finally {
      setBuyingLabels((prev) => ({ ...prev, [order.id]: false }));
    }
  }

  function formatRate(rate: LogisticsRate): string {
    return `${rate.currency} ${rate.amount.toFixed(2)}`;
  }

  if (!authReady) {
    return (
      <section className="page-section">
        <header className="country-header">
          <p className="eyebrow">VENDOR SHIPPING</p>
          <h1>Loading vendor session...</h1>
        </header>
      </section>
    );
  }

  if (!supabaseConfigured) {
    return (
      <section className="page-section">
        <header className="country-header">
          <p className="eyebrow">VENDOR SHIPPING</p>
          <h1>Supabase not configured</h1>
          <p>Set Supabase environment variables to use live shipping confirmation.</p>
        </header>
      </section>
    );
  }

  if (!account || account.role !== "vendor") {
    return (
      <section className="page-section">
        <header className="country-header">
          <p className="eyebrow">VENDOR SHIPPING</p>
          <h1>Vendor access required</h1>
          <p>Sign in as vendor to confirm shipments and provide tracking.</p>
        </header>
        <Link href="/account" className="text-link">
          Open account page
        </Link>
      </section>
    );
  }

  return (
    <section className="page-section">
      <header className="country-header">
        <p className="eyebrow">VENDOR SHIPPING</p>
        <h1>Rate, label, and track shipments</h1>
        <p>Quote Shippo labels or confirm tracking manually for custom shipments.</p>
      </header>

      <article className="policy-callout">
        <strong>Automated payout timeline</strong>
        <p>
          Launch seller fee is 7.5% of item subtotal, inclusive of standard payment processing.
          New vendors receive a 5% all-in seller fee for their first 30 calendar days after
          approval or activation.
        </p>
        <p>
          Connected vendors are paid through Stripe Connect after valid tracking marks every
          shipment for that vendor as delivered. Orders with missing onboarding, disputes, carrier
          claims, chargebacks, customs issues, or policy reviews move to manual review.
        </p>
        <Link href="/policies" className="text-link">
          Review seller and shipping policies
        </Link>
      </article>

      {myOrders.length === 0 ? (
        <article className="empty-card">
          <h3>No shipment records for this vendor account yet.</h3>
          <p>After a buyer checks out, their order will appear here for fulfillment.</p>
        </article>
      ) : (
        <div className="shipping-order-list">
          {myOrders.map((order) => {
            const listing = getListingById(order.listingId);
            const input = inputs[order.id] ?? { carrier: "", tracking: "" };
            const rates = rateResults[order.id]?.rates ?? [];
            const landedCost = rateResults[order.id]?.landedCost;
            const selectedRate = selectedRates[order.id];
            const logisticsMessage = logisticsMessages[order.id];
            const preferredProvider =
              order.shippingProfile?.preferredShippingProvider === "manual"
                ? "Auto"
                : order.shippingProfile?.preferredShippingProvider.toUpperCase();

            return (
              <article key={order.id} className="shipping-order-card">
                <h3>{listing ? listing.title : "Custom listing"}</h3>
                <p>Buyer: {order.buyerName}</p>
                <p>
                  Destination:{" "}
                  {order.shipTo
                    ? `${order.shipTo.city}, ${order.shipTo.region} ${order.shipTo.postalCode}`
                    : getCountryNameBySlug(order.destinationCountrySlug)}
                </p>
                <p>Quantity: {order.quantity}</p>
                <p>Last updated: {order.updatedAt}</p>
                <p>Status: {order.status}</p>
                <p>Payment: {order.orderStatus ?? "pending"}</p>
                {order.shippingProfile ? (
                  <div className="shipping-chip-row">
                    <span>{order.shippingProfile.preferredShippingProvider.toUpperCase()}</span>
                    <span>{order.shippingProfile.weightLb} lb</span>
                    <span>
                      {order.shippingProfile.lengthIn} x {order.shippingProfile.widthIn} x{" "}
                      {order.shippingProfile.heightIn} in
                    </span>
                    <span>HS {order.shippingProfile.hsCode}</span>
                    <span>{order.shippingProfile.dutyPaymentTerm.toUpperCase()}</span>
                  </div>
                ) : null}
                {order.selectedRateProvider || order.estimatedImportTotalUsd ? (
                  <div className="vendor-pills">
                    {order.selectedRateProvider ? (
                      <span>
                        Buyer selected {order.selectedRateProvider.toUpperCase()}
                      </span>
                    ) : null}
                    {order.selectedRateCarrier ? <span>{order.selectedRateCarrier}</span> : null}
                    {order.selectedRateService ? <span>{order.selectedRateService}</span> : null}
                    {typeof order.selectedRateAmount === "number" ? (
                      <span>
                        {order.selectedRateCurrency ?? "USD"}{" "}
                        {order.selectedRateAmount.toFixed(2)}
                      </span>
                    ) : null}
                    {typeof order.estimatedImportTotalUsd === "number" ? (
                      <span>
                        Import {order.estimatedImportCurrency ?? "USD"}{" "}
                        {order.estimatedImportTotalUsd.toFixed(2)}
                      </span>
                    ) : null}
                  </div>
                ) : null}

                {order.status === "shipped" ? (
                  <>
                    <div className="vendor-pills">
                      <span>Carrier: {order.carrier}</span>
                      <span>Tracking: {order.trackingNumber}</span>
                      {order.shippingProvider ? <span>{order.shippingProvider.toUpperCase()}</span> : null}
                      {order.shippingService ? <span>{order.shippingService}</span> : null}
                    </div>
                    <div className="label-link-row">
                      {order.trackingUrl ? (
                        <a href={order.trackingUrl} target="_blank" rel="noreferrer">
                          Tracking Page
                        </a>
                      ) : null}
                      {order.labelUrl ? (
                        <a href={order.labelUrl} target="_blank" rel="noreferrer">
                          Label PDF
                        </a>
                      ) : null}
                      {order.commercialInvoiceUrl ? (
                        <a href={order.commercialInvoiceUrl} target="_blank" rel="noreferrer">
                          Commercial Invoice
                        </a>
                      ) : null}
                    </div>
                  </>
                ) : (
                  <>
                    <div className="logistics-panel">
                      <div className="logistics-panel-header">
                        <div>
                          <strong>Live provider rates</strong>
                          <p>Preference: {preferredProvider ?? "SHIPPO"}</p>
                        </div>
                        <button
                          type="button"
                          className="ghost-button"
                          onClick={() => void handleRateLookup(order, listing)}
                          disabled={Boolean(loadingRates[order.id])}
                        >
                          {loadingRates[order.id] ? "Checking..." : "Get Rates"}
                        </button>
                      </div>

                      {landedCost ? (
                        <div className="landed-cost-card">
                          <strong>Import cost estimate</strong>
                          <span>Duties {landedCost.currency} {landedCost.duties.toFixed(2)}</span>
                          <span>Taxes {landedCost.currency} {landedCost.taxes.toFixed(2)}</span>
                          <span>Fees {landedCost.currency} {landedCost.fees.toFixed(2)}</span>
                          <span>
                            Import total {landedCost.currency}{" "}
                            {landedCost.totalImportCost.toFixed(2)}
                          </span>
                        </div>
                      ) : null}

                      {rates.length ? (
                        <div className="rate-card-grid">
                          {rates.map((rate) => (
                            <button
                              key={`${rate.provider}-${rate.id}`}
                              type="button"
                              className={
                                selectedRate?.id === rate.id
                                  ? "rate-card rate-card-selected"
                                  : "rate-card"
                              }
                              onClick={() =>
                                setSelectedRates((prev) => ({ ...prev, [order.id]: rate }))
                              }
                            >
                              <span>{rate.provider.toUpperCase()}</span>
                              <strong>{rate.carrier}</strong>
                              <span>{rate.serviceName}</span>
                              <b>{formatRate(rate)}</b>
                              {rate.eta || rate.durationTerms ? (
                                <small>{rate.eta ?? rate.durationTerms}</small>
                              ) : null}
                            </button>
                          ))}
                        </div>
                      ) : null}

                      <button
                        type="button"
                        className="primary-button"
                        onClick={() => void handleBuyLabel(order, listing)}
                        disabled={
                          !selectedRate ||
                          order.orderStatus !== "paid" ||
                          Boolean(buyingLabels[order.id])
                        }
                      >
                        {buyingLabels[order.id] ? "Buying Label..." : "Buy Selected Label"}
                      </button>
                      {order.orderStatus !== "paid" ? (
                        <p className="logistics-message">
                          Payment must be captured before purchasing labels.
                        </p>
                      ) : null}
                      {logisticsMessage ? (
                        <p className="logistics-message">{logisticsMessage}</p>
                      ) : null}
                    </div>

                    <div className="shipping-inputs">
                      <label>
                        Carrier
                        <input
                          value={input.carrier}
                          onChange={(event) =>
                            setInputs((prev) => ({
                              ...prev,
                              [order.id]: {
                                ...input,
                                carrier: event.target.value,
                              },
                            }))
                          }
                          placeholder="UPS, DHL, FedEx"
                        />
                      </label>
                      <label>
                        Tracking Number
                        <input
                          value={input.tracking}
                          onChange={(event) =>
                            setInputs((prev) => ({
                              ...prev,
                              [order.id]: {
                                ...input,
                                tracking: event.target.value,
                              },
                            }))
                          }
                          placeholder="Tracking code"
                        />
                      </label>
                      <button
                        type="button"
                        className="primary-button"
                        onClick={() => void handleConfirm(order.id)}
                        disabled={!input.carrier || !input.tracking || order.orderStatus !== "paid"}
                      >
                        Confirm Shipment
                      </button>
                    </div>
                  </>
                )}
              </article>
            );
          })}
        </div>
      )}

      {statusMessage ? <p className="status-message">{statusMessage}</p> : null}
    </section>
  );
}
