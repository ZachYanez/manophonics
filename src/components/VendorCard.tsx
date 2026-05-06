import Link from "next/link";

import { Vendor } from "@/types/marketplace";

type Props = {
  vendor: Vendor;
  instrumentCount: number;
};

export function VendorCard({ vendor, instrumentCount }: Props) {
  return (
    <article className="vendor-card">
      <div>
        <h3>{vendor.displayName}</h3>
        <p>
          {vendor.city}
          {vendor.regionName ? `, ${vendor.regionName}` : ""} · {vendor.yearsActive} yrs active
        </p>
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
