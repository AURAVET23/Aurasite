"use client";
/* eslint-disable @next/next/no-img-element */
import { asset } from "@/lib/config";
import { useState } from "react";
import Link from "@/components/ui/Link";
import { Heart, Plus, Scale, Stethoscope } from "lucide-react";
import type { ProductCardData } from "@/lib/types";
import { formatPrice } from "@/lib/format";
import { PriceRange } from "@/components/ui/Price";
import { useCart } from "@/store/cart";
import { usePrefs } from "@/store/prefs";
import { useHydrated } from "@/lib/hooks";
import { flyToCart } from "@/lib/fly";
import { track } from "@/lib/analytics";
import { useLive } from "@/lib/live";
import { QuickPick } from "./QuickPick";

const img = (file: string | null) => (file ? asset(`/media/p/s/${file.replace(/\.[^.]+$/, "")}.webp`) : asset("/brand/photo-a-venir.webp"));

export function ProductCard({ p, priority = false, compact = false }: { p: ProductCardData; priority?: boolean; compact?: boolean }) {
  const add = useCart((s) => s.add);
  const hydrated = useHydrated();
  const isFav = usePrefs((s) => s.favorites.includes(p.id));
  const toggleFav = usePrefs((s) => s.toggleFavorite);
  const fav = hydrated && isFav;
  const inCompare = usePrefs((s) => s.compare.includes(p.id));
  const toggleCompare = usePrefs((s) => s.toggleCompare);
  const comparing = hydrated && inCompare;
  const href = `/p/${p.slug}/`;
  // Prix, promotion et disponibilité relus en direct quand la base est reliée
  const live = useLive();
  const lp = live?.byRef[p.id];
  const priceMin = lp?.min ?? p.priceMin;
  const priceMax = lp?.max ?? p.priceMax;
  const promo = !!lp && lp.discount > 0;
  const unavailable = !!live && (!lp || !lp.orderable); // absent de la base en direct = retiré de la vente
  const [picking, setPicking] = useState(false);

  return (
    <article className="group relative flex h-full flex-col rounded-[var(--radius-card)] bg-white p-3 shadow-[var(--shadow-card)] transition duration-300 hover:-translate-y-1 hover:shadow-[var(--shadow-pop)] sm:p-4">
      <div className="@container relative aspect-square overflow-hidden rounded-2xl bg-frame">
        <img
          src={img(p.image)}
          alt={p.alt || p.name}
          width={420}
          height={420}
          loading={priority ? "eager" : "lazy"}
          decoding="async"
          className="h-full w-full object-contain p-3 mix-blend-multiply transition-transform duration-500 group-hover:scale-[1.06]"
        />
        {/* Carte étroite (deux par ligne sur téléphone) : les pastilles passent en bas pour ne pas glisser sous le cœur. */}
        <div className="absolute bottom-2 left-2 flex flex-col items-start gap-1 @min-[13rem]:bottom-auto @min-[13rem]:top-2">
          {p.isVet && <span className="badge badge-vet whitespace-nowrap"><Stethoscope size={12} aria-hidden /> <span className="@min-[10rem]:hidden">Vétérinaire</span><span className="hidden @min-[10rem]:inline">Gamme vétérinaire</span></span>}
          {promo && <span className="badge bg-coral-500 font-bold text-navy-950">− {lp!.discount} %</span>}
          {unavailable && <span className="badge badge-mute">Indisponible</span>}
        </div>
      </div>
      <button
        type="button"
        onClick={() => { toggleFav(p.id); if (!fav) track("add_to_wishlist", { item_id: p.id }); }}
        aria-pressed={fav}
        aria-label={fav ? `Retirer ${p.name} des favoris` : `Ajouter ${p.name} aux favoris`}
        className="tap absolute right-5 top-5 z-10 grid h-9 w-9 place-items-center rounded-full bg-white text-navy-700 shadow-sm ring-1 ring-navy-100 transition hover:text-coral-600 sm:right-6 sm:top-6"
      >
        <Heart size={18} className={fav ? "animate-pop fill-coral-500 text-coral-500" : ""} aria-hidden />
      </button>
      <button
        type="button"
        onClick={() => toggleCompare(p.id)}
        aria-pressed={comparing}
        aria-label={comparing ? `Retirer ${p.name} du comparateur` : `Comparer ${p.name}`}
        title={comparing ? "Retirer du comparateur" : "Comparer"}
        className={`absolute right-5 top-16 z-10 hidden h-9 w-9 place-items-center rounded-full shadow-sm ring-1 transition sm:right-6 sm:top-[4.25rem] sm:grid ${comparing ? "bg-navy-900 text-white ring-navy-900" : "bg-white text-navy-700 ring-navy-100 hover:text-navy-900"}`}
      >
        <Scale size={17} aria-hidden />
      </button>

      <div className="mt-3 flex flex-1 flex-col">
        {p.brand && <p className="text-xs font-semibold text-navy-500">{p.brand}</p>}
        <h3 className={`mt-0.5 font-sans font-medium leading-snug tracking-normal text-navy-900 ${compact ? "text-sm" : "text-[0.9375rem]"} line-clamp-2`}>
          <Link href={href} className="after:absolute after:inset-0 after:rounded-[var(--radius-card)]">
            {p.name}
          </Link>
        </h3>
        {p.variantCount > 1 && <p className="mt-1 text-xs text-navy-500">{p.variantCount} choix disponibles</p>}

        {/* Sur une carte étroite, le bouton passe sous le prix plutôt que de le recouvrir. */}
        <div className="mt-auto flex flex-wrap items-end justify-between gap-x-2 gap-y-2 pt-3">
          <div className="shrink-0">
            <PriceRange min={priceMin} max={priceMax} />
            {promo && lp!.compareAt && <p className="text-xs text-navy-500 line-through">{formatPrice(lp!.compareAt)}</p>}
            {p.unitPriceMin != null && priceMin === p.priceMin && (
              <p className="text-xs text-navy-500">
                {p.variantCount > 1 ? "dès " : ""}
                {formatPrice(p.unitPriceMin)}/{p.unitLabel}
              </p>
            )}
          </div>
          {unavailable ? null : p.singleSku ? (
            <button
              type="button"
              onClick={(e) => { add(p.singleSku!); flyToCart(e.currentTarget.closest("article"), p.singleSku!); track("add_to_cart", { item_id: p.singleSku, value: priceMin / 1000 }); }}
              aria-label={`Ajouter ${p.name} au panier`}
              className="relative z-10 ml-auto grid h-11 w-11 shrink-0 place-items-center rounded-full bg-coral-500 text-navy-950 transition hover:bg-coral-400 active:scale-95"
            >
              <Plus size={22} strokeWidth={2.5} aria-hidden />
            </button>
          ) : p.isVet ? (
            // Gamme vétérinaire : le choix se fait sur la fiche, où la recommandation du vétérinaire est confirmée.
            <Link href={href} aria-label={`Choisir un format : ${p.name}`} className="btn-pick relative z-10 ml-auto">Choisir</Link>
          ) : (
            <button type="button" onClick={() => setPicking(true)} aria-haspopup="dialog" aria-label={`Choisir un format : ${p.name}`} className="btn-pick relative z-10 ml-auto">
              Choisir
            </button>
          )}
        </div>
      </div>
      {picking && <QuickPick p={p} onClose={() => setPicking(false)} />}
    </article>
  );
}
