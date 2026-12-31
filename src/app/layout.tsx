import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Figtree } from "next/font/google";
import "./globals.css";
import { buildNav } from "@/lib/nav";
import { site, asset, telHref } from "@/lib/config";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { BottomNav } from "@/components/layout/BottomNav";
import { CartDrawer } from "@/components/cart/CartDrawer";
import { DemoBanner } from "@/components/layout/DemoBanner";
import { EarlyInput } from "@/components/layout/EarlyInput";
import { FavoritesSync } from "@/components/layout/FavoritesSync";
import { CartSync } from "@/components/cart/CartSync";
import { NetworkNotice } from "@/components/layout/NetworkNotice";
import { CompareBar } from "@/components/product/CompareBar";
import { ShopOnly } from "@/components/layout/ShopOnly";
import { SmoothScroll } from "@/components/motion/SmoothScroll";

// Titres : Bricolage Grotesque (grotesque expressive, à largeur et taille optique variables).
// Texte courant : Figtree (lisible, plus ronde qu'une police système). Annotations manuscrites : voir components/ui/hand.
const display = Bricolage_Grotesque({ subsets: ["latin"], axes: ["opsz", "wdth"], variable: "--font-display-face", display: "swap" });
const text = Figtree({ subsets: ["latin"], variable: "--font-text-face", display: "swap" });
// La police des titres seule, sans sa police d'attente générale : globals.css en donne une mieux ajustée aux grands titres.
const titleFace = { "--font-title": display.style.fontFamily.split(",")[0] } as React.CSSProperties;

export const metadata: Metadata = {
  metadataBase: site.url ? new URL(site.url) : undefined,
  title: { default: "AURA PET SHOP — Animalerie en ligne en Tunisie pour chats et chiens", template: "%s | AURA PET SHOP" },
  description: "Croquettes, pâtées, litières, friandises et accessoires pour chats et chiens. Livraison partout en Tunisie, paiement à la livraison, retrait à la clinique vétérinaire AURA.",
  applicationName: "AURA PET SHOP",
  robots: site.noindex ? { index: false, follow: false } : { index: true, follow: true },
  openGraph: { type: "website", siteName: "AURA PET SHOP", locale: "fr_TN" },
  manifest: asset("/manifest.webmanifest"),
  icons: { icon: asset("/icon.png"), apple: asset("/brand/apple-touch-icon.png") },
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
  telephone: site.phone ? telHref(site.phone).slice(4) : undefined,
  address: site.address ? { "@type": "PostalAddress", streetAddress: "Avenue Assad Ibn El Fourat, route touristique", addressLocality: "Hammamet", postalCode: "8050", addressCountry: "TN" } : undefined,
  openingHours: "Mo-Su 09:00-20:00",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const nav = buildNav();
  return (
    <html lang="fr" suppressHydrationWarning className={`${display.variable} ${text.variable}`} style={titleFace}>
      <head>
        {/* Signale la présence du script avant le premier affichage : les apparitions au défilement n'existent qu'avec lui.
            Si, après 3 secondes, aucun bloc ne s'est signalé (scripts perdus ou très lents), tout s'affiche sans attendre.
            Seconde partie : sur iPhone, une police annoncée d'avance et perdue en route ne serait plus jamais redemandée dans
            cet onglet, même en rechargeant ; la demander autrement efface cet échec (voir scripts/apres_construction.mjs). */}
        <script dangerouslySetInnerHTML={{ __html: "(function(d){d.classList.add('js');setTimeout(function(){if(!d.dataset.reveal&&(document.readyState==='loading'||document.querySelector('.reveal')))d.classList.remove('js')},3000);addEventListener('load',function(){document.querySelectorAll('link[as=font]').forEach(function(l){performance.getEntriesByName(l.href).length||fetch(l.href).catch(function(){})})})})(document.documentElement)" }} />
      </head>
      <body className="min-h-dvh">
        <a href="#contenu" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[60] focus:rounded-full focus:bg-navy-900 focus:px-4 focus:py-2 focus:text-white">Aller au contenu</a>
        <ShopOnly><DemoBanner /><Header nav={nav} /></ShopOnly>
        <main id="contenu" className="scroll-mt-48">{children}</main>
        <ShopOnly><Footer /><BottomNav /><CartDrawer /><CompareBar /><SmoothScroll /></ShopOnly>
        <FavoritesSync />
        <CartSync />
        <NetworkNotice />
        <EarlyInput />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(orgJsonLd) }} />
      </body>
    </html>
  );
}
