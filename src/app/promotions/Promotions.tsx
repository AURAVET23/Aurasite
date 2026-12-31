"use client";
import { useEffect, useState } from "react";
import Link from "@/components/ui/Link";
import { Percent } from "lucide-react";
import { allCards, type SearchDoc } from "@/lib/search";
import { loadLive, type Live } from "@/lib/live";
import { ProductListing } from "@/components/product/ProductListing";

/** Promotions réelles uniquement : produits dont une variante porte un prix barré dans la base. */
export function Promotions() {
  const [state, setState] = useState<{ items: SearchDoc[]; live: Live | null } | null>(null);
  useEffect(() => {
    Promise.all([allCards(), loadLive()]).then(([cards, live]) => {
      const refs = new Set(live?.promoRefs ?? []);
      setState({ live, items: cards.filter((c) => refs.has(c.id)).sort((a, b) => (live!.byRef[b.id].discount - live!.byRef[a.id].discount)) });
    });
  }, []);
  return (
    <div className="container-page pb-8 pt-8">
      <header className="rounded-[var(--radius-tile)] bg-peach px-6 py-8 sm:px-10 sm:py-10">
        <span className="mb-3 grid h-12 w-12 place-items-center rounded-full bg-coral-500 text-navy-950"><Percent size={24} aria-hidden /></span>
        <h1 className="text-3xl font-extrabold sm:text-4xl">Promotions</h1>
        <p className="mt-3 max-w-2xl text-[1.0625rem] leading-relaxed text-navy-700">Les offres du moment. Le prix barré est le prix habituel du produit, la remise est réelle.</p>
      </header>
      <section className="mt-8" aria-label="Produits en promotion">
        {state == null ? (
          <ul className="grid grid-cols-2 gap-4 md:grid-cols-4" aria-busy="true">{Array.from({ length: 4 }).map((_, i) => <li key={i} className="h-72 animate-pulse rounded-[var(--radius-card)] bg-white" />)}</ul>
        ) : state.items.length === 0 ? (
          <div className="max-w-xl rounded-[var(--radius-card)] bg-white p-8 shadow-[var(--shadow-card)]">
            <p className="font-display text-lg font-bold">Aucune promotion en ce moment</p>
            <p className="mt-2 text-navy-600">Les offres changent régulièrement. Inscrivez-vous à nos e-mails en bas de page pour être prévenu des prochaines.</p>
            <div className="mt-5 flex flex-wrap gap-3"><Link href="/chat/" className="btn btn-primary">Rayon chat</Link><Link href="/chien/" className="btn btn-outline">Rayon chien</Link></div>
          </div>
        ) : (
          <ProductListing items={state.items} showSpecies />
        )}
      </section>
    </div>
  );
}
