import type { Metadata } from "next";
import { JetBrains_Mono } from "next/font/google";

import { SiteHeader } from "@/components/SiteHeader";
import { Providers } from "@/app/providers";

import "./globals.css";

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
});

export const metadata: Metadata = {
  title: "soundsource | Boutique Handmade Instruments",
  description:
    "Discover and buy handmade percussion and boutique electronic instruments from independent makers across North America. Region-based discovery, vendor profiles, and global shipping.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem('soundsource-theme');if(t==='light'||t==='dark')document.documentElement.setAttribute('data-theme',t);}catch(e){}})();`,
          }}
        />
      </head>
      <body className={jetbrainsMono.variable}>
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
