"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import clsx from "clsx";

import { useMarketplace } from "@/lib/marketplace-store";

const navItems = [
  { href: "/", label: "Marketplace" },
  { href: "/cart", label: "Cart" },
  { href: "/account", label: "Account" },
  { href: "/vendor/portal", label: "Vendor Hub" },
];

export function SiteHeader() {
  const pathname = usePathname();
  const { cart, account } = useMarketplace();

  const cartQuantity = cart.reduce((sum, line) => sum + line.quantity, 0);

  return (
    <header className="site-header">
      <Link href="/" className="brand-link">
        <span className="brand-title">soundsource</span>
        <span className="brand-subtitle">north america handmade percussion market</span>
      </Link>

      <nav className="main-nav" aria-label="Main navigation">
        {navItems.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className={clsx("nav-link", pathname === item.href && "nav-link-active")}
          >
            {item.label}
            {item.href === "/cart" ? <span className="nav-badge">{cartQuantity}</span> : null}
          </Link>
        ))}
      </nav>

      <div className="account-chip" title={account ? `Signed in as ${account.name}` : "No account yet"}>
        {account ? account.name : "Guest"}
      </div>
    </header>
  );
}
