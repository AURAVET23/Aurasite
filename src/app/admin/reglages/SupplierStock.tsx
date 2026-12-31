"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "@/components/ui/Link";
import { admin, type SupplierStock as State, type SupplierStockRow } from "@/lib/admin";
import { plural } from "@/lib/format";

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString("fr-FR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }) : "jamais");

/** Rythmes proposés : temps pour relire tous les articles, et délai minimal entre deux passages qui le donne.
 *  Le lot ne change jamais : un rythme plus doux fait moins de visites chez le fournisseur, pas des visites plus petites. */
const RHYTHMS: [string, number][] = [
  ["Toutes les heures", 100], ["Toutes les 6 heures", 700], ["Toutes les 12 heures", 1420], ["Une fois par jour", 2860], ["Une fois par semaine", 20140],
];
const TICK = 120; // la tâche planifiée se réveille toutes les 2 minutes
const readsPerDay = (seconds: number, batch: number) => Math.round((86400 / (Math.ceil(seconds / TICK) * TICK)) * batch / 10) * 10;
const count = (n: number) => n.toLocaleString("fr-FR");

/** Relevé automatique du stock fournisseur : état, dernier passage, rythme, mise en pause. */
export function SupplierStock({ onError, onSaved }: { onError: (m: string | null) => void; onSaved: (m: string) => void }) {
  const [s, setS] = useState<State | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => admin.supplierStock().then(setS).catch((e) => onError(e.message)), [onError]);
  useEffect(() => { load(); }, [load]);

  const save = async (key: string, value: unknown, done: string) => {
    setBusy(true); onError(null);
    try { await admin.setSetting(key, value); onSaved(done); await load(); } catch (e) { onError((e as Error).message); }
    setBusy(false);
  };
  const toggle = () => s && save("supplier_stock.enabled", !s.enabled,
    s.enabled ? "Relevé du stock fournisseur mis en pause : les disponibilités ne changent plus toutes seules." : "Relevé du stock fournisseur activé.");

  return (
    <section className="mt-6 rounded-[var(--radius-card)] bg-white p-5 shadow-[var(--shadow-card)]" aria-labelledby="r-stock">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="r-stock" className="font-display text-lg font-extrabold">Stock du fournisseur</h2>
          <p className="mt-1 max-w-2xl text-sm text-navy-600">
            La boutique relève toute seule, par petits lots, la quantité que le fournisseur peut livrer. Un article qu'il a s'affiche « En stock », avec sa quantité comme plafond ; un article à zéro passe « En rupture » et ne peut plus être commandé.
          </p>
        </div>
        {s && <span className={`badge ${s.enabled ? "badge-ok" : "badge-wait"}`}>{s.enabled ? "Actif" : "En pause"}</span>}
      </div>

      {!s ? <p className="mt-4 text-sm text-navy-500">Chargement…</p> : (
        <>
          <dl className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              ["Articles suivis", String(s.followed)],
              ["En stock", String(s.available)],
              ["En rupture", String(s.out)],
              ["Pas encore relevés", String(s.never_read)],
            ].map(([k, v]) => (
              <div key={k} className="rounded-xl bg-sand p-3"><dt className="text-xs font-semibold text-navy-600">{k}</dt><dd className="mt-0.5 font-display text-2xl font-extrabold tabular-nums">{v}</dd></div>
            ))}
          </dl>

          <ul className="mt-4 space-y-1 text-sm text-navy-700">
            <li>Dernière lecture réussie : {when(s.last_read)}. Lecture la plus ancienne : {when(s.oldest_read)}.</li>
            <li>Depuis 24 heures : {s.requests_24h > 0 && <>{count(s.requests_24h)} lectures, </>}{plural(s.changes_24h.available, "article redevenu disponible", "articles redevenus disponibles")}, {plural(s.changes_24h.out, "passé en rupture", "passés en rupture")}.</li>
            {s.last_run?.note && <li>Remarque du dernier passage ({when(s.last_run.at)}) : {s.last_run.note}.</li>}
            {s.not_followed > 0 && <li>{plural(s.not_followed, "article n'est pas suivi", "articles ne sont pas suivis")} : articles que vous avez mis « En stock (AURA) », « Temporairement indisponible » ou « N'est plus commercialisé ».</li>}
          </ul>

          {!s.ready && <p className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-600">Le relevé n'est pas encore relié : aucun fournisseur suivi, ou adresse de la fonction non réglée.</p>}
          {s.suspect_24h > 0 && s.last_suspect && (
            <p className="mt-4 rounded-xl bg-coral-50 p-3 text-sm font-medium text-coral-800" role="alert">
              Relevé mis de côté le {when(s.last_suspect.at)} : {s.last_suspect.note} Si le fournisseur est vraiment en rupture sur tous ces articles, prévenez la personne qui gère le site ; sinon, rien à faire, le relevé reprendra tout seul.
            </p>
          )}
          {s.failing_count > 0 && (
            <details className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-600">
              <summary className="cursor-pointer font-semibold">{plural(s.failing_count, "article illisible chez le fournisseur", "articles illisibles chez le fournisseur")} (leur disponibilité n'a pas été modifiée)</summary>
              <ul className="mt-2 space-y-1 text-navy-800">
                {s.failing.map((f) => <li key={f.sku}><span className="font-semibold">{f.sku}</span> · {f.name}{f.label !== "Format unique" ? ` (${f.label})` : ""} : {f.error ?? "erreur"}, {f.fails} fois de suite</li>)}
              </ul>
            </details>
          )}

          <Rhythm key={s.interval_seconds} state={s} busy={busy} onSave={(seconds, label) => save("supplier_stock.min_interval_seconds", seconds, `Rythme du relevé enregistré : ${label.toLowerCase()}.`)} />
          <StockList onError={onError} />

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button type="button" className={`btn ${s.enabled ? "btn-outline" : "btn-navy"}`} onClick={toggle} disabled={busy}>{s.enabled ? "Mettre le relevé en pause" : "Activer le relevé"}</button>
            <p className="max-w-xl text-xs text-navy-600">
              Pour bloquer un article quel que soit le stock du fournisseur, mettez-le « Temporairement indisponible » dans Produits : le relevé n'y touche jamais.
              La recherche quotidienne des nouveaux articles se règle à part, dans <Link href="/admin/nouveautes/" className="font-semibold underline underline-offset-2">Nouveautés fournisseur</Link>.
            </p>
          </div>
        </>
      )}
    </section>
  );
}

/** Choix du rythme, avec ce qu'il représente pour le site du fournisseur. */
function Rhythm({ state, busy, onSave }: { state: State; busy: boolean; onSave: (seconds: number, label: string) => void }) {
  const [value, setValue] = useState(state.interval_seconds);
  const options = RHYTHMS.some(([, seconds]) => seconds === state.interval_seconds) ? RHYTHMS : [...RHYTHMS, ["Rythme particulier", state.interval_seconds] as [string, number]];
  const label = options.find(([, seconds]) => seconds === value)![0];
  return (
    <form className="mt-6 border-t border-line pt-5" onSubmit={(e) => { e.preventDefault(); onSave(value, label); }}>
      <h3 className="font-display font-extrabold">Rythme du relevé</h3>
      <p className="mt-1 max-w-2xl text-sm text-navy-600">
        Plus il est rapide, plus le site du fournisseur est sollicité. Une fois par jour suffit : quand une commande arrive, ses articles sont relus dans les deux minutes, avant votre appel au client.
      </p>
      <div className="mt-3 flex flex-wrap items-end gap-3">
        <div className="min-w-60">
          <label className="field-label" htmlFor="r-stock-rythme">Relire tous les articles</label>
          <select id="r-stock-rythme" className="field" value={value} onChange={(e) => setValue(Number(e.target.value))} aria-describedby="r-stock-rythme-aide">
            {options.map(([l, seconds]) => <option key={seconds} value={seconds}>{l}</option>)}
          </select>
        </div>
        <button type="submit" className="btn btn-outline" disabled={busy || value === state.interval_seconds}>Enregistrer le rythme</button>
      </div>
      <p id="r-stock-rythme-aide" className="mt-2 text-sm text-navy-700" aria-live="polite">
        {label} : environ {count(readsPerDay(value, state.batch))} lectures par jour chez le fournisseur.{!state.enabled && " Rien n'est lu tant que le relevé est en pause."}
      </p>
    </form>
  );
}

const FILTERS: ["all" | "in" | "out", string][] = [["all", "Tous"], ["in", "En stock"], ["out", "En rupture"]];

/** Quantité relevée chez le fournisseur, article par article, avec un lien vers sa fiche pour le chiffre du moment. */
function StockList({ onError }: { onError: (m: string | null) => void }) {
  const [search, setSearch] = useState("");
  const [only, setOnly] = useState<"all" | "in" | "out">("all");
  const [rows, setRows] = useState<SupplierStockRow[] | null>(null);
  useEffect(() => {
    let alive = true;
    const t = window.setTimeout(() => admin.supplierStockList(search, only).then((r) => alive && setRows(r)).catch((e) => alive && onError(e.message)), 300);
    return () => { alive = false; window.clearTimeout(t); };
  }, [search, only, onError]);

  return (
    <div className="mt-6 border-t border-line pt-5">
      <h3 className="font-display font-extrabold">Stock article par article</h3>
      <p className="mt-1 max-w-2xl text-sm text-navy-600">Quantité au dernier relevé. Pour le chiffre de l'instant, ouvrez la fiche du fournisseur.</p>
      <div className="mt-3 flex flex-wrap items-end gap-3">
        <div className="min-w-60 flex-1"><label className="field-label" htmlFor="r-stock-q">Nom du produit ou référence AURA</label><input id="r-stock-q" className="field" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Royal Canin mini, AURA-0230…" /></div>
        <div className="flex gap-2" role="group" aria-label="Filtrer par stock">
          {FILTERS.map(([k, l]) => <button key={k} type="button" className="chip" aria-pressed={only === k} onClick={() => setOnly(k)}>{l}</button>)}
        </div>
      </div>
      {rows == null ? <p className="mt-4 text-sm text-navy-500">Chargement…</p> : rows.length === 0 ? <p className="mt-4 text-sm text-navy-600">Aucun article ne correspond.</p> : (
        <div className="relative mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead><tr className="border-b border-line text-xs text-navy-600"><th className="py-2 pr-3 font-semibold">Article</th><th className="py-2 pl-3 text-right font-semibold sm:pr-3">Quantité</th><th className="hidden px-3 py-2 font-semibold sm:table-cell">Relevé</th><th className="hidden py-2 pl-3 font-semibold sm:table-cell"><span className="sr-only">Fiche</span></th></tr></thead>
            <tbody>
              {rows.map((r) => {
                const v = r.product_variants;
                const sheet = r.supplier_url && <a href={r.supplier_url} target="_blank" rel="noreferrer noopener" className="-my-1 inline-block whitespace-nowrap py-1 font-semibold underline underline-offset-2">Voir sa fiche</a>;
                return (
                  <tr key={r.id} className="border-b border-line align-top">
                    <td className="py-2 pr-3"><span className="font-medium">{v.products.name}</span>{v.label !== "Format unique" && <span className="text-navy-600"> · {v.label}</span>}<span className="block text-xs text-navy-500">{v.sku}</span>
                      <span className="mt-1 flex flex-wrap gap-x-3 text-navy-600 sm:hidden">{when(r.stock_checked_at)} {sheet}</span></td>
                    <td className="py-2 pl-3 text-right font-bold tabular-nums sm:pr-3">{r.stock_seen_qty > 0 ? r.stock_seen_qty : <span className="badge badge-mute">Rupture</span>}</td>
                    <td className="hidden whitespace-nowrap px-3 py-2 text-navy-600 sm:table-cell">{when(r.stock_checked_at)}</td>
                    <td className="hidden py-2 pl-3 sm:table-cell">{sheet}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {rows.length === 50 && <p className="mt-2 text-xs text-navy-600">50 articles affichés, les plus récemment relevés. Précisez la recherche pour en voir d'autres.</p>}
        </div>
      )}
    </div>
  );
}
