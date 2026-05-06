"use client";

import Link from "next/link";
import { useMemo } from "react";
import { motion } from "framer-motion";

import { ListingCard } from "@/components/ListingCard";
import { NorthAmericaMarketplaceMap } from "@/components/NorthAmericaMarketplaceMap";
import { SkiaBackdrop } from "@/components/SkiaBackdrop";
import { VendorCard } from "@/components/VendorCard";
import { getCountryNameBySlug } from "@/lib/marketplace-data";
import {
  buyerExperienceSignals,
  editorialCollections,
  getAverageVendorRating,
  getLaunchListings,
  getLaunchRegionCount,
  getLaunchVendors,
  launchCountries,
  sellerExperienceSignals,
} from "@/lib/marketplace-launch";
import { useMarketplace } from "@/lib/marketplace-store";

export function HomeView() {
  const { allListings, allVendors, addToCart } = useMarketplace();
  const launchListings = useMemo(() => getLaunchListings(allListings), [allListings]);
  const launchVendors = useMemo(() => getLaunchVendors(allVendors), [allVendors]);
  const featured = launchListings.slice(0, 6);

  const averageRating = useMemo(() => getAverageVendorRating(launchVendors), [launchVendors]);
  const activeRegionCount = useMemo(() => getLaunchRegionCount(launchVendors), [launchVendors]);

  const featuredVendors = useMemo(() => {
    return [...launchVendors]
      .sort((left, right) => {
        if (right.rating !== left.rating) {
          return right.rating - left.rating;
        }

        return right.totalSales - left.totalSales;
      })
      .slice(0, 4);
  }, [launchVendors]);

  const collectionCards = useMemo(() => {
    return editorialCollections.map((collection) => {
      const matches = launchListings.filter((listing) =>
        collection.instrumentTypes.includes(listing.instrumentType),
      );

      const countries = [
        ...new Set(matches.map((listing) => getCountryNameBySlug(listing.countrySlug))),
      ];
      const prices = matches.map((listing) => listing.priceUsd);

      return {
        ...collection,
        count: matches.length,
        priceLabel:
          prices.length > 0
            ? `$${Math.min(...prices).toFixed(0)} - $${Math.max(...prices).toFixed(0)}`
            : "Coming online",
        countryLabel: countries.length > 0 ? countries.join(" · ") : "United States · Canada · Mexico",
      };
    });
  }, [launchListings]);

  return (
    <>
      <section className="hero-shell">
        <SkiaBackdrop className="hero-backdrop" />
        <NorthAmericaMarketplaceMap />
      </section>

      <section className="market-metric-strip" aria-label="Marketplace launch metrics">
        <article className="metric-card">
          <p className="eyebrow">Launch Markets</p>
          <strong>{launchCountries.length}</strong>
          <span>United States, Canada, and Mexico storefronts</span>
        </article>
        <article className="metric-card">
          <p className="eyebrow">Active Regions</p>
          <strong>{activeRegionCount}</strong>
          <span>States and provinces with live maker coverage</span>
        </article>
        <article className="metric-card">
          <p className="eyebrow">Live Inventory</p>
          <strong>{launchListings.length}</strong>
          <span>North America listings ready to browse now</span>
        </article>
        <article className="metric-card">
          <p className="eyebrow">Maker Rating</p>
          <strong>{averageRating.toFixed(1)}</strong>
          <span>Average rating across the current launch vendors</span>
        </article>
      </section>

      <section className="page-section">
        <header className="country-header">
          <p className="eyebrow">SHOP THE LAUNCH MARKETS</p>
          <h2>Three storefronts, one North America-first buying flow</h2>
          <p>
            Each market keeps the familiar listing filters, vendor profiles, and cart flow, but
            the homepage now pushes curated entry points the way a commerce marketplace should.
          </p>
        </header>

        <div className="launch-country-grid">
          {launchCountries.map((country) => {
            const vendorCount = launchVendors.filter((vendor) => vendor.countrySlug === country.slug).length;
            const listingCount = launchListings.filter(
              (listing) => listing.countrySlug === country.slug,
            ).length;

            return (
              <Link key={country.slug} href={`/country/${country.slug}`} className="launch-country-card">
                <div className="launch-country-topline">
                  <span>{country.flagEmoji}</span>
                  <span>{country.name}</span>
                </div>
                <p>{country.intro}</p>
                <div className="launch-country-stats">
                  <span>{vendorCount} vendors</span>
                  <span>{listingCount} listings</span>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      <section className="page-section">
        <header className="country-header">
          <p className="eyebrow">CURATED DISCOVERY</p>
          <h2>Merchandising that feels closer to Shopify collections than a flat catalog</h2>
          <p>
            These entry points group live inventory by buying intent so a shopper can decide fast
            whether they are browsing for touring rigs, compact add-ons, or studio texture.
          </p>
        </header>

        <div className="collection-grid">
          {collectionCards.map((collection) => (
            <article key={collection.title} className="collection-card">
              <p className="eyebrow">{collection.eyebrow}</p>
              <h3>{collection.title}</h3>
              <p>{collection.description}</p>
              <div className="collection-meta">
                <span>{collection.count} matching listings</span>
                <span>{collection.priceLabel}</span>
              </div>
              <p className="collection-country-line">{collection.countryLabel}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="page-section value-section">
        <div>
          <header className="country-header">
            <p className="eyebrow">BUYER EXPERIENCE</p>
            <h2>High-signal shopping cues instead of generic marketplace clutter</h2>
          </header>

          <div className="value-grid">
            {buyerExperienceSignals.map((item) => (
              <article key={item.title} className="value-card">
                <p className="eyebrow">{item.eyebrow}</p>
                <h3>{item.title}</h3>
                <p>{item.copy}</p>
              </article>
            ))}
          </div>
        </div>

        <div>
          <header className="country-header">
            <p className="eyebrow">VENDOR EXPERIENCE</p>
            <h2>Seller tools and trust markers that make listings easier to convert</h2>
          </header>

          <div className="value-grid">
            {sellerExperienceSignals.map((item) => (
              <article key={item.title} className="value-card">
                <p className="eyebrow">{item.eyebrow}</p>
                <h3>{item.title}</h3>
                <p>{item.copy}</p>
              </article>
            ))}
          </div>

          <div className="value-action-row">
            <Link href="/vendor/portal" className="ghost-button">
              Open Vendor Hub
            </Link>
            <Link href="/cart" className="primary-button">
              Review Cart Flow
            </Link>
          </div>
        </div>
      </section>

      <section className="page-section">
        <header className="country-header">
          <p className="eyebrow">FEATURED NORTH AMERICA LISTINGS</p>
          <h2>Fresh inventory from launch-country makers</h2>
        </header>

        <div className="listing-grid">
          {featured.map((listing, index) => {
            const vendor = allVendors.find((entry) => entry.id === listing.vendorId);

            return (
              <motion.div
                key={listing.id}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ delay: index * 0.03, duration: 0.35 }}
              >
                <ListingCard listing={listing} vendor={vendor} onAddToCart={addToCart} />
              </motion.div>
            );
          })}
        </div>
      </section>

      <section className="page-section">
        <header className="country-header">
          <p className="eyebrow">RESPONSIVE MAKERS</p>
          <h2>Vendor profiles that look trustworthy before the first click</h2>
          <p>
            Ratings, response windows, and active inventory stay visible here so buyers can shop
            by vendor confidence as well as by instrument.
          </p>
        </header>

        <div className="vendor-grid">
          {featuredVendors.map((vendor) => {
            const instrumentCount = launchListings.filter((listing) => listing.vendorId === vendor.id).length;

            return <VendorCard key={vendor.id} vendor={vendor} instrumentCount={instrumentCount} />;
          })}
        </div>
      </section>

      <section className="page-section">
        <header className="country-header">
          <p className="eyebrow">START HERE</p>
          <h2>Launch-country routes stay simple while the platform grows behind them</h2>
          <p>
            The marketplace remains country-routed under the hood, so once you approve more launch
            geographies we can expand the homepage and map coverage without rewriting the core
            commerce flow.
          </p>
        </header>

        <div className="country-chip-grid">
          {launchCountries.map((country) => (
            <Link key={country.slug} href={`/country/${country.slug}`} className="country-chip">
              <span>{country.flagEmoji}</span>
              <span>{country.name}</span>
            </Link>
          ))}
        </div>
      </section>
    </>
  );
}
