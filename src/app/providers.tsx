"use client";

import { MarketplaceProvider } from "@/lib/marketplace-store";

export function Providers({ children }: { children: React.ReactNode }) {
  return <MarketplaceProvider>{children}</MarketplaceProvider>;
}
