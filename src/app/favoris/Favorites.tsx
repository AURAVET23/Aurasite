"use client";
import { useEffect, useState } from "react";
import Link from "@/components/ui/Link";
import { Heart } from "lucide-react";
import { allCards, type SearchDoc } from "@/lib/search";
import { usePrefs } from "@/store/prefs";
import { useHydrated } from "@/lib/hooks";
import { ProductCard } from "@/components/product/ProductCard";

/** Les produits marqués d'un cœur. `inAccount` : affichage dans l'espace client (colonne plus étroite, sans marge de page). */
export function Favorites({ inAccount = false }: { inAccount?: boolean }) {
  const hydrated = useHydrated();
  const favorites = usePrefs((s) => s.favorites);
  const [all, setAll] = useState<SearchDoc[] | null>(null);
  useEffect(() => { allCards().then(setAll).catch(() => {}); }, []);
  const items = hydrated && all ? favorites.map((id) => all.find((c) => c.id === id)).filter(Boolean) as SearchDoc[] : null;

  return (
    <div className={inAccount ? "" : "container-page pb-8 pt-8"}>
      <h1 className="text-3xl font-extrabold">Mes favoris</h1>
      {items != null && items.length > 0 && <p className="mt-2 text-sm text-navy-600">{items.length} produit{items.length > 1 ? "s" : ""} mis de côté. Le cœur d'une carte retire le produit de la liste.</p>}
      {items == null ? (
        <div className="mt-8 h-72 animate-pulse rounded-[var(--radius-card)] bg-white" aria-busy="true" />
      ) : items.length === 0 ? (
        <div className="mt-8 flex max-w-xl flex-col items-start gap-4 rounded-[var(--radius-card)] bg-white p-8 shadow-[var(--shadow-card)]">
          <span className="grid h-14 w-14 place-items-center rounded-full bg-peach text-coral-700"><Heart size={26} aria-hidden /></span>
          <p className="font-display text-lg font-bold">Aucun favori pour le moment</p>
          <p className="text-navy-600">Touchez le cœur sur un produit pour le retrouver ici et le commander plus tard.</p>
          <div className="flex flex-wrap gap-3"><Link href="/chat/" className="btn btn-primary">Rayon chat</Link><Link href="/chien/" className="btn btn-outline">Rayon chien</Link></div>
        </div>
      ) : (
        <ul className={`mt-6 grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 ${inAccount ? "xl:grid-cols-4" : "xl:grid-cols-5"}`}>
          {items.map((p) => <li key={p.id}><ProductCard p={p} /></li>)}
        </ul>
      )}
    </div>
  );
}
