"use client";
import MiniSearch from "minisearch";
import { asset } from "./config";
import { fetchJson } from "./net";
import type { ProductCardData } from "./types";

export type SearchDoc = ProductCardData & { e: string; k: string; l: string; c: string };

const strip = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/œ/g, "oe");
const SYNONYMS: Record<string, string> = { croquette: "croquettes", patee: "patees", friandise: "friandises", litiere: "litieres", jouet: "jouets", laisse: "laisses", collier: "colliers", gamelle: "gamelles", chaton: "kitten", chiot: "puppy" };

let ready: Promise<{ docs: SearchDoc[]; byId: Map<string, SearchDoc>; index: MiniSearch<SearchDoc> }> | null = null;

export function loadSearch() {
  if (!ready) {
    ready = fetchJson<SearchDoc[]>(asset("/data/cards.json"))
      .then((docs) => {
        const index = new MiniSearch<SearchDoc>({
          idField: "id",
          fields: ["name", "brand", "c", "l", "e", "k"],
          storeFields: [],
          processTerm: (t) => { const s = strip(t); return s.length > 1 ? s : null; },
          searchOptions: { boost: { name: 3, brand: 2.5, c: 1.5 }, prefix: true, fuzzy: (t) => (t.length > 3 ? 0.25 : 0), combineWith: "AND" },
        });
        index.addAll(docs);
        return { docs, byId: new Map(docs.map((d) => [d.id, d])), index };
      })
      .catch((e) => { ready = null; throw e; });   // pas d'échec gardé en mémoire : la prochaine demande réessaie
  }
  return ready;
}

/** Recherche tolérante aux fautes ; EAN ou SKU exacts reconnus. */
export async function searchProducts(query: string, limit = 60): Promise<SearchDoc[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  const { docs, byId, index } = await loadSearch();
  if (/^\d{8,14}$/.test(q)) return docs.filter((d) => d.e.split(" ").includes(q));
  if (/^aura-\d{4}/i.test(q)) return docs.filter((d) => d.id === q.toUpperCase().slice(0, 9) || d.k.includes(q.toUpperCase()));
  let hits = index.search(q);
  if (!hits.length) {
    const alt = strip(q).split(/\s+/).map((t) => SYNONYMS[t] ?? t).join(" ");
    hits = index.search(alt, { combineWith: "AND" });
    if (!hits.length) hits = index.search(alt, { combineWith: "OR", fuzzy: 0.3 });
  }
  return hits.slice(0, limit).map((h) => byId.get(h.id as string)!).filter(Boolean);
}

export async function allCards(): Promise<SearchDoc[]> {
  return (await loadSearch()).docs;
}
