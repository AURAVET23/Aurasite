"use client";
import { useEffect, useState } from "react";
import { ExternalLink } from "lucide-react";
import { admin, type SearchInsights } from "@/lib/admin";
import { asset } from "@/lib/config";
import { AdminError, AdminTitle } from "@/components/admin/AdminShell";

const PERIODS = [7, 30, 90];
const day = (iso: string) => new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
const tryIt = (q: string) => asset(`/recherche/?q=${encodeURIComponent(q)}`);

/** Ce que les visiteurs tapent dans la recherche de la boutique, et surtout ce qu'ils n'y trouvent pas. */
export default function AdminSearches() {
  const [days, setDays] = useState(30);
  const [d, setD] = useState<SearchInsights | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { setD(null); admin.searchInsights(days).then((x) => { setD(x); setError(null); }).catch((e) => setError(e.message)); }, [days]);

  return (
    <>
      <AdminTitle title="Recherches" />
      <p className="-mt-3 mb-5 max-w-3xl text-sm text-navy-600">Ce que vos visiteurs tapent dans la recherche de la boutique. Une recherche sans résultat est un produit qu'on vous demande et que vous ne proposez pas, ou un mot que le catalogue ne connaît pas. Aucun nom de client n'est enregistré.</p>
      <AdminError error={error} />
      <div className="mb-4 flex flex-wrap items-center gap-2" role="tablist" aria-label="Période">
        {PERIODS.map((p) => <button key={p} type="button" role="tab" aria-selected={days === p} aria-current={days === p ? "true" : undefined} className="chip" onClick={() => setDays(p)}>{p} derniers jours</button>)}
        {d && <span className="ml-auto text-sm text-navy-600">{d.total} recherche{d.total > 1 ? "s" : ""}, {d.distinct} différente{d.distinct > 1 ? "s" : ""}</span>}
      </div>
      {d == null ? (!error && <div className="h-40 animate-pulse rounded-[var(--radius-card)] bg-white" aria-busy="true" />) : d.total === 0 ? (
        <p className="rounded-[var(--radius-card)] bg-white p-8 text-center text-navy-600 shadow-[var(--shadow-card)]">Aucune recherche enregistrée sur cette période.</p>
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          <section className="rounded-[var(--radius-card)] bg-white p-5 shadow-[var(--shadow-card)]" aria-labelledby="s-vide">
            <h2 id="s-vide" className="font-display text-lg font-extrabold">Sans résultat</h2>
            <p className="mt-1 text-sm text-navy-600">À ajouter au catalogue, ou à faire reconnaître par la recherche.</p>
            {d.empty.length === 0 ? <p className="mt-4 text-sm text-navy-700">Toutes les recherches ont trouvé au moins un produit.</p> : (
              <ul className="mt-3 divide-y divide-line text-sm">
                {d.empty.map((r) => (
                  <li key={r.query} className="flex items-center gap-3 py-2.5">
                    <span className="min-w-0 flex-1 break-words font-medium">{r.query}</span>
                    <span className="shrink-0 text-xs text-navy-500">{day(r.last_at)}</span>
                    <span className="badge badge-wait shrink-0 tabular-nums">{r.count} fois</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section className="rounded-[var(--radius-card)] bg-white p-5 shadow-[var(--shadow-card)]" aria-labelledby="s-top">
            <h2 id="s-top" className="font-display text-lg font-extrabold">Les plus cherchés</h2>
            <p className="mt-1 text-sm text-navy-600">Ce que vos clients attendent de trouver vite.</p>
            <ul className="mt-3 divide-y divide-line text-sm">
              {d.top.map((r) => (
                <li key={r.query} className="flex items-center gap-3 py-2.5">
                  <a href={tryIt(r.query)} target="_blank" rel="noopener" className="group min-w-0 flex-1 break-words font-medium hover:underline">{r.query} <ExternalLink size={13} aria-hidden className="inline align-baseline text-navy-400 group-hover:text-navy-900" /><span className="sr-only"> (ouvre la recherche dans la boutique)</span></a>
                  <span className="shrink-0 text-xs text-navy-500">{r.results == null ? "" : r.results === 0 ? "aucun produit" : `${r.results} produit${r.results > 1 ? "s" : ""}`}</span>
                  <span className="badge badge-mute shrink-0 tabular-nums">{r.count} fois</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </>
  );
}
