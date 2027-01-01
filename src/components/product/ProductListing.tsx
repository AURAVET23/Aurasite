"use client";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { SlidersHorizontal, X } from "lucide-react";
import type { ProductCardData, Species } from "@/lib/types";
import type { ShopCard } from "@/lib/catalog";
import { plural } from "@/lib/format";
import { useLockBody, useEscape } from "@/lib/hooks";
import { useLive, type Live } from "@/lib/live";
import { ProductCard } from "./ProductCard";

type Filters = { brand: string[]; price: string[]; species: string[]; life: string[]; size: string[]; flags: string[] };
const EMPTY: Filters = { brand: [], price: [], species: [], life: [], size: [], flags: [] };
const KEYS = Object.keys(EMPTY) as (keyof Filters)[];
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

/** Prévient la liste que l'adresse a changé sans changer de page : lien du menu vers le même rayon, retour arrière.
 *  Lui seul attend le navigateur : la liste, elle, est écrite dans la page construite. */
function AddressWatch({ onChange }: { onChange: () => void }) {
  const query = useSearchParams();
  useEffect(onChange, [query, onChange]);
  return null;
}

/** Disponibilités déjà reçues, et pages où le client avait commencé à défiler avant elles : au retour d'une fiche, chaque
 *  liste reprend d'emblée l'ordre qu'il lui connaît. La page est celle de `usePathname` : quand on arrive par un lien,
 *  `window.location` donne encore la précédente au premier affichage. */
let known: Live | null = null;
const leftAsBuilt = new Set<string>();

export function ProductListing({ items: staticItems, showSpecies = false, emptyHint }: { items: ShopCard[]; showSpecies?: boolean; emptyHint?: string }) {
  // Filtre et tri par prix sur les prix du moment (relus dans la base), pas sur ceux du jour de la construction du site.
  const live = useLive() ?? known;
  const items = useMemo(() => (live ? staticItems.map((p) => { const lp = live.byRef[p.id]; return lp ? { ...p, priceMin: lp.min, priceMax: lp.max } : p; }) : staticItems), [staticItems, live]);
  const [f, setF] = useState<Filters>(EMPTY);
  const [sort, setSort] = useState<string>("pertinence");
  const [shown, setShown] = useState(PAGE);
  const [sheet, setSheet] = useState(false);
  // Les articles qu'on ne peut pas commander passent en fin de liste, sauf si le client est déjà en train de la parcourir.
  const path = usePathname();
  const [sink, setSink] = useState(() => known !== null && !leftAsBuilt.has(path));
  useEffect(() => {
    if (!live) return;
    if (!known) { if (window.scrollY < 40) setSink(true); else leftAsBuilt.add(path); }
    known = live;
  }, [live, path]);
  // « Afficher plus de produits » : le nombre affiché est gardé pour cette page, afin de retrouver sa place au retour d'une fiche.
  const showMore = () => setShown((n) => { const next = n + PAGE; try { sessionStorage.setItem(`aura-shown:${window.location.pathname}`, String(next)); } catch { /* idem */ } return next; });

  // État des filtres dans l'URL (partageable) ; l'URL canonique reste celle de la catégorie. `address` : l'adresse dont la liste
  // tient déjà compte, pour ne pas relire celle qu'elle vient d'écrire.
  const address = useRef<string | null>(null);
  const readAddress = useCallback(() => {
    const q = new URLSearchParams(window.location.search), at = q.toString();
    if (at === address.current) return;
    if (address.current !== null) { setSink(true); leftAsBuilt.delete(path); }
    address.current = at;
    try { setShown(Math.max(PAGE, Number(sessionStorage.getItem(`aura-shown:${window.location.pathname}`)) || 0)); } catch { /* stockage indisponible */ }
    const next = { ...EMPTY };
    KEYS.forEach((k) => { const v = q.get(k); if (v) next[k] = v.split(","); });
    // Un lien ancien ou abîmé peut porter une tranche de prix ou un tri inconnus : on les ignore au lieu de casser la page.
    next.price = next.price.filter((k) => PRICE_BUCKETS.some((b) => b[0] === k));
    setF(next);
    const tri = q.get("tri");
    setSort(tri && SORTS.some((s) => s[0] === tri) ? tri : "pertinence");
  }, [path]);
  useEffect(readAddress, [readAddress]);
  /** Choix du client : la liste d'abord, puis l'adresse. */
  const change = (filters: Filters, order: string) => {
    setF(filters); setSort(order); setSink(true); leftAsBuilt.delete(path);
    const q = new URLSearchParams(window.location.search);
    KEYS.forEach((k) => (filters[k].length ? q.set(k, filters[k].join(",")) : q.delete(k)));
    if (order !== "pertinence") q.set("tri", order); else q.delete("tri");
    const s = address.current = q.toString();
    window.history.replaceState(null, "", `${window.location.pathname}${s ? `?${s}` : ""}`);
  };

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
    // En fin de liste : ceux que la page construite savait en rupture, puis ceux que la base donne en rupture en ce moment.
    const off = (p: ShopCard) => Number(sink && live ? !live.byRef[p.id]?.orderable : !!p.off);
    return r.sort((a, b) => off(a) - off(b));
  }, [items, f, sort, sink, live]);

  const active = KEYS.flatMap((k) => f[k].map((v) => ({ k, v, label: groups.find((g) => g.key === k)?.options.find((o) => o.value === v)?.label ?? v })));
  const toggle = (k: keyof Filters, v: string) => { setShown(PAGE); change({ ...f, [k]: f[k].includes(v) ? f[k].filter((x) => x !== v) : [...f[k], v] }, sort); };
  const reset = () => { setShown(PAGE); change(EMPTY, sort); };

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
      <Suspense fallback={null}><AddressWatch onChange={readAddress} /></Suspense>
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
        {/* Téléphone : « Filtrer » et le tri se partagent une ligne ; le nombre de produits s'écrit dessous dès qu'on filtre. */}
        <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2 sm:mb-4">
          <p className={`mr-auto text-sm font-medium text-navy-700 ${active.length ? "max-sm:order-last max-sm:basis-full" : "max-sm:sr-only"}`} aria-live="polite">{plural(result.length, "produit", "produits")}</p>
          {groups.length > 0 && (
            <button type="button" className="chip justify-center max-sm:px-5 lg:hidden" onClick={() => setSheet(true)}>
              <SlidersHorizontal size={16} aria-hidden /> Filtrer{active.length ? ` (${active.length})` : ""}
            </button>
          )}
          <label className="flex items-center gap-2 text-sm max-sm:flex-1">
            <span className="hidden font-medium text-navy-700 sm:inline">Trier par</span>
            <select value={sort} onChange={(e) => change(f, e.target.value)} className="h-11 rounded-full pl-4 pr-9 text-sm font-semibold text-navy-900 max-sm:w-full lg:h-9 shadow-[inset_0_0_0_1.5px_var(--color-navy-200)]" aria-label="Trier les produits">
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

      {sheet && <FilterSheet count={result.length} onReset={reset} onClose={() => setSheet(false)}>{panel}</FilterSheet>}
    </div>
  );
}

/** Filtres sur téléphone. Le focus entre dans le volet à l'ouverture, y reste, et revient au bouton « Filtrer » à la fermeture. */
function FilterSheet({ count, onReset, onClose, children }: { count: number; onReset: () => void; onClose: () => void; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useLockBody(true);
  useEscape(true, onClose);
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    box.current?.querySelector("button")?.focus();
    return () => opener?.focus();
  }, []);
  const stayInside = (e: KeyboardEvent) => {
    if (e.key !== "Tab") return;
    const all = [...box.current!.querySelectorAll<HTMLElement>("button, input:enabled")], edge = e.shiftKey ? all[0] : all[all.length - 1];
    if (document.activeElement === edge) { e.preventDefault(); (e.shiftKey ? all[all.length - 1] : all[0]).focus(); }
  };
  return (
    <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Filtres">
      <button className="absolute inset-0 bg-navy-950/50" aria-label="Fermer les filtres" tabIndex={-1} onClick={onClose} />
      <div ref={box} onKeyDown={stayInside} className="absolute inset-x-0 bottom-0 flex max-h-[86dvh] flex-col rounded-t-3xl bg-cream" style={{ animation: "sheet-in 0.28s var(--ease-out-soft)" }}>
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <h2 className="font-display text-lg font-extrabold">Filtrer</h2>
          <button className="grid h-10 w-10 place-items-center rounded-full hover:bg-navy-50" onClick={onClose} aria-label="Fermer les filtres"><X size={22} aria-hidden /></button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-5">{children}</div>
        <div className="flex gap-3 border-t border-line bg-white px-5 py-4">
          <button type="button" className="btn btn-outline flex-1" onClick={onReset}>Effacer</button>
          <button type="button" className="btn btn-navy flex-[2]" onClick={onClose}>Voir {plural(count, "produit", "produits")}</button>
        </div>
      </div>
    </div>
  );
}
