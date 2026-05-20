import Link from "next/link";

import { Vendor } from "@/types/marketplace";

type Props = {
  vendor: Vendor;
  instrumentCount: number;
};

function vendorInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const initials = parts.slice(0, 2).map((part) => part[0]).join("");
  return initials.toUpperCase() || "SS";
}

function avatarStyle(url?: string) {
  return url ? { backgroundImage: `url(${JSON.stringify(url)})` } : undefined;
}

export function VendorCard({ vendor, instrumentCount }: Props) {
  return (
    <article className="vendor-card">
      <div className="vendor-card-top">
        <div
          className="vendor-avatar"
          style={avatarStyle(vendor.profileImageUrl)}
          aria-hidden="true"
        >
          {vendor.profileImageUrl ? null : <span>{vendorInitials(vendor.displayName)}</span>}
        </div>
        <div>
          <h3>{vendor.displayName}</h3>
          <p>
            {vendor.city}
            {vendor.regionName ? `, ${vendor.regionName}` : ""} · {vendor.yearsActive} yrs active
          </p>
        </div>
      </div>

      <p>{vendor.bio}</p>

      <div className="vendor-pills">
        <span>{vendor.rating.toFixed(1)} rating</span>
        <span>{vendor.totalSales} sales</span>
        <span>{instrumentCount} active listings</span>
        <span>Responds {vendor.responseTime}</span>
      </div>

      <Link href={`/vendor/${vendor.slug}`} className="text-link">
        View Vendor Profile
      </Link>
    </article>
  );
}
