"use client";
/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { Heart, Plus, Stethoscope } from "lucide-react";
import type { ProductCardData } from "@/lib/types";
import { formatPrice } from "@/lib/format";
import { PriceRange } from "@/components/ui/Price";
import { useCart } from "@/store/cart";
import { usePrefs } from "@/store/prefs";
import { useHydrated } from "@/lib/hooks";
import { track } from "@/lib/analytics";

const img = (file: string | null) => (file ? `/media/p/s/${file.replace(/\.[^.]+$/, "")}.webp` : "/brand/photo-a-venir.webp");

export function ProductCard({ p, priority = false, compact = false }: { p: ProductCardData; priority?: boolean; compact?: boolean }) {
  const add = useCart((s) => s.add);
  const hydrated = useHydrated();
  const isFav = usePrefs((s) => s.favorites.includes(p.id));
  const toggleFav = usePrefs((s) => s.toggleFavorite);
  const fav = hydrated && isFav;
  const href = `/p/${p.slug}/`;

  return (
    <article className="group relative flex h-full flex-col rounded-[var(--radius-card)] bg-white p-3 shadow-[var(--shadow-card)] transition-shadow duration-200 hover:shadow-[var(--shadow-pop)] sm:p-4">
      <div className="relative aspect-square overflow-hidden rounded-2xl bg-white">
        <img
          src={img(p.image)}
          alt={p.alt || p.name}
          width={420}
          height={420}
          loading={priority ? "eager" : "lazy"}
          decoding="async"
          className="h-full w-full object-contain p-2 transition-transform duration-300 group-hover:scale-[1.04]"
        />
        {p.isVet && (
          <span className="badge badge-vet absolute left-0 top-0">
            <Stethoscope size={12} aria-hidden /> Gamme vétérinaire
          </span>
        )}
      </div>
      <button
        type="button"
        onClick={() => { toggleFav(p.id); if (!fav) track("add_to_wishlist", { item_id: p.id }); }}
        aria-pressed={fav}
        aria-label={fav ? `Retirer ${p.name} des favoris` : `Ajouter ${p.name} aux favoris`}
        className="absolute right-3 top-3 z-10 grid h-9 w-9 place-items-center rounded-full bg-white/90 text-navy-700 shadow-sm ring-1 ring-navy-100 transition hover:text-coral-600 sm:right-4 sm:top-4"
      >
        <Heart size={18} className={fav ? "animate-pop fill-coral-500 text-coral-500" : ""} aria-hidden />
      </button>

      <div className="mt-3 flex flex-1 flex-col">
        {p.brand && <p className="text-xs font-semibold text-navy-500">{p.brand}</p>}
        <h3 className={`mt-0.5 font-sans font-medium leading-snug tracking-normal text-navy-900 ${compact ? "text-sm" : "text-[0.9375rem]"} line-clamp-2`}>
          <Link href={href} className="after:absolute after:inset-0 after:rounded-[var(--radius-card)]">
            {p.name}
          </Link>
        </h3>
        {p.variantCount > 1 && <p className="mt-1 text-xs text-navy-500">{p.variantCount} choix disponibles</p>}

        <div className="mt-auto flex items-end justify-between gap-2 pt-3">
          <div className="min-w-0">
            <PriceRange min={p.priceMin} max={p.priceMax} />
            {p.unitPriceMin != null && (
              <p className="text-xs text-navy-500">
                {p.variantCount > 1 ? "dès " : ""}
                {formatPrice(p.unitPriceMin)}/{p.unitLabel}
              </p>
            )}
          </div>
          {p.singleSku ? (
            <button
              type="button"
              onClick={() => { add(p.singleSku!); track("add_to_cart", { item_id: p.singleSku, value: p.priceMin / 1000 }); }}
              aria-label={`Ajouter ${p.name} au panier`}
              className="relative z-10 grid h-11 w-11 shrink-0 place-items-center rounded-full bg-coral-500 text-navy-950 transition hover:bg-coral-400 active:scale-95"
            >
              <Plus size={22} strokeWidth={2.5} aria-hidden />
            </button>
          ) : (
            <span aria-hidden className="relative shrink-0 rounded-full px-3 py-2 text-xs font-bold text-navy-900 ring-1.5 ring-navy-200 transition group-hover:bg-navy-900 group-hover:text-white group-hover:ring-navy-900" style={{ boxShadow: "inset 0 0 0 1.5px var(--color-navy-200)" }}>
              Choisir
            </span>
          )}
        </div>
      </div>
    </article>
  );
}
