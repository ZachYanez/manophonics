"use client";

import Link from "next/link";

import { getCountryNameBySlug, getSalesForVendor } from "@/lib/marketplace-data";
import { useMarketplace } from "@/lib/marketplace-store";
import { ListingCard } from "@/components/ListingCard";

type Props = {
  vendorSlug: string;
};

function vendorInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const initials = parts.slice(0, 2).map((part) => part[0]).join("");
  return initials.toUpperCase() || "SS";
}

function avatarStyle(url?: string) {
  return url ? { backgroundImage: `url(${JSON.stringify(url)})` } : undefined;
}

export function VendorProfileView({ vendorSlug }: Props) {
  const { allVendors, allListings, addToCart } = useMarketplace();

  const vendor = allVendors.find((entry) => entry.slug === vendorSlug);

  if (!vendor) {
    return (
      <section className="page-section">
        <h1>Vendor not found</h1>
        <p>This vendor profile does not exist yet.</p>
      </section>
    );
  }

  const listings = allListings.filter((listing) => listing.vendorId === vendor.id);
  const sales = getSalesForVendor(vendor.id);

  return (
    <section className="page-section vendor-profile-page">
      <header className="vendor-profile-hero">
        <div className="vendor-profile-heading">
          <div
            className="vendor-profile-avatar"
            style={avatarStyle(vendor.profileImageUrl)}
            aria-hidden="true"
          >
            {vendor.profileImageUrl ? null : <span>{vendorInitials(vendor.displayName)}</span>}
          </div>
          <div>
            <p className="eyebrow">VENDOR PROFILE</p>
            <h1>{vendor.displayName}</h1>
            <p>
              {vendor.city}
              {vendor.regionName ? `, ${vendor.regionName}` : ""},{" "}
              {getCountryNameBySlug(vendor.countrySlug)}
            </p>
          </div>
        </div>
        <p>{vendor.bio}</p>
        <div className="vendor-pills">
          <span>{vendor.rating.toFixed(1)} rating</span>
          <span>{vendor.totalSales} total sales</span>
          <span>{vendor.yearsActive} years active</span>
          <span>Responds {vendor.responseTime}</span>
        </div>
        <div className="vendor-pills">
          {vendor.specialties.map((specialty) => (
            <span key={specialty}>{specialty}</span>
          ))}
        </div>
      </header>

      <section>
        <h2>Active Instruments</h2>
        <div className="listing-grid">
          {listings.map((listing) => (
            <ListingCard
              key={listing.id}
              listing={listing}
              vendor={vendor}
              onAddToCart={addToCart}
              compact
            />
          ))}
        </div>
      </section>

      <section>
        <h2>Former Sales</h2>
        {sales.length === 0 ? (
          <article className="empty-card">
            <p>No completed sale records yet.</p>
          </article>
        ) : (
          <div className="sales-table-wrap">
            <table className="sales-table">
              <thead>
                <tr>
                  <th>Sold Date</th>
                  <th>Instrument</th>
                  <th>Destination</th>
                  <th>Price</th>
                </tr>
              </thead>
              <tbody>
                {sales.map((sale) => (
                  <tr key={sale.id}>
                    <td>{sale.soldAt}</td>
                    <td>{sale.instrument}</td>
                    <td>{sale.soldToCountry}</td>
                    <td>${sale.priceUsd.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <Link href={`/country/${vendor.countrySlug}`} className="text-link">
        Back to {getCountryNameBySlug(vendor.countrySlug)} marketplace
      </Link>
    </section>
  );
}
