"use client";
import { useEffect, useState } from "react";
import Link from "@/components/ui/Link";
import { searchProducts, type SearchDoc } from "@/lib/search";
import { getSupabase } from "@/lib/supabase";
import { ProductListing } from "@/components/product/ProductListing";

export function SearchResults() {
  const [q, setQ] = useState<string | null>(null);
  const [items, setItems] = useState<SearchDoc[] | null>(null);

  useEffect(() => {
    const read = () => setQ(new URLSearchParams(window.location.search).get("q") ?? "");
    read();
    window.addEventListener("popstate", read);
    // Next conserve la page lors d'un changement de ?q= : on relit l'URL à chaque navigation
    const id = setInterval(() => { const v = new URLSearchParams(window.location.search).get("q") ?? ""; setQ((p) => (p === v ? p : v)); }, 250);
    return () => { window.removeEventListener("popstate", read); clearInterval(id); };
  }, []);

  useEffect(() => {
    if (q == null) return;
    let alive = true;
    setItems(null);
    searchProducts(q, 120).then((r) => {
      if (!alive) return;
      setItems(r);
      // journal des recherches (améliore le catalogue) — uniquement si Supabase est relié
      if (q.trim().length >= 2) getSupabase()?.from("search_log").insert({ query: q.trim().slice(0, 80), results_count: r.length }).then(() => {});
    });
    return () => { alive = false; };
  }, [q]);

  return (
    <div className="container-page pb-8 pt-8">
      <h1 className="text-3xl font-extrabold">{q ? <>Résultats pour « {q} »</> : "Recherche"}</h1>
      {items == null ? (
        <ul className="mt-8 grid grid-cols-2 gap-4 md:grid-cols-4" aria-busy="true" aria-label="Recherche en cours">
          {Array.from({ length: 8 }).map((_, i) => <li key={i} className="h-72 animate-pulse rounded-[var(--radius-card)] bg-white" />)}
        </ul>
      ) : items.length === 0 ? (
        <div className="mt-8 max-w-xl rounded-[var(--radius-card)] bg-white p-8 shadow-[var(--shadow-card)]">
          <p className="font-display text-lg font-bold">{q ? "Aucun produit trouvé" : "Tapez le nom d'un produit ou d'une marque"}</p>
          <p className="mt-2 text-navy-600">Vérifiez l'orthographe, essayez un terme plus général (« croquettes », « litière ») ou une marque.</p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Link href="/chat/" className="chip">Rayon chat</Link>
            <Link href="/chien/" className="chip">Rayon chien</Link>
            <Link href="/marques/" className="chip">Marques</Link>
          </div>
        </div>
      ) : (
        <div className="mt-8"><ProductListing key={q} items={items} showSpecies /></div>
      )}
    </div>
  );
}
