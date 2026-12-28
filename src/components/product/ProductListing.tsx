"use client";
import { useEffect, useMemo, useState } from "react";
import { SlidersHorizontal, X } from "lucide-react";
import type { ProductCardData, Species } from "@/lib/types";
import { plural } from "@/lib/format";
import { useLockBody, useEscape } from "@/lib/hooks";
import { useLive } from "@/lib/live";
import { ProductCard } from "./ProductCard";

type Filters = { brand: string[]; price: string[]; species: string[]; life: string[]; size: string[]; flags: string[] };
const EMPTY: Filters = { brand: [], price: [], species: [], life: [], size: [], flags: [] };
const PRICE_BUCKETS: [string, string, number, number][] = [
  ["0-25", "Moins de 25 DT", 0, 25000], ["25-50", "25 à 50 DT", 25000, 50000], ["50-100", "50 à 100 DT", 50000, 100000],
  ["100-200", "100 à 200 DT", 100000, 200000], ["200+", "Plus de 200 DT", 200000, Infinity],
];
const LIFE: Record<string, string> = { chaton: "Chaton", chiot: "Chiot", adulte: "Adulte", senior: "Senior" };
const SIZE: Record<string, string> = { mini: "Petit chien", medium: "Chien moyen", maxi: "Grand chien" };
const SPECIES: Record<string, string> = { chat: "Chat", chien: "Chien", oiseau: "Oiseau", rongeur: "Rongeur" };
const SORTS = [["pertinence", "Notre sélection"], ["prix-asc", "Prix croissant"], ["prix-desc", "Prix décroissant"], ["nom", "Nom, A à Z"]] as const;
const PAGE = 36;

function matches(p: ProductCardData, f: Filters, skip?: keyof Filters): boolean {
  if (skip !== "brand" && f.brand.length && !f.brand.includes(p.brandSlug)) return false;
  if (skip !== "price" && f.price.length && !f.price.some((k) => { const b = PRICE_BUCKETS.find((x) => x[0] === k); return !!b && p.priceMin >= b[2] && p.priceMin < b[3]; })) return false;
  if (skip !== "species" && f.species.length && !f.species.some((s) => p.species.includes(s as Species))) return false;
  if (skip !== "life" && f.life.length && !f.life.some((s) => p.lifeStage.includes(s))) return false;
  if (skip !== "size" && f.size.length && !f.size.some((s) => p.dogSize.includes(s))) return false;
  if (skip !== "flags" && f.flags.includes("sterilise") && !p.sterilised) return false;
  if (skip !== "flags" && f.flags.includes("veterinaire") && !p.isVet) return false;
  return true;
}

export function ProductListing({ items: staticItems, showSpecies = false, emptyHint }: { items: ProductCardData[]; showSpecies?: boolean; emptyHint?: string }) {
  // Filtre et tri par prix sur les prix du moment (relus dans la base), pas sur ceux du jour de la construction du site.
  const live = useLive();
  const items = useMemo(() => (live ? staticItems.map((p) => { const lp = live.byRef[p.id]; return lp ? { ...p, priceMin: lp.min, priceMax: lp.max } : p; }) : staticItems), [staticItems, live]);
  const [f, setF] = useState<Filters>(EMPTY);
  const [sort, setSort] = useState<string>("pertinence");
  const [shown, setShown] = useState(PAGE);
  const [sheet, setSheet] = useState(false);
  useLockBody(sheet);
  useEscape(sheet, () => setSheet(false));
  // « Afficher plus de produits » : le nombre affiché est gardé pour cette page, afin de retrouver sa place au retour d'une fiche.
  useEffect(() => {
    try { const n = Number(sessionStorage.getItem(`aura-shown:${window.location.pathname}`)); if (n > PAGE) setShown(n); } catch { /* stockage indisponible */ }
  }, []);
  const showMore = () => setShown((n) => { const next = n + PAGE; try { sessionStorage.setItem(`aura-shown:${window.location.pathname}`, String(next)); } catch { /* idem */ } return next; });

  // État des filtres dans l'URL (partageable) ; l'URL canonique reste celle de la catégorie.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const next = { ...EMPTY };
    (Object.keys(EMPTY) as (keyof Filters)[]).forEach((k) => { const v = q.get(k); if (v) next[k] = v.split(","); });
    // Un lien ancien ou abîmé peut porter une tranche de prix ou un tri inconnus : on les ignore au lieu de casser la page.
    next.price = next.price.filter((k) => PRICE_BUCKETS.some((b) => b[0] === k));
    setF(next);
    const tri = q.get("tri");
    if (tri && SORTS.some((s) => s[0] === tri)) setSort(tri);
  }, []);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    (Object.keys(EMPTY) as (keyof Filters)[]).forEach((k) => (f[k].length ? q.set(k, f[k].join(",")) : q.delete(k)));
    if (sort !== "pertinence") q.set("tri", sort); else q.delete("tri");
    const s = q.toString();
    window.history.replaceState(null, "", `${window.location.pathname}${s ? `?${s}` : ""}`);
  }, [f, sort]);

  const groups = useMemo(() => {
    const count = (key: keyof Filters, pred: (p: ProductCardData) => boolean) => items.filter((p) => matches(p, f, key) && pred(p)).length;
    const brandNames = new Map<string, string>();
    items.forEach((p) => p.brand && brandNames.set(p.brandSlug, p.brand));
    const g: { key: keyof Filters; title: string; options: { value: string; label: string; n: number }[] }[] = [
      { key: "brand", title: "Marque", options: [...brandNames].map(([value, label]) => ({ value, label, n: count("brand", (p) => p.brandSlug === value) })).sort((a, b) => b.n - a.n || a.label.localeCompare(b.label)) },
      { key: "price", title: "Prix", options: PRICE_BUCKETS.map(([value, label, lo, hi]) => ({ value, label, n: count("price", (p) => p.priceMin >= lo && p.priceMin < hi) })) },
      { key: "species", title: "Animal", options: showSpecies ? Object.entries(SPECIES).map(([value, label]) => ({ value, label, n: count("species", (p) => p.species.includes(value as Species)) })).filter((o) => o.n > 0 || o.value === "chat" || o.value === "chien") : [] },
      { key: "life", title: "Âge", options: Object.entries(LIFE).map(([value, label]) => ({ value, label, n: count("life", (p) => p.lifeStage.includes(value)) })) },
      { key: "size", title: "Taille du chien", options: Object.entries(SIZE).map(([value, label]) => ({ value, label, n: count("size", (p) => p.dogSize.includes(value)) })) },
      { key: "flags", title: "Besoin", options: [
        { value: "sterilise", label: "Chat stérilisé", n: count("flags", (p) => p.sterilised) },
        { value: "veterinaire", label: "Gamme vétérinaire", n: count("flags", (p) => p.isVet) },
      ] },
    ];
    // on ne garde que les filtres utiles : au moins 2 options non vides (ou une option cochée)
    return g.map((x) => ({ ...x, options: x.options.filter((o) => o.n > 0 || f[x.key].includes(o.value)) }))
      .filter((x) => (x.key === "flags" ? x.options.some((o) => o.n > 0 && o.n < items.length) : x.options.length >= 2));
  }, [items, f, showSpecies]);

  const result = useMemo(() => {
    const r = items.filter((p) => matches(p, f));
    if (sort === "prix-asc") r.sort((a, b) => a.priceMin - b.priceMin);
    else if (sort === "prix-desc") r.sort((a, b) => b.priceMin - a.priceMin);
    else if (sort === "nom") r.sort((a, b) => a.name.localeCompare(b.name, "fr"));
    return r;
  }, [items, f, sort]);

  const active = (Object.keys(f) as (keyof Filters)[]).flatMap((k) => f[k].map((v) => ({ k, v, label: groups.find((g) => g.key === k)?.options.find((o) => o.value === v)?.label ?? v })));
  const toggle = (k: keyof Filters, v: string) => { setShown(PAGE); setF((s) => ({ ...s, [k]: s[k].includes(v) ? s[k].filter((x) => x !== v) : [...s[k], v] })); };
  const reset = () => { setF(EMPTY); setShown(PAGE); };

  const panel = (
    <div className="space-y-7">
      {groups.map((g) => (
        <fieldset key={g.key}>
          <legend className="mb-3 font-display text-[0.9375rem] font-bold">{g.title}</legend>
          <ul className={`space-y-1 ${g.options.length > 8 ? "max-h-64 overflow-y-auto pr-2" : ""}`}>
            {g.options.map((o) => (
              <li key={o.value}>
                <label className={`flex cursor-pointer items-center gap-3 rounded-lg py-1.5 text-[0.9375rem] ${o.n === 0 ? "text-navy-400" : "text-navy-800"}`}>
                  <input type="checkbox" checked={f[g.key].includes(o.value)} onChange={() => toggle(g.key, o.value)} disabled={o.n === 0 && !f[g.key].includes(o.value)} className="h-[1.125rem] w-[1.125rem] shrink-0 rounded accent-navy-900" />
                  <span className="flex-1">{o.label}</span>
                  <span className="text-xs tabular-nums text-navy-500">{o.n}</span>
                </label>
              </li>
            ))}
          </ul>
        </fieldset>
      ))}
    </div>
  );

  return (
    <div className="grid gap-8 lg:grid-cols-[15rem_1fr]">
      {groups.length > 0 && (
        <aside className="hidden lg:block" aria-label="Filtres">
          <div className="sticky top-44 max-h-[calc(100dvh-12rem)] overflow-y-auto pr-2">
            <div className="mb-5 flex items-center justify-between">
              <h2 className="font-display text-lg font-extrabold">Filtrer</h2>
              {active.length > 0 && <button type="button" onClick={reset} className="text-sm font-semibold text-coral-700 hover:underline">Tout effacer</button>}
            </div>
            {panel}
          </div>
        </aside>
      )}

      <div className={groups.length ? "" : "lg:col-span-2"}>
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <p className="mr-auto text-sm font-medium text-navy-700" aria-live="polite">{plural(result.length, "produit", "produits")}</p>
          {groups.length > 0 && (
            <button type="button" className="chip lg:hidden" onClick={() => setSheet(true)}>
              <SlidersHorizontal size={16} aria-hidden /> Filtrer{active.length ? ` (${active.length})` : ""}
            </button>
          )}
          <label className="flex items-center gap-2 text-sm">
            <span className="hidden font-medium text-navy-700 sm:inline">Trier par</span>
            <select value={sort} onChange={(e) => setSort(e.target.value)} className="h-11 rounded-full bg-white pl-3.5 pr-8 text-sm font-semibold lg:h-9 shadow-[inset_0_0_0_1.5px_var(--color-navy-200)]" aria-label="Trier les produits">
              {SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </label>
        </div>

        {active.length > 0 && (
          <ul className="mb-5 flex flex-wrap gap-2" aria-label="Filtres actifs">
            {active.map((a) => (
              <li key={a.k + a.v}>
                <button type="button" onClick={() => toggle(a.k, a.v)} className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-navy-900 py-1.5 pl-3.5 pr-2.5 text-xs font-semibold text-white lg:min-h-0" aria-label={`Retirer le filtre ${a.label}`}>
                  {a.label} <X size={14} aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        )}

        {result.length === 0 ? (
          <div className="rounded-[var(--radius-card)] bg-white p-10 text-center shadow-[var(--shadow-card)]">
            <p className="font-display text-lg font-bold">Aucun produit ne correspond à ces filtres</p>
            <p className="mt-2 text-sm text-navy-600">{emptyHint ?? "Retirez un filtre pour élargir la sélection."}</p>
            {active.length > 0 && <button type="button" onClick={reset} className="btn btn-outline mt-5">Effacer les filtres</button>}
          </div>
        ) : (
          <>
            <ul className="stagger grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-4">
              {result.slice(0, shown).map((p, i) => (
                <li key={p.id}><ProductCard p={p} priority={i < 4} /></li>
              ))}
            </ul>
            {result.length > shown && (
              <div className="mt-8 text-center">
                <p className="mb-3 text-sm text-navy-600">{shown} produits affichés sur {result.length}</p>
                <button type="button" className="btn btn-outline" onClick={showMore}>Afficher plus de produits</button>
              </div>
            )}
          </>
        )}
      </div>

      {sheet && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Filtres">
          <button className="absolute inset-0 bg-navy-950/50" aria-label="Fermer les filtres" onClick={() => setSheet(false)} />
          <div className="absolute inset-x-0 bottom-0 flex max-h-[86dvh] flex-col rounded-t-3xl bg-cream" style={{ animation: "sheet-in 0.28s var(--ease-out-soft)" }}>
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <h2 className="font-display text-lg font-extrabold">Filtrer</h2>
              <button className="grid h-10 w-10 place-items-center rounded-full hover:bg-navy-50" onClick={() => setSheet(false)} aria-label="Fermer les filtres"><X size={22} aria-hidden /></button>
            </div>
            <div className="flex-1 overflow-y-auto px-5 py-5">{panel}</div>
            <div className="flex gap-3 border-t border-line bg-white px-5 py-4">
              <button type="button" className="btn btn-outline flex-1" onClick={reset}>Effacer</button>
              <button type="button" className="btn btn-navy flex-[2]" onClick={() => setSheet(false)}>Voir {plural(result.length, "produit", "produits")}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
