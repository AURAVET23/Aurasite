"use client";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "@/components/ui/Link";
import { usePathname } from "next/navigation";
import { Banknote, ChevronDown, ChevronRight, Heart, MapPin, Menu, MessageCircle, Percent, ShoppingBag, Stethoscope, Truck, User, X } from "lucide-react";
import { useLive } from "@/lib/live";
import type { NavNode } from "@/lib/nav";
import { whatsappLink } from "@/lib/config";
import { useCart } from "@/store/cart";
import { usePrefs } from "@/store/prefs";
import { useHydrated, useLockBody } from "@/lib/hooks";
import { Logo } from "@/components/ui/Logo";
import { SitePhoto } from "@/components/ui/SitePhoto";
import { SearchBox } from "./SearchBox";
import { useDialogFocus } from "./useDialogFocus";

const EXTRA = [
  { name: "Marques", href: "/marques/" },
  { name: "Guides", href: "/guides/" },
  { name: "La clinique", href: "/clinique/" },
];

export function Header({ nav }: { nav: NavNode[] }) {
  const pathname = usePathname();
  const hydrated = useHydrated();
  const count = useCart((s) => s.lines.reduce((n, l) => n + l.qty, 0));
  const openCart = useCart((s) => s.setOpen);
  const favCount = usePrefs((s) => s.favorites.length);
  const [mega, setMega] = useState<string | null>(null);
  const [drawer, setDrawer] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wa = whatsappLink("Bonjour AURA PET SHOP, j'ai besoin d'un conseil.");
  const hasPromos = (useLive()?.promoRefs.length ?? 0) > 0;
  const panel = useRef<HTMLDivElement>(null);
  useLockBody(drawer);
  useDialogFocus(drawer, panel);

  useEffect(() => { setMega(null); setDrawer(false); }, [pathname]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setMega(null); setDrawer(false); } };
    window.addEventListener("keydown", onKey);
    const onOpen = () => setDrawer(true);
    window.addEventListener("aura:open-menu", onOpen);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("aura:open-menu", onOpen); };
  }, []);

  // Ouvert par le survol, le menu ne doit pas se refermer au premier clic : ce clic le « fixe », le suivant le referme.
  const byHover = useRef(false);
  const hoverOpen = (path: string) => { if (closeTimer.current) clearTimeout(closeTimer.current); if (mega !== path) byHover.current = true; setMega(path); };
  const clickMenu = (path: string) => { if (mega === path && !byHover.current) setMega(null); else setMega(path); byHover.current = false; };
  // Sur le panier et la commande, le tiroir n'existe pas : l'icône mène au panier.
  const onCart = pathname.startsWith("/panier"), onCheckout = pathname.startsWith("/commande");
  const hoverClose = () => { closeTimer.current = setTimeout(() => setMega(null), 140); };
  const current = nav.find((n) => n.path === mega);

  return (
    <header className="sticky -top-9 z-40 bg-cream/95 backdrop-blur supports-[backdrop-filter]:bg-cream/90 lg:top-0 [@media(max-height:480px)]:relative [@media(max-height:480px)]:top-0">
      {/* Barre d'annonce : uniquement des informations vraies et utiles */}
      <div className="bg-navy-900 text-white">
        <ul className="container-page flex h-9 items-center justify-center gap-x-8 overflow-hidden text-[0.8125rem] font-medium">
          <li className="flex items-center gap-2 whitespace-nowrap"><Truck size={15} aria-hidden /> Livraison partout en Tunisie</li>
          <li className="hidden items-center gap-2 whitespace-nowrap sm:flex"><Banknote size={15} aria-hidden /> Paiement à la livraison</li>
          <li className="hidden items-center gap-2 whitespace-nowrap md:flex"><MapPin size={15} aria-hidden /> Retrait gratuit à la clinique vétérinaire AURA</li>
        </ul>
      </div>

      <div className="container-page flex items-center gap-3 py-3 lg:gap-8">
        <button type="button" className="grid h-11 w-11 place-items-center rounded-full text-navy-900 hover:bg-navy-50 lg:hidden" aria-label="Ouvrir le menu des rayons" onClick={() => setDrawer(true)}>
          <Menu size={24} aria-hidden />
        </button>
        <Link href="/" aria-label="AURA PET SHOP — accueil" className="shrink-0">
          <Logo className="h-10 w-auto sm:h-12" />
        </Link>
        <SearchBox className="hidden flex-1 lg:block lg:max-w-2xl" />
        <nav aria-label="Compte et panier" className="ml-auto flex items-center gap-1">
          {wa && (
            <a href={wa} target="_blank" rel="noopener" className="hidden h-11 items-center gap-2 rounded-full px-3 text-sm font-semibold text-navy-900 hover:bg-navy-50 xl:flex" onClick={() => window.dataLayer?.push({ event: "whatsapp_click", location: "header" })}>
              <MessageCircle size={20} aria-hidden /> Besoin d'aide ?
            </a>
          )}
          <Link href="/compte/" className="hidden h-11 items-center gap-2 rounded-full px-3 text-sm font-semibold text-navy-900 hover:bg-navy-50 sm:flex">
            <User size={21} aria-hidden /> <span className="hidden md:inline">Compte</span>
          </Link>
          <Link href="/favoris/" className="relative hidden h-11 items-center gap-2 rounded-full px-3 text-sm font-semibold text-navy-900 hover:bg-navy-50 sm:flex" aria-label={`Favoris${hydrated && favCount ? ` (${favCount})` : ""}`}>
            <Heart size={21} aria-hidden /> <span className="hidden md:inline">Favoris</span>
            {hydrated && favCount > 0 && <span className="absolute left-6 top-1 grid h-[1.125rem] min-w-[1.125rem] place-items-center rounded-full bg-navy-900 px-1 text-[0.6875rem] font-bold text-white">{favCount}</span>}
          </Link>
          {onCart || onCheckout ? (
            <Link href="/panier/" data-cart-target aria-current={onCart ? "page" : undefined} className="relative flex h-11 items-center gap-2 rounded-full bg-navy-900 pl-4 pr-5 text-sm font-bold text-white transition hover:bg-navy-700" aria-label={`Voir le panier${hydrated && count ? `, ${count} article${count > 1 ? "s" : ""}` : ""}`}>
            <ShoppingBag size={20} aria-hidden />
            <span className="hidden sm:inline">Panier</span>
            {hydrated && count > 0 && <span key={count} className="animate-pop grid h-5 min-w-5 place-items-center rounded-full bg-coral-500 px-1 text-xs font-extrabold text-navy-950">{count}</span>}
            </Link>
          ) : (
          <button type="button" data-cart-target onClick={() => openCart(true)} className="relative flex h-11 items-center gap-2 rounded-full bg-navy-900 pl-4 pr-5 text-sm font-bold text-white transition hover:bg-navy-700" aria-label={`Ouvrir le panier${hydrated && count ? `, ${count} article${count > 1 ? "s" : ""}` : ""}`}>
            <ShoppingBag size={20} aria-hidden />
            <span className="hidden sm:inline">Panier</span>
            {hydrated && count > 0 && <span key={count} className="animate-pop grid h-5 min-w-5 place-items-center rounded-full bg-coral-500 px-1 text-xs font-extrabold text-navy-950">{count}</span>}
          </button>
          )}
        </nav>
      </div>

      <div className="container-page pb-3 lg:hidden">
        <SearchBox />
      </div>

      {/* Navigation principale (ordinateur) */}
      <div className="relative hidden border-y border-line bg-white lg:block" onMouseLeave={hoverClose}>
        <nav aria-label="Rayons" className="container-page flex items-center gap-0.5 min-[1400px]:gap-1">
          {nav.map((n) => (
            <div key={n.path} onMouseEnter={() => hoverOpen(n.path)}>
              <button
                type="button"
                aria-expanded={mega === n.path}
                aria-controls="mega-panel"
                onClick={() => clickMenu(n.path)}
                className={`flex h-12 items-center gap-1.5 whitespace-nowrap border-b-[3px] px-2 font-display text-sm font-bold xl:px-3 min-[1400px]:px-3.5 min-[1400px]:text-[0.9375rem] transition ${mega === n.path || pathname.startsWith(n.href) ? "border-coral-500 text-navy-900" : "border-transparent text-navy-800 hover:text-navy-900"}`}
              >
                {n.name} <ChevronDown size={15} aria-hidden className={`transition-transform ${mega === n.path ? "rotate-180" : ""}`} />
              </button>
            </div>
          ))}
          <Link href="/nutrition-veterinaire/" onMouseEnter={() => setMega(null)} className={`flex h-12 items-center gap-1.5 whitespace-nowrap border-b-[3px] px-2 font-display text-sm font-bold xl:px-3 min-[1400px]:px-3.5 min-[1400px]:text-[0.9375rem] ${pathname.startsWith("/nutrition-veterinaire") ? "border-coral-500" : "border-transparent"} text-navy-800 hover:text-navy-900`}>
            <Stethoscope size={16} aria-hidden className="text-coral-600" /> Nutrition vétérinaire
          </Link>
          {hasPromos && (
            <Link href="/promotions/" onMouseEnter={() => setMega(null)} className={`flex h-12 items-center gap-1.5 whitespace-nowrap border-b-[3px] px-2 font-display text-sm font-bold xl:px-3 min-[1400px]:px-3.5 min-[1400px]:text-[0.9375rem] text-coral-700 ${pathname.startsWith("/promotions") ? "border-coral-500" : "border-transparent"}`}>
              <Percent size={16} aria-hidden /> Promotions
            </Link>
          )}
          <span className="mx-1 h-5 w-px shrink-0 bg-line xl:mx-2" aria-hidden />
          {EXTRA.map((e) => (
            <Link key={e.href} href={e.href} onMouseEnter={() => setMega(null)} className={`h-12 items-center whitespace-nowrap border-b-[3px] px-2 text-sm font-semibold text-navy-700 hover:text-navy-900 xl:px-3 min-[1400px]:px-3.5 min-[1400px]:text-[0.9375rem] ${e.href === "/clinique/" ? "flex" : "hidden xl:flex"} ${pathname.startsWith(e.href) ? "border-coral-500" : "border-transparent"}`}>
              {e.name}
            </Link>
          ))}
        </nav>

        {current && (
          <div id="mega-panel" className="absolute inset-x-0 top-full z-40 border-t border-line bg-white shadow-[var(--shadow-pop)]" onMouseEnter={() => hoverOpen(current.path)} style={{ animation: "fade-in 0.15s ease-out" }}>
            <div className="container-page grid grid-cols-[1fr_17rem] gap-10 py-8">
              <div className="columns-3 gap-10 xl:columns-4">
                {current.children.map((c) => (
                  <div key={c.path} className="mb-5 break-inside-avoid">
                    <Link href={c.href} className="font-display text-[0.9375rem] font-bold text-navy-900 hover:text-coral-700">{c.name}</Link>
                    {c.children.length > 0 && (
                      <ul className="mt-1.5 space-y-1">
                        {c.children.map((k) => (
                          <li key={k.path}><Link href={k.href} className="text-sm text-navy-600 hover:text-navy-900 hover:underline">{k.name}</Link></li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
              </div>
              <Link href={current.href} className={`group relative flex min-h-48 flex-col justify-between overflow-hidden rounded-[var(--radius-tile)] p-5 ${current.path === "chien" ? "bg-mist" : "bg-peach"}`}>
                <span className="font-display text-lg font-extrabold leading-tight text-navy-900">
                  {current.path === "chat" ? "Tout pour votre chat" : current.path === "chien" ? "Tout pour votre chien" : `Tout le rayon ${current.name}`}
                </span>
                <span className="inline-flex items-center gap-1 text-sm font-bold text-navy-900">{current.count > 1 ? `Voir les ${current.count} produits` : "Voir le produit"} <ChevronRight size={16} aria-hidden className="transition-transform group-hover:translate-x-1" /></span>
                {(current.path === "chat" || current.path === "chien") && (
                  <span className="arch absolute bottom-0 right-3 block h-32 w-24 !rounded-b-none">
                    <SitePhoto name={current.path === "chat" ? "chat-portrait" : "chien-portrait"} sizes="96px" className="object-[50%_60%] transition-transform duration-500 group-hover:scale-105" />
                  </span>
                )}
              </Link>
            </div>
          </div>
        )}
      </div>

      {/* Menu mobile. Rendu hors de l'en-tête : le flou d'arrière-plan de l'en-tête enfermerait un élément « fixed »
          dans sa propre hauteur, et le menu serait coupé au bout de deux rayons. */}
      {drawer && createPortal(
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Rayons">
          <button className="absolute inset-0 bg-navy-950/50" aria-label="Fermer le menu" onClick={() => setDrawer(false)} style={{ animation: "fade-in 0.2s" }} />
          <div ref={panel} className="absolute inset-y-0 left-0 flex w-[88%] max-w-sm flex-col bg-cream shadow-[var(--shadow-pop)]" style={{ animation: "drawer-left 0.25s var(--ease-out-soft)" }}>
            <div className="flex items-center justify-between px-4 py-3">
              <Logo className="h-10 w-auto" />
              <button className="grid h-11 w-11 place-items-center rounded-full hover:bg-navy-50" aria-label="Fermer le menu" onClick={() => setDrawer(false)}><X size={22} aria-hidden /></button>
            </div>
            <div className="flex-1 overflow-y-auto overscroll-contain px-2 pb-24">
              {nav.map((n) => (
                <details key={n.path} className="group border-b border-line" open={pathname.startsWith(n.href)}>
                  <summary className="flex cursor-pointer list-none items-center justify-between px-3 py-4 font-display text-lg font-extrabold text-navy-900 [&::-webkit-details-marker]:hidden">
                    {n.name} <ChevronDown size={20} aria-hidden className="transition-transform group-open:rotate-180" />
                  </summary>
                  <ul className="pb-3">
                    <li><Link href={n.href} className="block rounded-xl px-3 py-2.5 text-[0.9375rem] font-bold text-coral-700">Tout voir ({n.count})</Link></li>
                    {n.children.map((c) => (
                      <li key={c.path}>
                        <Link href={c.href} className="block rounded-xl px-3 py-2.5 text-[0.9375rem] font-medium text-navy-800 hover:bg-navy-50">{c.name}</Link>
                        {c.children.map((k) => (
                          <Link key={k.path} href={k.href} className="block rounded-xl py-2 pl-7 pr-3 text-sm text-navy-600 hover:bg-navy-50">{k.name}</Link>
                        ))}
                      </li>
                    ))}
                  </ul>
                </details>
              ))}
              <Link href="/nutrition-veterinaire/" className="flex items-center gap-2 border-b border-line px-3 py-4 font-display text-lg font-extrabold text-navy-900"><Stethoscope size={20} aria-hidden className="text-coral-600" /> Nutrition vétérinaire</Link>
              {hasPromos && <Link href="/promotions/" className="flex items-center gap-2 border-b border-line px-3 py-4 font-display text-lg font-extrabold text-coral-700"><Percent size={20} aria-hidden /> Promotions</Link>}
              {[...EXTRA, { name: "Mon compte", href: "/compte/" }, { name: "Suivre ma commande", href: "/suivi-commande/" }, { name: "Livraison et retrait", href: "/livraison/" }, { name: "Contact", href: "/contact/" }].map((e) => (
                <Link key={e.href} href={e.href} className="block px-3 py-3.5 text-[0.9375rem] font-semibold text-navy-800">{e.name}</Link>
              ))}
            </div>
          </div>
        </div>,
        document.body,
      )}
    </header>
  );
}
