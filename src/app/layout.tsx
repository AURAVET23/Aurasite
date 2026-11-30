import type { Metadata, Viewport } from "next";
import { Inter, Manrope } from "next/font/google";
import "./globals.css";
import { buildNav } from "@/lib/nav";
import { site, asset } from "@/lib/config";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { BottomNav } from "@/components/layout/BottomNav";
import { CartDrawer } from "@/components/cart/CartDrawer";
import { DemoBanner } from "@/components/layout/DemoBanner";
import { FavoritesSync } from "@/components/layout/FavoritesSync";
import { CartSync } from "@/components/cart/CartSync";
import { NetworkNotice } from "@/components/layout/NetworkNotice";
import { CompareBar } from "@/components/product/CompareBar";
import { ShopOnly } from "@/components/layout/ShopOnly";

const manrope = Manrope({ subsets: ["latin"], weight: ["500", "600", "700", "800"], variable: "--font-manrope", display: "swap" });
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });

export const metadata: Metadata = {
  metadataBase: site.url ? new URL(site.url) : undefined,
  title: { default: "AURA PET SHOP — Animalerie en ligne en Tunisie pour chats et chiens", template: "%s | AURA PET SHOP" },
  description: "Croquettes, pâtées, litières, friandises et accessoires pour chats et chiens. Livraison partout en Tunisie, paiement à la livraison, retrait à Hammamet.",
  applicationName: "AURA PET SHOP",
  robots: site.noindex ? { index: false, follow: false } : { index: true, follow: true },
  openGraph: { type: "website", siteName: "AURA PET SHOP", locale: "fr_TN" },
  manifest: asset("/manifest.webmanifest"),
  icons: { apple: asset("/brand/apple-touch-icon.png") },
};
export const viewport: Viewport = { themeColor: "#0f2a4d", width: "device-width", initialScale: 1 };

const orgJsonLd = {
  "@context": "https://schema.org",
  "@type": "PetStore",
  name: "AURA PET SHOP",
  description: "Animalerie en ligne pour chats et chiens en Tunisie.",
  url: site.url || undefined,
  logo: site.url ? `${site.url}/brand/logo.png` : undefined,
  areaServed: { "@type": "Country", name: "Tunisie" },
  currenciesAccepted: "TND",
  paymentAccepted: "Paiement à la livraison",
  parentOrganization: { "@type": "VeterinaryCare", name: site.clinic },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const nav = buildNav();
  return (
    <html lang="fr" className={`${manrope.variable} ${inter.variable}`}>
      <body className="min-h-dvh">
        <a href="#contenu" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[60] focus:rounded-full focus:bg-navy-900 focus:px-4 focus:py-2 focus:text-white">Aller au contenu</a>
        <ShopOnly><DemoBanner /><Header nav={nav} /></ShopOnly>
        <main id="contenu">{children}</main>
        <ShopOnly><Footer /><BottomNav /><CartDrawer /><CompareBar /></ShopOnly>
        <FavoritesSync />
        <CartSync />
        <NetworkNotice />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(orgJsonLd) }} />
      </body>
    </html>
  );
}
