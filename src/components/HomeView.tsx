"use client";

import { useMemo } from "react";
import { motion } from "framer-motion";

import { ListingCard } from "@/components/ListingCard";
import { NorthAmericaMarketplaceMap } from "@/components/NorthAmericaMarketplaceMap";
import { SkiaBackdrop } from "@/components/SkiaBackdrop";
import {
  getLaunchListings,
  getLaunchVendors,
} from "@/lib/marketplace-launch";
import { useMarketplace } from "@/lib/marketplace-store";

export function HomeView() {
  const { allListings, allVendors, addToCart } = useMarketplace();
  const launchListings = useMemo(() => getLaunchListings(allListings), [allListings]);
  const launchVendors = useMemo(() => getLaunchVendors(allVendors), [allVendors]);
  const featured = launchListings.slice(0, 6);


  return (
    <>
      <section className="hero-shell">
        <SkiaBackdrop className="hero-backdrop" />
        <NorthAmericaMarketplaceMap />
      </section>

      <section className="market-metric-strip" aria-label="Marketplace launch metrics">
        <article className="metric-card">
          <p className="eyebrow">Vendors</p>
          <strong>{launchVendors.length}</strong>
          <span>Makers with public storefronts</span>
        </article>
        <article className="metric-card">
          <p className="eyebrow">Live Inventory</p>
          <strong>{launchListings.length}</strong>
          <span>Listings ready to browse now</span>
        </article>
      </section>



      <section className="page-section">
        <header className="country-header">
          <h2>Fresh inventory from independent makers</h2>
        </header>

        <div className="listing-grid">
          {featured.length === 0 ? (
            <article className="empty-card">
              <h3>No launch listings are published yet</h3>
              <p>Approved maker inventory will appear here after the first listings are ready.</p>
            </article>
          ) : null}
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

    </>
  );
}
