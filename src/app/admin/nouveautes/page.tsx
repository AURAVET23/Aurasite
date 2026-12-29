"use client";
import { useCallback, useEffect, useState } from "react";
import { admin, type CandidateStatus, type SupplierCandidate, type SupplierCatalog } from "@/lib/admin";
import { formatPrice, plural } from "@/lib/format";
import { AdminError, AdminTitle } from "@/components/admin/AdminShell";

const TABS: [CandidateStatus, string][] = [["new", "À trier"], ["wanted", "Retenus"], ["ignored", "Écartés"], ["added", "Dans la boutique"]];
const day = (iso: string | null) => (iso ? new Date(iso).toLocaleString("fr-FR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }) : "jamais");

/** Articles que le fournisseur propose et que la boutique n'a pas : l'équipe dit oui ou non à chacun. */
export default function AdminNewItems() {
  const [tab, setTab] = useState<CandidateStatus>("new");
  const [search, setSearch] = useState("");
  const [state, setState] = useState<SupplierCatalog | null>(null);
  const [list, setList] = useState<SupplierCandidate[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    admin.supplierCatalog().then(setState).catch((e) => setError(e.message));
    return admin.supplierCandidates(tab, search).then((l) => { setList(l); setError(null); }).catch((e) => setError(e.message));
  }, [tab, search]);
  useEffect(() => { const t = window.setTimeout(load, 250); return () => window.clearTimeout(t); }, [load]);

  const decide = async (ids: string[], status: "new" | "wanted" | "ignored") => {
    setBusy(true);
    try { for (const id of ids) await admin.decideCandidate(id, status); await load(); } catch (e) { setError((e as Error).message); }
    setBusy(false);
  };
  const toggle = async () => {
    if (!state) return;
    setBusy(true);
    try { await admin.setSetting("supplier_catalog.enabled", !state.enabled); await load(); } catch (e) { setError((e as Error).message); }
    setBusy(false);
  };
  const n = (s: CandidateStatus) => state?.counts[s] ?? 0;

  return (
    <>
      <AdminTitle title="Nouveautés du fournisseur">
        {state && <button type="button" className={`btn ${state.enabled ? "btn-outline" : "btn-navy"}`} onClick={toggle} disabled={busy}>{state.enabled ? "Mettre la recherche en pause" : "Activer la recherche"}</button>}
      </AdminTitle>
      <p className="-mt-3 mb-2 max-w-3xl text-sm text-navy-600">
        Une fois par jour, la boutique parcourt le catalogue du fournisseur et range ici les articles qu'elle n'a pas. Rien n'entre dans la boutique sans votre accord : dites oui ou non à chacun.
        Un article retenu n'apparaît pas tout de suite : sa fiche (rayon, photo, description) est créée à la mise à jour suivante du catalogue.
      </p>
      {state && (
        <p className="mb-5 text-sm text-navy-600">
          {state.enabled ? "Recherche active." : "Recherche en pause."} Dernier parcours complet : {day(state.last_full_scan)}.
          {state.scanning_page ? ` Parcours en cours (page ${state.scanning_page}).` : ""}{state.note ? ` Remarque : ${state.note}.` : ""}
        </p>
      )}
      <AdminError error={error} />

      <div className="mb-4 flex flex-wrap items-end gap-3">
        <div className="flex flex-wrap gap-2" role="tablist">
          {TABS.map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={tab === k} className="chip" aria-pressed={tab === k} onClick={() => { setList(null); setTab(k); }}>{l} ({n(k)})</button>)}
        </div>
        <div className="min-w-60 flex-1"><label className="field-label" htmlFor="n-q">Chercher dans cette liste</label><input id="n-q" className="field" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="présentoir, Royal Canin, collier…" /></div>
        {tab === "new" && search.trim() && list && list.length > 0 && (
          <button type="button" className="btn btn-outline" disabled={busy} onClick={() => { if (window.confirm(`Écarter les ${list.length} articles affichés ? Vous pourrez les remettre à trier depuis « Écartés ».`)) decide(list.map((c) => c.id), "ignored"); }}>
            Écarter les {list.length} affichés
          </button>
        )}
      </div>

      {list == null ? <div className="h-32 animate-pulse rounded-[var(--radius-card)] bg-white" aria-busy="true" /> : list.length === 0 ? (
        <p className="rounded-[var(--radius-card)] bg-white p-8 text-center text-navy-600 shadow-[var(--shadow-card)]">{tab === "new" ? "Aucun article à trier." : "Aucun article dans cette liste."}</p>
      ) : (
        <>
          <ul className="grid gap-3 lg:grid-cols-2">
            {list.map((c) => {
              const margin = c.price_millimes && c.cost_millimes ? c.price_millimes - c.cost_millimes : null;
              return (
                <li key={c.id} className="flex gap-4 rounded-[var(--radius-card)] bg-white p-4 shadow-[var(--shadow-card)]">
                  <div className="grid h-24 w-24 shrink-0 place-items-center overflow-hidden rounded-xl bg-sand">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {c.image_url ? <img src={c.image_url} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-full w-full object-contain" /> : <span className="px-2 text-center text-xs text-navy-500">Sans photo</span>}
                  </div>
                  <div className="flex min-w-0 flex-1 flex-col">
                    <p className="font-medium leading-snug">{c.name}</p>
                    <p className="mt-0.5 text-xs text-navy-500">{c.ean ? `Code-barres ${c.ean}` : "Sans code-barres"} · vu le {day(c.first_seen_at)}</p>
                    <dl className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm">
                      <div><dt className="inline text-navy-600">Prix public : </dt><dd className="inline font-semibold tabular-nums">{c.price_millimes ? formatPrice(c.price_millimes) : "inconnu"}</dd></div>
                      <div><dt className="inline text-navy-600">Prix d'achat : </dt><dd className="inline font-semibold tabular-nums">{c.cost_millimes ? formatPrice(c.cost_millimes) : "inconnu"}</dd></div>
                      {margin != null && <div><dt className="inline text-navy-600">Marge : </dt><dd className="inline font-semibold tabular-nums">{formatPrice(margin)} ({Math.round((margin / c.price_millimes!) * 100)} %)</dd></div>}
                      <div><dt className="inline text-navy-600">Chez lui : </dt><dd className="inline font-semibold tabular-nums">{c.stock_qty == null ? "inconnu" : c.stock_qty === 0 ? "rupture" : `${c.stock_qty} ${plural(c.stock_qty, "pièce", "pièces")}`}</dd></div>
                    </dl>
                    <div className="mt-auto flex flex-wrap items-center gap-2 pt-3">
                      {tab === "new" && <><button type="button" className="btn btn-navy" disabled={busy} onClick={() => decide([c.id], "wanted")}>Je le veux</button><button type="button" className="btn btn-outline" disabled={busy} onClick={() => decide([c.id], "ignored")}>Écarter</button></>}
                      {(tab === "wanted" || tab === "ignored") && <button type="button" className="btn btn-outline" disabled={busy} onClick={() => decide([c.id], "new")}>Remettre à trier</button>}
                      <a href={c.supplier_url} target="_blank" rel="noreferrer noopener" className="text-sm font-semibold underline underline-offset-2">Voir sa fiche</a>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
          {list.length === 100 && <p className="mt-3 text-sm text-navy-600">100 articles affichés, les plus récents. Triez-les ou précisez la recherche pour voir les suivants.</p>}
        </>
      )}
    </>
  );
}
