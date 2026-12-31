"use client";
/* eslint-disable @next/next/no-img-element */
import { asset } from "@/lib/config";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { useGo } from "@/lib/nav-progress";
import Link from "@/components/ui/Link";
import { ProductName } from "@/components/product/ProductName";
import { Search, X } from "lucide-react";
import { loadSearch, searchProducts, type SearchDoc } from "@/lib/search";
import { useLive } from "@/lib/live";
import { formatPrice } from "@/lib/format";
import { track } from "@/lib/analytics";

const POPULAR = ["Croquettes chat", "Royal Canin", "Litière", "Harnais", "Arbre à chat", "Friandises chien"];

export function SearchBox({ autoFocus = false, className = "" }: { autoFocus?: boolean; className?: string }) {
  const visit = useGo();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [found, setFound] = useState<{ q: string; list: SearchDoc[] | null }>({ q: "", list: [] });   // dernière réponse ; list null : catalogue non chargé
  const results = found.list ?? [];
  const [active, setActive] = useState(-1);
  const [room, setRoom] = useState<number>();
  const box = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const live = useLive();   // prix du moment dans les suggestions
  const listId = useId();

  useEffect(() => {
    let alive = true;
    if (q.trim().length < 2) { setFound({ q, list: [] }); return; }
    const t = setTimeout(() => searchProducts(q, 6).catch(() => null).then((list) => { if (alive) { setFound({ q, list }); setActive(-1); } }), 90);
    return () => { alive = false; clearTimeout(t); };
  }, [q]);

  useEffect(() => {
    const onDown = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  // Place libre sous le champ, clavier du téléphone déduit : les suggestions y défilent. L'en-tête reste collé en haut de l'écran,
  // donc ce qui dépasserait en bas ne pourrait jamais être atteint.
  useLayoutEffect(() => {
    const screen = window.visualViewport;
    if (!open || !screen) return;
    const measure = () => { if (panel.current) setRoom(Math.max(200, screen.offsetTop + screen.height - panel.current.getBoundingClientRect().top - 8)); };
    measure();
    screen.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, { passive: true });
    return () => { screen.removeEventListener("resize", measure); window.removeEventListener("scroll", measure); };
  }, [open]);

  const move = (to: number) => {
    setActive(to);
    if (to >= 0) document.getElementById(`${listId}-${to}`)?.scrollIntoView({ block: "nearest" });
  };

  const go = (query: string) => {
    const v = query.trim();
    // Champ vide : « Chercher » amène le curseur dans le champ au lieu de ne rien faire.
    if (!v) { input.current?.focus(); return; }
    track("search", { search_term: v });
    setOpen(false);
    visit(`/recherche/?q=${encodeURIComponent(v)}`);
  };

  return (
    <div ref={box} className={`relative ${className}`}>
      {/* L'adresse sert si la recherche part avant que la page soit prête, ou sans script. */}
      <form role="search" action={asset("/recherche/")} onSubmit={(e) => { e.preventDefault(); if (active >= 0 && results[active]) { setOpen(false); visit(`/p/${results[active].slug}/`); } else go(q); }}>
        <label className="sr-only" htmlFor={`${listId}-input`}>Rechercher un produit ou une marque</label>
        <Search size={20} aria-hidden className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-navy-500" />
        <input
          ref={input}
          id={`${listId}-input`}
          type="search"
          name="q"
          value={q}
          autoFocus={autoFocus}
          autoComplete="off"
          enterKeyHint="search"
          placeholder="Rechercher un produit…"
          role="combobox"
          aria-expanded={open && results.length > 0}
          aria-controls={listId}
          aria-activedescendant={open && active >= 0 ? `${listId}-${active}` : undefined}
          aria-autocomplete="list"
          onFocus={() => { setOpen(true); loadSearch().catch(() => {}); }}
          onChange={(e) => { setQ(e.target.value); if (document.activeElement === e.target) setOpen(true); }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); move(Math.min(results.length - 1, active + 1)); }
            if (e.key === "ArrowUp") { e.preventDefault(); move(Math.max(-1, active - 1)); }
            if (e.key === "Escape") setOpen(false);
          }}
          className={`h-12 w-full text-ellipsis rounded-full bg-white pl-12 ${q ? "pr-36" : "pr-28"} text-[0.9375rem] text-navy-900 shadow-[inset_0_0_0_1.5px_var(--color-navy-200)] transition placeholder:text-navy-400 focus:shadow-[inset_0_0_0_2px_var(--color-navy-900)] focus:outline-none [&::-webkit-search-cancel-button]:hidden`}
        />
        {q && (
          <button type="button" onClick={() => setQ("")} aria-label="Effacer la recherche" className="tap absolute right-[6.5rem] top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full text-navy-500 hover:bg-navy-50">
            <X size={16} aria-hidden />
          </button>
        )}
        <button type="submit" className="absolute right-1 top-1 h-10 rounded-full bg-navy-900 px-4 font-display text-sm font-bold text-white transition hover:bg-navy-700">
          Chercher
        </button>
      </form>

      {open && (
        <div ref={panel} style={{ maxHeight: room }} className="absolute inset-x-0 top-full z-50 mt-2 overflow-y-auto overscroll-contain rounded-3xl bg-white p-2 shadow-[var(--shadow-pop)] ring-1 ring-navy-100">
          {q.trim().length < 2 ? (
            <div className="p-3">
              <p className="mb-2 text-xs font-semibold text-navy-500">Recherches fréquentes</p>
              <div className="flex flex-wrap gap-2">
                {POPULAR.map((t) => (
                  <button key={t} type="button" className="chip" onClick={() => { setQ(t); go(t); }}>{t}</button>
                ))}
              </div>
            </div>
          ) : results.length ? (
            <>
              <ul id={listId} role="listbox" aria-label="Produits proposés">
                {results.map((r, i) => (
                  <li key={r.id} role="presentation">
                    <Link
                      id={`${listId}-${i}`}
                      role="option"
                      aria-selected={i === active}
                      href={`/p/${r.slug}/`}
                      onClick={() => setOpen(false)}
                      className={`flex items-center gap-3 rounded-2xl p-2 transition ${i === active ? "bg-navy-50" : "hover:bg-navy-50"}`}
                    >
                      <img src={r.image ? asset(`/media/p/s/${r.image.replace(/\.[^.]+$/, "")}.webp`) : asset("/brand/photo-a-venir.webp")} alt="" width={52} height={52} className="h-13 w-13 shrink-0 rounded-xl bg-white object-contain ring-1 ring-navy-100" style={{ width: 52, height: 52 }} />
                      {/* Téléphone : le nom prend toute la largeur et le prix passe dessous ; écran large : le prix a sa propre colonne. */}
                      <span className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 gap-y-0.5 sm:items-center">
                        <span className="col-span-2 line-clamp-2 text-sm font-medium leading-snug text-navy-900 sm:col-span-1"><ProductName name={r.name} brand={r.brand} /></span>
                        <span className="truncate text-xs text-navy-500 sm:row-start-2">{r.brand ? `${r.brand} · ` : ""}{r.categoryName}</span>
                        <span className="text-sm font-bold tabular-nums text-navy-900 sm:col-start-2 sm:row-span-2 sm:row-start-1">{(live?.byRef[r.id]?.max ?? r.priceMax) > (live?.byRef[r.id]?.min ?? r.priceMin) ? "dès " : ""}{formatPrice(live?.byRef[r.id]?.min ?? r.priceMin)}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
              <button type="button" onClick={() => go(q)} className="mt-1 w-full rounded-2xl p-3 text-left text-sm font-semibold text-coral-700 hover:bg-coral-50">
                Voir tous les résultats pour « {q.trim()} »
              </button>
            </>
          ) : found.q !== q || !found.list ? (
            <p className="p-4 text-sm text-navy-600" role="status">{found.q !== q ? "Recherche en cours…" : "La recherche n'a pas pu se charger. Vérifiez votre connexion, puis réessayez."}</p>
          ) : (
            <p className="p-4 text-sm text-navy-600" role="status">
              Aucun produit ne correspond à « {q.trim()} ». Vérifiez l'orthographe ou essayez un terme plus général, par exemple une marque.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
