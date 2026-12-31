"use client";
import { useEffect, useState } from "react";
import { allCards, type SearchDoc } from "@/lib/search";
import { usePrefs } from "@/store/prefs";
import { ProductRow } from "./ProductRow";

export function RecentlyViewed({ currentId }: { currentId: string }) {
  const recent = usePrefs((s) => s.recent);
  const push = usePrefs((s) => s.pushRecent);
  const [items, setItems] = useState<SearchDoc[]>([]);
  useEffect(() => {
    const ids = usePrefs.getState().recent.filter((id) => id !== currentId);
    if (ids.length) allCards().then((all) => setItems(ids.map((id) => all.find((c) => c.id === id)).filter(Boolean) as SearchDoc[])).catch(() => {});
    push(currentId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentId]);
  if (!items.length || !recent.length) return null;
  return (
    <section className="mt-14" aria-labelledby="t-recent">
      <h2 id="t-recent" className="mb-6 text-2xl font-extrabold">Vous avez consulté</h2>
      <ProductRow items={items} label="Produits consultés récemment" />
    </section>
  );
}
