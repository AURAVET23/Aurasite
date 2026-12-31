"use client";
import { Suspense, useEffect, useState, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import Link from "@/components/ui/Link";
import { searchProducts, type SearchDoc } from "@/lib/search";
import { getSupabase } from "@/lib/supabase";
import { ProductListing } from "@/components/product/ProductListing";

const Page = ({ title, children }: { title: ReactNode; children: ReactNode }) => (
  <div className="container-page pb-8 pt-8">
    <h1 className="text-3xl font-extrabold">{title}</h1>
    {children}
  </div>
);
const Waiting = () => (
  <ul className="mt-8 grid grid-cols-2 gap-4 md:grid-cols-4" aria-busy="true" aria-label="Recherche en cours">
    {Array.from({ length: 8 }).map((_, i) => <li key={i} className="h-72 animate-pulse rounded-[var(--radius-card)] bg-white" />)}
  </ul>
);

/** Les mots cherchés ne sont que dans l'adresse, connue du navigateur seul : la page construite montre l'attente. */
export function SearchResults() {
  return <Suspense fallback={<Page title="Recherche"><Waiting /></Page>}><Results /></Suspense>;
}

function Results() {
  const q = (useSearchParams().get("q") ?? "").trim();
  const [found, setFound] = useState<{ q: string; items: SearchDoc[] } | null>(null);

  useEffect(() => {
    let alive = true;
    searchProducts(q, 120).then((items) => {
      if (!alive) return;
      setFound({ q, items });
      // Journal des recherches (page « Recherches » de l'administration) : seulement si la base est reliée.
      if (q.length >= 2) getSupabase()?.rpc("log_search", { p_query: q.slice(0, 80), p_results: items.length }).then(() => {});
    }).catch(() => { /* catalogue non chargé : le bandeau « connexion instable » propose de réessayer */ });
    return () => { alive = false; };
  }, [q]);

  const items = found?.q === q ? found.items : null;
  return (
    <Page title={q ? <>Résultats pour « {q} »</> : "Recherche"}>
      {!items ? <Waiting /> : items.length === 0 ? (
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
    </Page>
  );
}
