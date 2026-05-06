"use client";

import Link from "next/link";
import { MouseEvent, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { ComposableMap, Geographies, Geography } from "react-simple-maps";

import { getCountryNameBySlug } from "@/lib/marketplace-data";
import {
  getLaunchListings,
  getLaunchRegionCount,
  getLaunchVendors,
  launchCountries,
  launchCountryAdminToSlug,
} from "@/lib/marketplace-launch";
import { useMarketplace } from "@/lib/marketplace-store";

type HoverState = {
  x: number;
  y: number;
  regionCode: string;
  regionName: string;
  regionType: string;
  countrySlug: string;
  countryName: string;
  vendorCount: number;
  listingCount: number;
  samples: string[];
  active: boolean;
};

type RegionFeatureProperties = {
  admin?: string;
  iso?: string;
  name?: string;
  postal?: string;
  type?: string;
};

const geoUrl = "/north-america-admin-1.geojson";

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

export function NorthAmericaMarketplaceMap() {
  const router = useRouter();
  const { allListings, allVendors } = useMarketplace();
  const [hovered, setHovered] = useState<HoverState | null>(null);

  const launchListings = useMemo(() => getLaunchListings(allListings), [allListings]);
  const launchVendors = useMemo(() => getLaunchVendors(allVendors), [allVendors]);

  const listingsByVendorId = useMemo(() => {
    return launchListings.reduce<Map<string, typeof launchListings>>((accumulator, listing) => {
      const existing = accumulator.get(listing.vendorId) ?? [];
      existing.push(listing);
      accumulator.set(listing.vendorId, existing);
      return accumulator;
    }, new Map());
  }, [launchListings]);

  const regionStats = useMemo(() => {
    return launchVendors.reduce<Map<string, Omit<HoverState, "x" | "y">>>((accumulator, vendor) => {
      if (!vendor.regionCode) {
        return accumulator;
      }

      const listings = listingsByVendorId.get(vendor.id) ?? [];
      const existing = accumulator.get(vendor.regionCode) ?? {
        regionCode: vendor.regionCode,
        regionName: vendor.regionName ?? vendor.city,
        regionType: vendor.countrySlug === "canada" ? "Province" : "State",
        countrySlug: vendor.countrySlug,
        countryName: getCountryNameBySlug(vendor.countrySlug),
        vendorCount: 0,
        listingCount: 0,
        samples: [],
        active: false,
      };

      accumulator.set(vendor.regionCode, {
        ...existing,
        vendorCount: existing.vendorCount + 1,
        listingCount: existing.listingCount + listings.length,
        samples: [...existing.samples, ...listings.map((listing) => listing.title)].slice(0, 3),
        active: true,
      });

      return accumulator;
    }, new Map());
  }, [launchVendors, listingsByVendorId]);

  const topRegions = useMemo(() => {
    return [...regionStats.values()]
      .sort((left, right) => {
        if (right.listingCount !== left.listingCount) {
          return right.listingCount - left.listingCount;
        }

        if (right.vendorCount !== left.vendorCount) {
          return right.vendorCount - left.vendorCount;
        }

        return left.regionName.localeCompare(right.regionName);
      })
      .slice(0, 5);
  }, [regionStats]);

  const launchRegionCount = useMemo(() => getLaunchRegionCount(launchVendors), [launchVendors]);

  function setHover(
    event: MouseEvent<SVGPathElement>,
    properties: RegionFeatureProperties,
  ) {
    const adminName = properties.admin ?? "";
    const countrySlug = launchCountryAdminToSlug[adminName];
    if (!countrySlug) {
      setHovered(null);
      return;
    }

    const regionCode = properties.iso ?? properties.postal ?? properties.name ?? countrySlug;
    const stats = regionStats.get(regionCode);
    const width = typeof window === "undefined" ? 1440 : window.innerWidth;
    const height = typeof window === "undefined" ? 900 : window.innerHeight;

    setHovered({
      x: clamp(event.clientX + 18, 16, width - 304),
      y: clamp(event.clientY + 14, 16, height - 210),
      regionCode,
      regionName: properties.name ?? "Unknown region",
      regionType: properties.type ?? "Region",
      countrySlug,
      countryName: getCountryNameBySlug(countrySlug),
      vendorCount: stats?.vendorCount ?? 0,
      listingCount: stats?.listingCount ?? 0,
      samples: stats?.samples ?? [],
      active: stats?.active ?? false,
    });
  }

  return (
    <section className="map-wrap map-wrap-na">
      <div className="map-meta">
        <p className="eyebrow">NORTH AMERICA LAUNCH</p>
        <h1>Shop handmade percussion by state, province, and territory.</h1>
        <p>
          Hover any region to preview marketplace activity, then click through to the country
          storefront to compare listings, maker ratings, and shipping-ready inventory.
        </p>

        <div className="map-meta-pills">
          <span>97 hoverable regions</span>
          <span>{launchRegionCount} active maker pockets</span>
          <span>{launchListings.length} launch listings live</span>
          <span>{launchVendors.length} verified launch vendors</span>
        </div>

        <div className="map-country-links">
          {launchCountries.map((country) => (
            <Link key={country.slug} href={`/country/${country.slug}`} className="map-country-link">
              <span>{country.flagEmoji}</span>
              <span>{country.name}</span>
            </Link>
          ))}
        </div>

        <div className="map-region-rail">
          {topRegions.map((region, index) => (
            <motion.button
              key={region.regionCode}
              type="button"
              className="map-region-card"
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.28, delay: index * 0.04 }}
              onClick={() => router.push(`/country/${region.countrySlug}`)}
            >
              <p className="map-region-label">{region.regionName}</p>
              <strong>{region.listingCount} live listings</strong>
              <span>
                {region.countryName} · {region.vendorCount} vendors
              </span>
            </motion.button>
          ))}
        </div>
      </div>

      <div className="map-stage map-stage-na">
        <div className="map-interaction-surface map-interaction-surface-static">
          <ComposableMap
            projection="geoMercator"
            projectionConfig={{ center: [-102, 50], scale: 470 }}
            width={1440}
            height={960}
            className="north-america-map"
          >
            <Geographies geography={geoUrl}>
              {({ geographies }) =>
                geographies.map((geo) => {
                  const properties = (geo.properties ?? {}) as RegionFeatureProperties;
                  const adminName = properties.admin ?? "";
                  const countrySlug = launchCountryAdminToSlug[adminName];
                  const regionCode =
                    properties.iso ?? properties.postal ?? properties.name ?? geo.rsmKey;
                  const stats = regionStats.get(regionCode);
                  const active = Boolean(stats?.active);

                  return (
                    <Geography
                      key={geo.rsmKey}
                      geography={geo}
                      onMouseEnter={(event) => setHover(event, properties)}
                      onMouseMove={(event) => setHover(event, properties)}
                      onMouseLeave={() => setHovered(null)}
                      onClick={() => {
                        if (countrySlug) {
                          router.push(`/country/${countrySlug}`);
                        }
                      }}
                      className={countrySlug ? "geo-selectable" : "geo-unselectable"}
                      style={{
                        default: {
                          fill: active ? "#f0d08e" : "#1c1a18",
                          stroke: active ? "#fff2d2" : "#6c6660",
                          strokeWidth: active ? 0.72 : 0.5,
                          outline: "none",
                        },
                        hover: {
                          fill: active ? "#ffd98d" : "#403a34",
                          stroke: "#fff6df",
                          strokeWidth: 0.95,
                          outline: "none",
                        },
                        pressed: {
                          fill: "#fff4d1",
                          stroke: "#ffffff",
                          strokeWidth: 0.95,
                          outline: "none",
                        },
                      }}
                      vectorEffect="non-scaling-stroke"
                      aria-label={
                        countrySlug
                          ? `Open ${properties.name}, ${getCountryNameBySlug(countrySlug)}`
                          : properties.name
                      }
                    />
                  );
                })
              }
            </Geographies>
          </ComposableMap>
        </div>

        <div className="map-stage-note">
          <p className="eyebrow">Launch Coverage</p>
          <strong>
            North America opens with three country storefronts and region-level discovery.
          </strong>
          <span>
            Buyers can browse by maker pocket first, then compare everything inside the country
            market without losing the geographic context.
          </span>
        </div>

        <AnimatePresence>
          {hovered ? (
            <motion.aside
              key={hovered.regionCode}
              className="map-popover"
              style={{ left: hovered.x, top: hovered.y }}
              initial={{ opacity: 0, y: 8, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 6, scale: 0.98 }}
              transition={{ duration: 0.18, ease: "easeOut" }}
            >
              <h3>{hovered.regionName}</h3>
              <p>
                {hovered.regionType} · {hovered.countryName}
              </p>
              <p>{hovered.vendorCount} vendors</p>
              <p>{hovered.listingCount} live listings</p>
              {hovered.samples.length > 0 ? (
                <ul>
                  {hovered.samples.map((sample) => (
                    <li key={sample}>{sample}</li>
                  ))}
                </ul>
              ) : (
                <p>Hover now lights the region up even before vendors launch there.</p>
              )}
            </motion.aside>
          ) : null}
        </AnimatePresence>
      </div>
    </section>
  );
}
