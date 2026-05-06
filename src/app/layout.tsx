import type { Metadata } from "next";
import { DM_Serif_Display, Space_Grotesk } from "next/font/google";

import { SiteHeader } from "@/components/SiteHeader";
import { Providers } from "@/app/providers";

import "./globals.css";

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-space-grotesk",
});

const dmSerif = DM_Serif_Display({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-dm-serif",
});

export const metadata: Metadata = {
  title: "soundsource | Handmade Percussion Marketplace",
  description:
    "Discover and sell handmade percussion instruments across North America with region-based discovery, vendor profiles, filtering, and shipping tracking.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className={`${spaceGrotesk.variable} ${dmSerif.variable}`}>
        <Providers>
          <div className="app-root">
            <SiteHeader />
            <main className="app-main">{children}</main>
          </div>
        </Providers>
      </body>
    </html>
  );
}
