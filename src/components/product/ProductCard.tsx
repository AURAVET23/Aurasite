"use client";
/* eslint-disable @next/next/no-img-element */
import { asset } from "@/lib/config";
import { useState } from "react";
import Link from "@/components/ui/Link";
import { Heart, Plus, Scale, Stethoscope } from "lucide-react";
import type { ShopCard } from "@/lib/catalog";
import { cardNow } from "@/lib/availability";
import { formatPrice } from "@/lib/format";
import { PriceRange } from "@/components/ui/Price";
import { useCart } from "@/store/cart";
import { usePrefs } from "@/store/prefs";
import { useHydrated } from "@/lib/hooks";
import { flyToCart } from "@/lib/fly";
import { track } from "@/lib/analytics";
import { useLive } from "@/lib/live";
import { ProductName } from "./ProductName";
import { QuickPick } from "./QuickPick";

const img = (file: string | null) => (file ? asset(`/media/p/s/${file.replace(/\.[^.]+$/, "")}.webp`) : asset("/brand/photo-a-venir.webp"));
/** Les formats retenus par l'assistant, sans allonger la carte : les premiers en toutes lettres, puis le nombre des autres. */
function fitsText(labels: string[]): string {
  let n = 1;
  while (n < labels.length && labels.slice(0, n + 1).join(", ").length <= 48) n++;
  const rest = labels.length - n;
  return labels.slice(0, n).join(", ") + (rest ? ` et ${rest} autre${rest > 1 ? "s" : ""}` : "");
}

export function ProductCard({ p, priority = false, compact = false }: { p: ShopCard; priority?: boolean; compact?: boolean }) {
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
  const now = cardNow(p, useLive());
  const [picking, setPicking] = useState(false);
  // Un seul format convient : la carte l'ajoute directement, en le nommant.
  const only = p.fits?.length === 1 ? p.fits[0] : null;
  const single = p.singleSku ?? only?.s;

  return (
    <article className="group @container/carte relative flex h-full flex-col rounded-[var(--radius-card)] bg-white p-3 shadow-[var(--shadow-card)] transition duration-300 hover:-translate-y-1 hover:shadow-[var(--shadow-pop)] sm:p-4">
      {/* Le cœur en haut, la balance en bas : aux coins de la photo, que ni un sac (haut) ni une laisse (large) n'occupe. Sur une carte
          très étroite, la balance laisse la place au produit : elle reste dans les rayons et sur la fiche. */}
      <div className="relative">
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
          {/* Carte étroite : les pastilles passent en bas pour ne pas glisser sous le cœur, avec un mot plus court pour laisser sa place à la balance, même avant l'arrivée de la police. */}
          <div className="absolute bottom-2 left-2 flex flex-col items-start gap-1 @min-[13rem]:bottom-auto @min-[13rem]:top-2">
            {p.isVet && <span className="badge badge-vet whitespace-nowrap"><Stethoscope size={12} aria-hidden className="@max-[6.5rem]:hidden" /> <span className="@min-[13rem]:hidden">Vétérinaire</span><span className="hidden @min-[13rem]:inline">Gamme vétérinaire</span></span>}
            {now.discount > 0 && <span className="badge bg-coral-500 font-bold text-navy-950">− {now.discount} %</span>}
            {now.off && <span className="badge badge-mute">{now.off}</span>}
          </div>
        </div>
        <button
          type="button"
          onClick={() => { toggleFav(p.id); if (!fav) track("add_to_wishlist", { item_id: p.id }); }}
          aria-pressed={fav}
          aria-label={fav ? `Retirer ${p.name} des favoris` : `Ajouter ${p.name} aux favoris`}
          className="tap absolute right-2 top-2 z-10 grid h-9 w-9 place-items-center rounded-full bg-white text-navy-700 shadow-sm ring-1 ring-navy-100 transition hover:text-coral-600"
        >
          <Heart size={18} className={fav ? "animate-pop fill-coral-500 text-coral-500" : ""} aria-hidden />
        </button>
        <button
          type="button"
          onClick={() => toggleCompare(p.id)}
          aria-pressed={comparing}
          aria-label={comparing ? `Retirer ${p.name} du comparateur` : `Comparer ${p.name}`}
          title={comparing ? "Retirer du comparateur" : "Comparer"}
          className={`absolute bottom-2 right-2 z-10 hidden h-9 w-9 place-items-center rounded-full shadow-sm ring-1 transition sm:@min-[12rem]/carte:grid ${comparing ? "bg-navy-900 text-white ring-navy-900" : "bg-white text-navy-700 ring-navy-100 hover:text-navy-900"}`}
        >
          <Scale size={17} aria-hidden />
        </button>
      </div>

      <div className="mt-3 flex flex-1 flex-col">
        {p.brand && <p className="text-xs font-semibold text-navy-500">{p.brand}</p>}
        <h3 className={`mt-0.5 font-sans font-medium leading-snug tracking-normal text-navy-900 ${compact ? "text-sm" : "text-[0.9375rem]"} line-clamp-6`}>
          <Link href={href} className="after:absolute after:inset-0 after:rounded-[var(--radius-card)]">
            <ProductName name={p.name} brand={p.brand} />
          </Link>
        </h3>
        {p.fits ? <p className="mt-1 text-xs text-navy-600"><strong className="font-semibold text-navy-900">Convient :</strong> {fitsText(p.fits.map((f) => f.l))}</p>
          : p.variantCount > 1 && <p className="mt-1 text-xs text-navy-500">{now.off ? `${p.variantCount} choix` : `${now.choices} choix disponible${now.choices > 1 ? "s" : ""}`}</p>}

        {/* Sur une carte étroite, le bouton passe sous le prix plutôt que de le recouvrir, et « À partir de » passe au-dessus du montant plutôt que de le pousser hors de la carte. */}
        <div className="mt-auto flex flex-wrap items-end justify-between gap-x-2 gap-y-2 pt-3">
          <div className="min-w-0">
            <PriceRange min={now.min} max={now.max} />
            {now.discount > 0 && now.compareAt && <p className="text-xs text-navy-500 line-through">{formatPrice(now.compareAt)}</p>}
            {now.unit != null && (
              <p className="text-xs text-navy-500">
                {(p.fits?.length ?? p.variantCount) > 1 ? "dès " : ""}
                {formatPrice(now.unit)}/{p.unitLabel}
              </p>
            )}
          </div>
          {now.off ? null : single ? (
            <button
              type="button"
              onClick={(e) => { add(single); flyToCart(e.currentTarget.closest("article"), single); track("add_to_cart", { item_id: single, value: now.min / 1000 }); }}
              aria-label={`Ajouter ${p.name}${only ? `, ${only.l},` : ""} au panier`}
              className="relative z-10 ml-auto grid h-11 w-11 shrink-0 place-items-center rounded-full bg-coral-500 text-navy-950 transition hover:bg-coral-400 active:scale-95"
            >
              <Plus size={22} strokeWidth={2.5} aria-hidden />
            </button>
          ) : p.isVet ? (
            // Gamme vétérinaire : le choix se fait sur la fiche, où la recommandation du vétérinaire est confirmée.
            <Link href={href} aria-label={`Choisir un format : ${p.name}`} className="btn-pick relative z-10 ml-auto">Choisir</Link>
          ) : (
            <button type="button" onClick={() => setPicking(true)} aria-haspopup="dialog" aria-label={`Choisir un format : ${p.name}`} className="btn-pick relative z-10 ml-auto">
              Choisir
            </button>
          )}
        </div>
      </div>
      {picking && <QuickPick p={p} only={p.fits?.map((f) => f.s)} onClose={() => setPicking(false)} />}
    </article>
  );
}
