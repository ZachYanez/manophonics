"use client";

import Image from "next/image";
import Link from "next/link";
import { motion } from "framer-motion";

import { getListingShippingProfile } from "@/lib/shipping";
import { Listing, Vendor } from "@/types/marketplace";

type Props = {
  listing: Listing;
  vendor?: Vendor;
  onAddToCart?: (listingId: string) => void;
  compact?: boolean;
};

export function ListingCard({ listing, vendor, onAddToCart, compact = false }: Props) {
  const shippingProfile = getListingShippingProfile(listing);

  return (
    <motion.article
      className={compact ? "listing-card listing-card-compact" : "listing-card"}
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
    >
      <div className="listing-image-wrap">
        <Image
          src={listing.image}
          alt={listing.title}
          fill
          className="listing-image"
          sizes="(max-width: 720px) 100vw, (max-width: 1200px) 50vw, 33vw"
        />
      </div>

      <div className="listing-content">
        <p className="listing-type">{listing.instrumentType}</p>
        <h3>{listing.title}</h3>
        <p className="listing-description">{listing.description}</p>
        <div className="listing-meta">
          <span>{listing.size}</span>
          <span>{listing.material}</span>
          <span>{listing.finish}</span>
        </div>
        <div className="shipping-chip-row">
          <span>{shippingProfile.preferredShippingProvider.toUpperCase()}</span>
          <span>{shippingProfile.weightLb} lb</span>
          <span>{shippingProfile.insuranceRequested ? "Insured" : "No added insurance"}</span>
          <span>{shippingProfile.dutyPaymentTerm.toUpperCase()}</span>
        </div>

        <div className="listing-footer">
          <strong>${listing.priceUsd.toFixed(2)}</strong>
          {vendor ? <Link href={`/vendor/${vendor.slug}`}>{vendor.displayName}</Link> : <span>Independent Maker</span>}
        </div>

        {onAddToCart ? (
          <button type="button" className="primary-button" onClick={() => onAddToCart(listing.id)}>
            Add To Cart
          </button>
        ) : null}
      </div>
    </motion.article>
  );
}
