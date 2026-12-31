"use client";
/* eslint-disable @next/next/no-img-element */
import { asset } from "@/lib/config";
import { useEffect, useRef } from "react";
import Link from "@/components/ui/Link";
import { usePathname } from "next/navigation";
import { Minus, Plus, ShoppingBag, Trash2, X } from "lucide-react";
import { MAX_QTY, useCart } from "@/store/cart";
import { usePrefs } from "@/store/prefs";
import { useHydrated, useLockBody, useVariants } from "@/lib/hooks";
import { computeCart } from "@/lib/cart-math";
import { loadLive } from "@/lib/live";
import { shownSubtotal } from "@/lib/use-quote";
import { formatPrice } from "@/lib/format";
import { Price } from "@/components/ui/Price";
import { useDialogFocus } from "@/components/layout/useDialogFocus";

export const thumb = (file: string | null) => (file ? asset(`/media/p/s/${file.replace(/\.[^.]+$/, "")}.webp`) : asset("/brand/photo-a-venir.webp"));

const PREFS_KEY = "aura-prefs";

/** max : plafond propre à l'article (quantité que le fournisseur peut livrer), en plus de la limite générale. */
export function QtyStepper({ value, onChange, label, small = false, max = null }: { value: number; onChange: (n: number) => void; label: string; small?: boolean; max?: number | null }) {
  const b = `grid place-items-center rounded-full text-navy-900 transition hover:bg-navy-50 disabled:opacity-35 ${small ? "h-10 w-10" : "h-11 w-11"}`;
  return (
    <div className="inline-flex items-center rounded-full bg-white shadow-[inset_0_0_0_1.5px_var(--color-navy-200)]" role="group" aria-label={`Quantité : ${label}`}>
      <button type="button" className={b} onClick={() => onChange(value - 1)} aria-label="Diminuer la quantité" disabled={value <= 1}><Minus size={16} aria-hidden /></button>
      <span className={`min-w-7 text-center font-bold tabular-nums ${small ? "text-sm" : ""}`} aria-live="polite">{value}</span>
      <button type="button" className={b} onClick={() => onChange(value + 1)} aria-label="Augmenter la quantité" disabled={value >= Math.min(MAX_QTY, max ?? MAX_QTY)}><Plus size={16} aria-hidden /></button>
    </div>
  );
}

export function CartDrawer() {
  const pathname = usePathname();
  const hydrated = useHydrated();
  const { lines, open, setOpen, setQty, remove, dropUnknown } = useCart();
  const index = useVariants(hydrated && lines.length > 0);
  // Sur le panier et la commande, le tiroir n'existe pas : il ne doit ni s'ouvrir ni bloquer le défilement de la page.
  const hidden = pathname.startsWith("/panier") || pathname.startsWith("/commande");
  const panel = useRef<HTMLDivElement>(null);
  useLockBody(open && !hidden);
  useDialogFocus(open && !hidden, panel);
  useEffect(() => { if (open) loadLive(); }, [open]);   // page restée ouverte longtemps : prix et disponibilités du moment
  useEffect(() => { setOpen(false); }, [pathname, setOpen]);
  useEffect(() => { if (open && hidden) setOpen(false); }, [open, hidden, setOpen]);
  // Un article d'un ancien panier qui n'existe plus au catalogue serait compté sans pouvoir être retiré.
  useEffect(() => { if (index) dropUnknown((sku) => sku in index); }, [index, lines, dropUnknown]);
  // Deux onglets ouverts : le panier et les favoris restent les mêmes dans les deux.
  useEffect(() => {
    const sync = (e: StorageEvent) => { if (e.key === "aura-cart") useCart.persist?.rehydrate(); if (e.key === PREFS_KEY) usePrefs.persist?.rehydrate(); };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, setOpen]);
  if (!open || hidden) return null;
  const totals = index ? computeCart(lines, index) : null, subtotal = totals && shownSubtotal(null, totals);

  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="Votre panier">
      <button className="absolute inset-0 bg-navy-950/50" aria-label="Fermer le panier" onClick={() => setOpen(false)} style={{ animation: "fade-in 0.2s" }} />
      <div ref={panel} data-cart-panel className="absolute inset-y-0 right-0 flex w-full max-w-md flex-col bg-cream shadow-[var(--shadow-pop)]" style={{ animation: "drawer-in 0.28s var(--ease-out-soft)" }}>
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <h2 className="text-xl font-extrabold">Votre panier{totals && totals.count > 0 ? ` (${totals.count})` : ""}</h2>
          <button className="grid h-10 w-10 place-items-center rounded-full hover:bg-navy-50" aria-label="Fermer le panier" onClick={() => setOpen(false)}><X size={22} aria-hidden /></button>
        </div>

        {lines.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 px-8 text-center">
            <span className="grid h-20 w-20 place-items-center rounded-full bg-peach text-coral-700"><ShoppingBag size={32} aria-hidden /></span>
            <p className="font-display text-lg font-bold">Votre panier est vide</p>
            <p className="text-sm text-navy-600">Parcourez les rayons chat et chien pour trouver ce qu'il faut à votre compagnon.</p>
            <Link href="/chat/" className="btn btn-primary">Voir le rayon chat</Link>
            <Link href="/chien/" className="btn btn-outline">Voir le rayon chien</Link>
          </div>
        ) : (
          <>
            <ul className="flex-1 space-y-3 overflow-y-auto px-4 py-4" aria-busy={!totals}>
              {!totals && lines.map((l) => (
                <li key={l.sku} data-cart-line={l.sku} className="flex gap-3 rounded-2xl bg-white p-3 shadow-[var(--shadow-card)]" aria-hidden>
                  <span className="h-[4.75rem] w-[4.75rem] shrink-0 animate-pulse rounded-xl bg-navy-100" />
                  <span className="flex-1 space-y-2 py-1">
                    <span className="block h-4 w-4/5 animate-pulse rounded bg-navy-100" />
                    <span className="block h-3 w-2/5 animate-pulse rounded bg-navy-100" />
                    <span className="block h-7 w-24 animate-pulse rounded bg-navy-100" />
                  </span>
                </li>
              ))}
              {totals?.lines.map((l) => (
                <li key={l.sku} data-cart-line={l.sku} className="flex gap-3 rounded-2xl bg-white p-3 shadow-[var(--shadow-card)]">
                  <Link href={`/p/${l.entry.s}/`} className="shrink-0"><img src={thumb(l.entry.i)} alt="" width={76} height={76} className="h-[4.75rem] w-[4.75rem] rounded-xl object-contain" /></Link>
                  <div className="min-w-0 flex-1">
                    <Link href={`/p/${l.entry.s}/`} className="line-clamp-2 text-sm font-medium leading-snug text-navy-900 hover:underline">{l.entry.n}</Link>
                    {l.entry.l !== "Format unique" && <p className="mt-0.5 text-xs text-navy-500">{l.entry.l}</p>}
                    {l.entry.o && <p className="mt-0.5 text-xs text-navy-500">Photo d'un autre modèle de la gamme.</p>}
                    {l.entry.off && <p className="mt-1 text-xs font-semibold text-coral-700" role="alert">Cet article n'est plus disponible : retirez-le pour pouvoir commander.</p>}
                    {!l.entry.off && l.entry.q != null && l.qty > l.entry.q && <p className="mt-1 text-xs font-semibold text-coral-700" role="alert">{l.entry.q} disponible{l.entry.q > 1 ? "s" : ""} pour le moment : réduisez la quantité.</p>}
                    <div className="mt-2 flex items-center justify-between gap-2">
                      <QtyStepper small value={l.qty} onChange={(n) => setQty(l.sku, n)} label={l.entry.n} max={l.entry.q} />
                      <Price value={l.total} size="sm" />
                    </div>
                  </div>
                  <button className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-navy-500 hover:bg-coral-50 hover:text-coral-700" onClick={() => remove(l.sku)} aria-label={`Retirer ${l.entry.n} du panier`}><Trash2 size={16} aria-hidden /></button>
                </li>
              ))}
            </ul>
            <div className="border-t border-line bg-white px-5 pb-6 pt-4">
              <div className="flex items-baseline justify-between">
                <span className="text-sm font-semibold text-navy-700">Sous-total</span>
                {subtotal != null ? <Price value={subtotal} size="lg" /> : <span className="h-7 w-24 animate-pulse rounded bg-navy-100" />}
              </div>
              <p className="mt-1 text-xs text-navy-500">Livraison calculée à l'étape suivante. Retrait gratuit à la clinique vétérinaire AURA. Paiement à la livraison.</p>
              <Link href="/commande/" className="btn btn-primary btn-lg btn-block mt-4 flex-wrap gap-x-1.5 gap-y-0 whitespace-normal px-4 text-center max-[359px]:text-base"><span>Passer la commande</span>{subtotal != null && <span className="whitespace-nowrap">· {formatPrice(subtotal)}</span>}</Link>
              <Link href="/panier/" className="btn btn-ghost btn-block mt-2">Voir le panier en détail</Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
