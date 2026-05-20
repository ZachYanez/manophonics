"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import {
  buildListingLogisticsRequest,
  isAccountReadyForLiveShipping,
} from "@/lib/logistics/request";
import { useMarketplace } from "@/lib/marketplace-store";
import { calculateCartShipping, getListingShippingProfile } from "@/lib/shipping";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  LogisticsRate,
  LogisticsRateSelection,
  LogisticsRatesResponse,
} from "@/types/logistics";

type QuoteState = Record<string, LogisticsRatesResponse>;
type RateState = Record<string, LogisticsRate>;

export function CartView() {
  const {
    cart,
    account,
    getListingById,
    getVendorById,
    updateCartQuantity,
    removeFromCart,
    checkoutCart,
  } = useMarketplace();

  const [checkoutMessage, setCheckoutMessage] = useState("");
  const [quoteMessage, setQuoteMessage] = useState("");
  const [quoteResults, setQuoteResults] = useState<QuoteState>({});
  const [selectedRates, setSelectedRates] = useState<RateState>({});
  const [loadingQuotes, setLoadingQuotes] = useState(false);
  const [policyAccepted, setPolicyAccepted] = useState(false);

  const lineItems = useMemo(() => {
    return cart
      .map((line) => {
        const listing = getListingById(line.listingId);
        if (!listing) {
          return null;
        }

        return {
          ...line,
          listing,
          vendor: getVendorById(listing.vendorId),
          shippingProfile: getListingShippingProfile(listing),
        };
      })
      .filter(Boolean);
  }, [cart, getListingById, getVendorById]);

  const cartSignature = useMemo(
    () =>
      JSON.stringify({
        lines: lineItems.map((line) => ({
          id: line!.listing.id,
          quantity: line!.quantity,
        })),
        destination: account
          ? {
              email: account.email,
              phone: account.phone,
              streetAddress: account.streetAddress,
              city: account.city,
              region: account.region,
              postalCode: account.postalCode,
              countrySlug: account.countrySlug,
            }
          : null,
      }),
    [account, lineItems],
  );

  useEffect(() => {
    setQuoteResults({});
    setSelectedRates({});
    setQuoteMessage("");
  }, [cartSignature]);

  const subtotal = lineItems.reduce(
    (sum, line) => sum + line!.listing.priceUsd * line!.quantity,
    0,
  );

  const fallbackShipping = calculateCartShipping(
    lineItems.map((line) => ({ listing: line!.listing, quantity: line!.quantity })),
    account?.countrySlug,
  );
  const accountReadyForLabels = isAccountReadyForLiveShipping(account);
  const requiresLiveQuotes = lineItems.some(
    (line) => line!.shippingProfile.preferredShippingProvider !== "manual",
  );
  const allRequiredQuotesSelected = lineItems.every((line) => {
    if (line!.shippingProfile.preferredShippingProvider === "manual") {
      return true;
    }

    return Boolean(selectedRates[line!.listing.id]);
  });
  const liveShipping = lineItems.reduce(
    (sum, line) => sum + (selectedRates[line!.listing.id]?.amount ?? 0),
    0,
  );
  const importEstimate = lineItems.reduce(
    (sum, line) =>
      sum + (quoteResults[line!.listing.id]?.landedCost?.totalImportCost ?? 0),
    0,
  );
  const shipping = requiresLiveQuotes && allRequiredQuotesSelected ? liveShipping : fallbackShipping;
  const total = subtotal + shipping + importEstimate;
  const canPlaceOrder =
    Boolean(account) &&
    policyAccepted &&
    (!requiresLiveQuotes || (accountReadyForLabels && allRequiredQuotesSelected));

  function formatRate(rate: LogisticsRate): string {
    return `${rate.currency} ${rate.amount.toFixed(2)}`;
  }

  function buildSelections(): LogisticsRateSelection[] {
    return lineItems.flatMap((line) => {
      const selectedRate = selectedRates[line!.listing.id];

      if (!selectedRate) {
        return [];
      }

      return [
        {
          listingId: line!.listing.id,
          quantity: line!.quantity,
          rate: selectedRate,
          landedCost: quoteResults[line!.listing.id]?.landedCost,
        },
      ];
    });
  }

  async function getAuthorizationHeader(): Promise<string | null> {
    const supabase = getSupabaseBrowserClient();
    const { data } = supabase ? await supabase.auth.getSession() : { data: { session: null } };
    return data.session?.access_token ? `Bearer ${data.session.access_token}` : null;
  }

  async function handleQuoteAll() {
    if (!account || !accountReadyForLabels) {
      setQuoteMessage(
        "Add your phone, state or province, and full shipping address before fetching live carrier quotes.",
      );
      return;
    }

    setLoadingQuotes(true);
    setQuoteMessage("");

    try {
      const authorization = await getAuthorizationHeader();
      if (!authorization) {
        setQuoteMessage("Sign in before fetching live carrier quotes.");
        return;
      }

      const results = await Promise.all(
        lineItems.map(async (line) => {
          const request = buildListingLogisticsRequest({
            account,
            listing: line!.listing,
            quantity: line!.quantity,
            orderReference: `cart-${line!.listing.id}`,
          });
          const response = await fetch("/api/logistics/rates", {
            method: "POST",
            headers: {
              Authorization: authorization,
              "Content-Type": "application/json",
            },
            body: JSON.stringify(request),
          });
          const payload = (await response.json()) as LogisticsRatesResponse;

          return {
            listingId: line!.listing.id,
            ok: response.ok,
            payload,
          };
        }),
      );

      const nextQuoteResults: QuoteState = {};
      const nextSelectedRates: RateState = {};
      const warnings: string[] = [];

      for (const result of results) {
        nextQuoteResults[result.listingId] = result.payload;
        const existingRate = selectedRates[result.listingId];
        const preservedRate = existingRate
          ? result.payload.rates.find((rate) => rate.id === existingRate.id)
          : undefined;
        const selectedRate = preservedRate ?? result.payload.rates[0];

        if (selectedRate) {
          nextSelectedRates[result.listingId] = selectedRate;
        }

        if (!result.ok || result.payload.warnings.length) {
          warnings.push(
            `${result.listingId}: ${result.payload.warnings.join(" ") || "No live rate returned."}`,
          );
        }
      }

      setQuoteResults(nextQuoteResults);
      setSelectedRates(nextSelectedRates);
      setQuoteMessage(
        warnings.length
          ? warnings.join(" ")
          : "Live shipping quotes are ready. Review each shipment and place the order.",
      );
    } catch (error) {
      setQuoteMessage(
        error instanceof Error ? error.message : "Unable to fetch live shipping quotes.",
      );
    } finally {
      setLoadingQuotes(false);
    }
  }

  async function handleCheckout() {
    if (!policyAccepted) {
      setCheckoutMessage("Review and accept the final-sale, shipping, and dispute policies before checkout.");
      return;
    }

    if (requiresLiveQuotes && !allRequiredQuotesSelected) {
      setCheckoutMessage("Select a live shipping option for each shipment first.");
      return;
    }

    const result = await checkoutCart(buildSelections(), policyAccepted);
    setCheckoutMessage(result.message);
  }

  return (
    <section className="page-section">
      <header className="country-header">
        <p className="eyebrow">SHOPPING CART</p>
        <h1>Your Instruments</h1>
        <p>
          Buyers select a live Shippo service during checkout, with manual shipping available for
          pieces that need a custom quote.
        </p>
      </header>

      {lineItems.length === 0 ? (
        <article className="empty-card">
          <h3>Your cart is empty</h3>
          <p>Browse the marketplace and add instruments from any launch storefront.</p>
          <Link href="/" className="text-link">
            Return to marketplace
          </Link>
        </article>
      ) : (
        <div className="cart-layout">
          <div className="cart-lines">
            {lineItems.map((line) => {
              const selectedRate = selectedRates[line!.listing.id];
              const quoteResult = quoteResults[line!.listing.id];
              const landedCost = quoteResult?.landedCost;
              const warningText = quoteResult?.warnings.filter(Boolean).join(" ");
              const requiresCarrierQuote =
                line!.shippingProfile.preferredShippingProvider !== "manual";

              return (
                <article key={line!.listing.id} className="cart-line">
                  <Image
                    src={line!.listing.image}
                    alt={line!.listing.title}
                    width={280}
                    height={180}
                    className="cart-line-image"
                  />
                  <div className="cart-line-main">
                    <h3>{line!.listing.title}</h3>
                    <p>{line!.listing.instrumentType}</p>
                    <p>{line!.vendor ? line!.vendor.displayName : "Independent maker"}</p>
                    <p>${line!.listing.priceUsd.toFixed(2)} each</p>
                    <div className="shipping-chip-row">
                      <span>{line!.shippingProfile.preferredShippingProvider.toUpperCase()}</span>
                      <span>{line!.shippingProfile.weightLb} lb</span>
                      <span>
                        {line!.shippingProfile.lengthIn} x {line!.shippingProfile.widthIn} x{" "}
                        {line!.shippingProfile.heightIn} in
                      </span>
                      <span>{line!.shippingProfile.dutyPaymentTerm.toUpperCase()}</span>
                    </div>

                    {requiresCarrierQuote ? (
                      <div className="logistics-panel">
                        <div className="logistics-panel-header">
                          <div>
                            <strong>Live shipping options</strong>
                            <p>
                              Preferred provider:{" "}
                              {line!.shippingProfile.preferredShippingProvider.toUpperCase()}
                            </p>
                          </div>
                        </div>

                        {landedCost ? (
                          <div className="landed-cost-card">
                            <strong>Import cost estimate</strong>
                            <span>
                              Duties {landedCost.currency} {landedCost.duties.toFixed(2)}
                            </span>
                            <span>
                              Taxes {landedCost.currency} {landedCost.taxes.toFixed(2)}
                            </span>
                            <span>
                              Fees {landedCost.currency} {landedCost.fees.toFixed(2)}
                            </span>
                            <span>
                              Import total {landedCost.currency}{" "}
                              {landedCost.totalImportCost.toFixed(2)}
                            </span>
                          </div>
                        ) : null}

                        {quoteResult?.rates.length ? (
                          <div className="rate-card-grid">
                            {quoteResult.rates.map((rate) => (
                              <button
                                key={`${line!.listing.id}-${rate.provider}-${rate.id}`}
                                type="button"
                                className={
                                  selectedRate?.id === rate.id
                                    ? "rate-card rate-card-selected"
                                    : "rate-card"
                                }
                                onClick={() =>
                                  setSelectedRates((prev) => ({
                                    ...prev,
                                    [line!.listing.id]: rate,
                                  }))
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

                        {selectedRate ? (
                          <p className="logistics-message">
                            Selected: {selectedRate.carrier} / {selectedRate.serviceName} /{" "}
                            {formatRate(selectedRate)}
                          </p>
                        ) : warningText ? (
                          <p className="logistics-message">{warningText}</p>
                        ) : (
                          <p className="logistics-message">
                            Fetch live quotes before placing this order.
                          </p>
                        )}
                      </div>
                    ) : (
                      <p className="muted-text">
                        This listing uses manual vendor fulfillment rather than a live carrier quote.
                      </p>
                    )}
                  </div>
                  <div className="cart-line-controls">
                    <label>
                      Qty
                      <input
                        type="number"
                        min={1}
                        value={line!.quantity}
                        onChange={(event) =>
                          updateCartQuantity(line!.listing.id, Number(event.target.value || 1))
                        }
                      />
                    </label>
                    <button
                      type="button"
                      className="ghost-button"
                      onClick={() => removeFromCart(line!.listing.id)}
                    >
                      Remove
                    </button>
                  </div>
                </article>
              );
            })}
          </div>

          <aside className="cart-summary">
            <h2>Summary</h2>
            <p>Subtotal: ${subtotal.toFixed(2)}</p>
            <p>
              {requiresLiveQuotes && allRequiredQuotesSelected
                ? "Live shipping"
                : "Shipping estimate"}
              : ${shipping.toFixed(2)}
            </p>
            {importEstimate > 0 ? <p>Estimated import cost: ${importEstimate.toFixed(2)}</p> : null}
            <p className="summary-total">Total: ${total.toFixed(2)}</p>

            {!account ? (
              <p className="warning-text">
                You need an account with shipping info to complete checkout.
              </p>
            ) : null}
            {account && !accountReadyForLabels ? (
              <p className="warning-text">
                Add phone, state or province, and full address details before live rating.
              </p>
            ) : null}
            {requiresLiveQuotes && !allRequiredQuotesSelected ? (
              <p className="warning-text">
                Fetch and select a live rate for each carrier-managed shipment before checkout.
              </p>
            ) : null}
            {!policyAccepted ? (
              <p className="warning-text">
                Policy acknowledgement is required before Stripe Checkout opens.
              </p>
            ) : null}

            <label className="checkout-policy-ack">
              <input
                type="checkbox"
                checked={policyAccepted}
                onChange={(event) => setPolicyAccepted(event.target.checked)}
              />
              <span>
                I accept SoundSource final-sale, shipping damage, dispute, customs, and restricted
                material policies.
                <Link href="/policies" className="text-link">
                  Review policies
                </Link>
              </span>
            </label>

            <div className="cart-summary-actions">
              <button
                type="button"
                className="ghost-button"
                onClick={() => void handleQuoteAll()}
                disabled={loadingQuotes || !accountReadyForLabels}
              >
                {loadingQuotes ? "Checking Rates..." : "Get Live Shipping Quotes"}
              </button>
              <button
                type="button"
                className="primary-button"
                onClick={() => void handleCheckout()}
                disabled={!canPlaceOrder}
              >
                Place Order
              </button>
            </div>

            <Link href="/account" className="text-link">
              Manage account and shipping info
            </Link>
          </aside>
        </div>
      )}

      {quoteMessage ? <p className="status-message">{quoteMessage}</p> : null}
      {checkoutMessage ? <p className="status-message">{checkoutMessage}</p> : null}
    </section>
  );
}
