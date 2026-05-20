"use client";

import { MouseEvent, PointerEvent, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { ComposableMap, Geographies, Geography, Sphere } from "react-simple-maps";

import { getCountryByMapName, marketplaceCountries } from "@/lib/marketplace-data";
import { useMarketplace } from "@/lib/marketplace-store";

type HoverState = {
  x: number;
  y: number;
  countrySlug: string;
  countryName: string;
  vendorCount: number;
  listingCount: number;
  samples: string[];
};

const geoUrl = "/world-110m.json";
const initialRotation: [number, number, number] = [-18, -8, 0];

export function WorldMarketplaceMap() {
  const router = useRouter();
  const { allListings, allVendors } = useMarketplace();
  const [hovered, setHovered] = useState<HoverState | null>(null);
  const [rotation, setRotation] = useState<[number, number, number]>(initialRotation);
  const [isDragging, setIsDragging] = useState(false);
  const dragStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startRotation: [number, number, number];
    moved: boolean;
  } | null>(null);
  const suppressClickRef = useRef(false);

  const countryStats = useMemo(() => {
    return marketplaceCountries.reduce<Record<string, HoverState>>((accumulator, country) => {
      const countryVendors = allVendors.filter((vendor) => vendor.countrySlug === country.slug);
      const countryListings = allListings.filter((listing) => listing.countrySlug === country.slug);

      accumulator[country.slug] = {
        x: 0,
        y: 0,
        countrySlug: country.slug,
        countryName: country.name,
        vendorCount: countryVendors.length,
        listingCount: countryListings.length,
        samples: countryListings.slice(0, 3).map((listing) => listing.title),
      };

      return accumulator;
    }, {});
  }, [allListings, allVendors]);

  function setHover(event: MouseEvent<SVGPathElement>, countryNameOnMap: string) {
    if (dragStateRef.current) {
      return;
    }

    const country = getCountryByMapName(countryNameOnMap);
    if (!country) {
      setHovered(null);
      return;
    }

    const baseStats = countryStats[country.slug];
    setHovered({
      ...baseStats,
      x: event.clientX,
      y: event.clientY,
    });
  }

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType === "mouse" && event.button !== 0) {
      return;
    }

    event.currentTarget.setPointerCapture(event.pointerId);
    dragStateRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startRotation: rotation,
      moved: false,
    };
    setIsDragging(true);
    setHovered(null);
  }

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    const dragState = dragStateRef.current;
    if (!dragState || dragState.pointerId !== event.pointerId) {
      return;
    }

    const deltaX = event.clientX - dragState.startX;
    const deltaY = event.clientY - dragState.startY;

    if (Math.abs(deltaX) > 4 || Math.abs(deltaY) > 4) {
      dragState.moved = true;
    }

    setRotation([
      dragState.startRotation[0] + deltaX * 0.34,
      Math.max(-32, Math.min(32, dragState.startRotation[1] - deltaY * 0.22)),
      0,
    ]);
  }

  function handlePointerEnd(event: PointerEvent<HTMLDivElement>) {
    const dragState = dragStateRef.current;
    if (!dragState || dragState.pointerId !== event.pointerId) {
      return;
    }

    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }

    dragStateRef.current = null;
    setIsDragging(false);

    if (dragState.moved) {
      suppressClickRef.current = true;
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 180);
    }
  }

  return (
    <section className="map-wrap">
      <div className="map-meta">
        <p className="eyebrow">GLOBAL MAKER NETWORK</p>
        <h1>Buy and sell handmade & boutique electronic instruments worldwide.</h1>
        <p>
          Hover a country for live marketplace stats, then click to explore instruments, vendors,
          and filters by price, size, and instrument type.
        </p>
        <div className="map-meta-pills">
          <span>Hover for seller stats</span>
          <span>Click a country to enter its market</span>
          <span>Drag the globe to rotate</span>
        </div>
      </div>

      <div className="map-stage">
        <div
          className={isDragging ? "map-interaction-surface map-interaction-surface-dragging" : "map-interaction-surface"}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
        >
          <ComposableMap
            projection="geoOrthographic"
            projectionConfig={{ scale: 330, center: [12, 8], rotate: rotation }}
            width={1440}
            height={980}
            className="world-map"
          >
            <Sphere id="world-sphere" stroke="#27272a" strokeWidth={0.9} fill="#0a0a0b" />
            <Geographies geography={geoUrl}>
              {({ geographies }) =>
                geographies.map((geo) => {
                  const mapName = (geo.properties?.name as string) ?? "";
                  const country = getCountryByMapName(mapName);
                  const stats = country ? countryStats[country.slug] : null;
                  const active = Boolean(stats && stats.vendorCount > 0);
                  return (
                    <Geography
                      key={geo.rsmKey}
                      geography={geo}
                      onMouseEnter={(event) => setHover(event, mapName)}
                      onMouseMove={(event) => setHover(event, mapName)}
                      onMouseLeave={() => setHovered(null)}
                      onClick={() => {
                        if (suppressClickRef.current) {
                          return;
                        }

                        if (country) {
                          router.push(`/country/${country.slug}`);
                        }
                      }}
                      className={country ? "geo-selectable" : "geo-unselectable"}
                      style={{
                        default: {
                          fill: active ? "rgba(0, 242, 255, 0.2)" : "#161618",
                          stroke: active ? "#00f2ff" : "#27272a",
                          strokeWidth: 0.45,
                          outline: "none",
                        },
                        hover: {
                          fill: active ? "rgba(0, 242, 255, 0.32)" : "#1c1c1f",
                          stroke: "#00f2ff",
                          strokeWidth: 0.85,
                          outline: "none",
                        },
                        pressed: {
                          fill: "rgba(0, 242, 255, 0.45)",
                          stroke: "#00f2ff",
                          strokeWidth: 0.8,
                          outline: "none",
                        },
                      }}
                      vectorEffect="non-scaling-stroke"
                      aria-label={country ? `Open ${country.name}` : mapName}
                    />
                  );
                })
              }
            </Geographies>
          </ComposableMap>
        </div>

        <AnimatePresence>
          {hovered && !isDragging ? (
            <motion.aside
              key={hovered.countrySlug}
              className="map-popover"
              style={{ left: hovered.x + 18, top: hovered.y + 14 }}
              initial={{ opacity: 0, y: 8, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 6, scale: 0.98 }}
              transition={{ duration: 0.18, ease: "easeOut" }}
            >
              <h3>{hovered.countryName}</h3>
              <p>{hovered.vendorCount} vendors</p>
              <p>{hovered.listingCount} instruments</p>
              {hovered.samples.length > 0 ? (
                <ul>
                  {hovered.samples.map((sample) => (
                    <li key={sample}>{sample}</li>
                  ))}
                </ul>
              ) : (
                <p>No active listings yet.</p>
              )}
            </motion.aside>
          ) : null}
        </AnimatePresence>
      </div>
    </section>
  );
}
