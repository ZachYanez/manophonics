"use client";

import { useMemo, useState } from "react";

import { getCountryBySlug, instrumentCatalogByCategory } from "@/lib/marketplace-data";
import { useMarketplace } from "@/lib/marketplace-store";
import { ListingCard } from "@/components/ListingCard";
import { VendorCard } from "@/components/VendorCard";

type Props = {
  countrySlug: string;
};

type SortMode = "featured" | "price-asc" | "price-desc";

export function CountryMarketplaceView({ countrySlug }: Props) {
  const { allListings, allVendors, addToCart } = useMarketplace();

  const [instrumentFilter, setInstrumentFilter] = useState("all");
  const [searchText, setSearchText] = useState("");
  const [sizeFilter, setSizeFilter] = useState("all");
  const [maxPrice, setMaxPrice] = useState(1500);
  const [sortMode, setSortMode] = useState<SortMode>("featured");

  const country = getCountryBySlug(countrySlug);

  const listingsInCountry = useMemo(() => {
    return allListings.filter((listing) => listing.countrySlug === countrySlug);
  }, [allListings, countrySlug]);

  const vendorsInCountry = useMemo(() => {
    return allVendors.filter((vendor) => vendor.countrySlug === countrySlug);
  }, [allVendors, countrySlug]);

  const vendorById = useMemo(() => {
    return new Map(vendorsInCountry.map((vendor) => [vendor.id, vendor]));
  }, [vendorsInCountry]);

  const filteredListings = useMemo(() => {
    const normalizedSearch = searchText.toLowerCase().trim();

    const filtered = listingsInCountry.filter((listing) => {
      const instrumentPass =
        instrumentFilter === "all" ? true : listing.instrumentType === instrumentFilter;
      const sizePass = sizeFilter === "all" ? true : listing.size === sizeFilter;
      const pricePass = listing.priceUsd <= maxPrice;
      const searchPass =
        normalizedSearch.length === 0
          ? true
          : [listing.title, listing.description, listing.instrumentType].some((value) =>
              value.toLowerCase().includes(normalizedSearch),
            );

      return instrumentPass && sizePass && pricePass && searchPass;
    });

    switch (sortMode) {
      case "price-asc":
        return filtered.sort((a, b) => a.priceUsd - b.priceUsd);
      case "price-desc":
        return filtered.sort((a, b) => b.priceUsd - a.priceUsd);
      default:
        return filtered;
    }
  }, [instrumentFilter, listingsInCountry, maxPrice, searchText, sizeFilter, sortMode]);

  if (!country) {
    return (
      <section className="page-section">
        <h1>Country not found.</h1>
      </section>
    );
  }

  return (
    <section className="page-section">
      <header className="country-header">
        <p className="eyebrow">{country.flagEmoji} COUNTRY MARKETPLACE</p>
        <h1>{country.name}</h1>
        <p>{country.intro}</p>
      </header>

      <section className="filter-grid">
        <label>
          Instrument Type
          <select
            value={instrumentFilter}
            onChange={(event) => setInstrumentFilter(event.target.value)}
          >
            <option value="all">All instruments</option>
            {Object.entries(instrumentCatalogByCategory).map(([category, instruments]) => (
              <optgroup key={category} label={category}>
                {instruments.map((instrument) => (
                  <option key={instrument} value={instrument}>
                    {instrument}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>

        <label>
          Search
          <input
            value={searchText}
            onChange={(event) => setSearchText(event.target.value)}
            placeholder="Guitar, synth, handpan…"
          />
        </label>

        <label>
          Size
          <select value={sizeFilter} onChange={(event) => setSizeFilter(event.target.value)}>
            <option value="all">All sizes</option>
            <option value="small">Small</option>
            <option value="medium">Medium</option>
            <option value="large">Large</option>
          </select>
        </label>

        <label>
          Sort
          <select
            value={sortMode}
            onChange={(event) => setSortMode(event.target.value as SortMode)}
          >
            <option value="featured">Featured</option>
            <option value="price-asc">Price: low to high</option>
            <option value="price-desc">Price: high to low</option>
          </select>
        </label>

        <label className="range-control">
          Max Price (${maxPrice})
          <input
            type="range"
            min={40}
            max={1500}
            step={10}
            value={maxPrice}
            onChange={(event) => setMaxPrice(Number(event.target.value))}
          />
        </label>
      </section>

      <div className="country-stats-row">
        <span>{vendorsInCountry.length} vendors</span>
        <span>{listingsInCountry.length} total listings</span>
        <span>{filteredListings.length} listings after filters</span>
      </div>

      <section className="listing-grid">
        {filteredListings.map((listing) => (
          <ListingCard
            key={listing.id}
            listing={listing}
            vendor={vendorById.get(listing.vendorId)}
            onAddToCart={addToCart}
          />
        ))}
        {filteredListings.length === 0 ? (
          <article className="empty-card">
            <h3>{listingsInCountry.length === 0 ? "No launch listings yet" : "No matches for these filters"}</h3>
            <p>
              {listingsInCountry.length === 0
                ? "Approved maker inventory for this country will appear here after publishing."
                : "Try widening price or selecting all sizes."}
            </p>
          </article>
        ) : null}
      </section>

      <section className="vendor-grid">
        {vendorsInCountry.map((vendor) => {
          const instrumentCount = listingsInCountry.filter(
            (listing) => listing.vendorId === vendor.id,
          ).length;

          return <VendorCard key={vendor.id} vendor={vendor} instrumentCount={instrumentCount} />;
        })}
      </section>
    </section>
  );
}
