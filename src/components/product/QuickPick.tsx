"use client";
/* eslint-disable @next/next/no-img-element */
import { useEffect, useMemo, useRef } from "react";
import { createPortal } from "react-dom";
import Link from "@/components/ui/Link";
import { Plus, X } from "lucide-react";
import type { ProductCardData } from "@/lib/types";
import { asset } from "@/lib/config";
import { formatPrice } from "@/lib/format";
import { Price } from "@/components/ui/Price";
import { useCart } from "@/store/cart";
import { useLockBody, useVariants } from "@/lib/hooks";
import { useLive } from "@/lib/live";
import { offLabel } from "@/lib/availability";
import { track } from "@/lib/analytics";
import { flyToCart } from "@/lib/fly";
import { ProductName } from "./ProductName";

const thumb = (file: string | null) => (file ? asset(`/media/p/s/${file.replace(/\.[^.]+$/, "")}.webp`) : asset("/brand/photo-a-venir.webp"));

/** Choix rapide du format depuis une carte produit : la liste des formats avec leur prix, un appui ajoute au panier.
 *  Volet en bas de l'écran sur téléphone, fenêtre centrée sur ordinateur. */
export function QuickPick({ p, only, onClose, onPick }: {
  p: Pick<ProductCardData, "slug" | "name" | "brand" | "image">;
  /** Suggestion de l'assistant : seuls ces formats conviennent à l'animal. */
  only?: string[];
  onClose: () => void;
  /** Sur la fiche produit : la fiche ajoute elle-même au panier (quantité choisie, format mémorisé). */
  onPick?: (sku: string) => void;
}) {
  const add = useCart((s) => s.add);
  const index = useVariants(true);
  const live = useLive();
  const closeRef = useRef<HTMLButtonElement>(null);
  useLockBody(true);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("keydown", onKey); previous?.focus?.(); };
  }, [onClose]);
  // Même ordre que sur la fiche : ce qu'on peut commander d'abord, puis du plus petit au plus grand quand tous les poids sont connus.
  const variants = useMemo(() => {
    if (!index) return null;
    const list = Object.entries(index).filter(([sku, e]) => e.s === p.slug && (!only || only.includes(sku))), weighed = list.every(([, e]) => e.w != null);
    return list.sort(([, a], [, b]) => Number(!!a.off) - Number(!!b.off) || (weighed ? a.w! - b.w! : 0));
  }, [index, p.slug, only]);
  const href = `/p/${p.slug}/`;
  const pick = (sku: string, price: number, from: Element) => {
    if (onPick) onPick(sku);
    else { add(sku); flyToCart(from, sku); track("add_to_cart", { item_id: sku, item_name: p.name, value: price / 1000, currency: "TND" }); }
    onClose();
  };

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label={`Choisir un format : ${p.name}`}>
      <button className="absolute inset-0 bg-navy-950/50" aria-label="Fermer le choix du format" onClick={onClose} style={{ animation: "fade-in 0.2s" }} />
      <div className="relative flex max-h-[85dvh] w-full flex-col rounded-t-3xl bg-cream shadow-[var(--shadow-pop)] sm:max-w-md sm:rounded-3xl" style={{ animation: "sheet-in 0.26s var(--ease-out-soft)" }}>
        <div className="flex items-start gap-3 border-b border-line px-5 py-4">
          <img src={thumb(p.image)} alt="" width={56} height={56} className="h-14 w-14 shrink-0 rounded-xl bg-white object-contain p-1" />
          <div className="min-w-0 flex-1">
            {p.brand && <p className="text-xs font-semibold text-navy-500">{p.brand}</p>}
            <h2 className="font-sans text-[0.9375rem] font-semibold leading-snug tracking-normal text-navy-900"><ProductName name={p.name} brand={p.brand} /></h2>
          </div>
          <button ref={closeRef} className="grid h-10 w-10 shrink-0 place-items-center rounded-full hover:bg-navy-50" aria-label="Fermer le choix du format" onClick={onClose}><X size={22} aria-hidden /></button>
        </div>
        <p className="px-5 pt-3 text-sm font-semibold text-navy-900">Quel format ?{only && <span className="block font-normal text-navy-600">Seuls ceux qui conviennent à votre animal sont montrés.</span>}</p>
        <ul className="flex-1 space-y-2 overflow-y-auto px-4 py-3" aria-busy={!variants}>
          {!variants && [0, 1, 2].map((i) => <li key={i} className="h-16 animate-pulse rounded-2xl bg-white" aria-hidden />)}
          {variants?.map(([sku, e]) => {
            const off = live && offLabel([live.bySku[sku]?.a ?? "discontinued"]);
            return (
              <li key={sku}>
                <button
                  type="button"
                  disabled={!!off}
                  onClick={(ev) => pick(sku, e.p, ev.currentTarget)}
                  aria-label={off ? `${e.l} : ${off.toLowerCase()}` : `Ajouter au panier : ${e.l}, ${formatPrice(e.p)}`}
                  className="flex min-h-16 w-full items-center gap-3 rounded-2xl bg-white p-2.5 text-left text-navy-900 shadow-[var(--shadow-card)] transition hover:shadow-[var(--shadow-pop)] disabled:bg-navy-50 disabled:text-navy-600 disabled:shadow-none"
                >
                  <img src={thumb(e.i)} alt="" width={48} height={48} loading="lazy" className={`h-12 w-12 shrink-0 rounded-lg object-contain ${off ? "opacity-55 mix-blend-multiply" : ""}`} />
                  <span className="min-w-0 flex-1 text-sm font-medium leading-snug">{e.l}</span>
                  <span className="shrink-0 text-right">
                    {off ? <span className="text-xs font-semibold">{off}</span> : <Price value={e.p} size="sm" />}
                    {!off && e.c != null && e.c > e.p && <span className="block text-xs text-navy-500 line-through">{formatPrice(e.c)}</span>}
                  </span>
                  {!off && <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-coral-500 text-navy-950" aria-hidden><Plus size={18} strokeWidth={2.5} /></span>}
                </button>
              </li>
            );
          })}
          {variants?.length === 0 && <li className="rounded-2xl bg-white p-4 text-sm text-navy-600">Les formats de ce produit ne sont pas disponibles pour le moment.</li>}
        </ul>
        <div className="border-t border-line px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
          {onPick ? <button type="button" className="btn btn-outline btn-block" onClick={onClose}>Revenir à la fiche</button>
            : <Link href={href} className="btn btn-outline btn-block" onClick={onClose}>Voir la fiche complète</Link>}
        </div>
      </div>
    </div>,
    document.body,
  );
}
