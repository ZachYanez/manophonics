"use client";

import { MarketplaceProvider } from "@/lib/marketplace-store";
import { ThemeProvider } from "@/lib/theme";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider>
      <MarketplaceProvider>{children}</MarketplaceProvider>
    </ThemeProvider>
  );
}
