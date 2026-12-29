"use client";
import { useCallback, useEffect, useState } from "react";
import { admin, type SupplierStock as State } from "@/lib/admin";
import { plural } from "@/lib/format";

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString("fr-FR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }) : "jamais");

/** Relevé automatique du stock fournisseur : état, dernier passage, mise en pause. */
export function SupplierStock({ onError, onSaved }: { onError: (m: string | null) => void; onSaved: (m: string) => void }) {
  const [s, setS] = useState<State | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => admin.supplierStock().then(setS).catch((e) => onError(e.message)), [onError]);
  useEffect(() => { load(); }, [load]);

  const toggle = async () => {
    if (!s) return;
    setBusy(true); onError(null);
    try {
      await admin.setSetting("supplier_stock.enabled", !s.enabled);
      onSaved(s.enabled ? "Relevé du stock fournisseur mis en pause : les disponibilités ne changent plus toutes seules." : "Relevé du stock fournisseur activé.");
      await load();
    } catch (e) { onError((e as Error).message); }
    setBusy(false);
  };

  return (
    <section className="mt-6 rounded-[var(--radius-card)] bg-white p-5 shadow-[var(--shadow-card)]" aria-labelledby="r-stock">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="r-stock" className="font-display text-lg font-extrabold">Stock du fournisseur</h2>
          <p className="mt-1 max-w-2xl text-sm text-navy-600">
            La boutique relève toute seule, par petits lots, la quantité que le fournisseur peut livrer. Un article qu'il a devient « Disponible sur commande », avec sa quantité comme plafond ; un article à zéro passe « En rupture » et ne peut plus être commandé.
          </p>
        </div>
        {s && <span className={`badge ${s.enabled ? "badge-ok" : "badge-wait"}`}>{s.enabled ? "Actif" : "En pause"}</span>}
      </div>

      {!s ? <p className="mt-4 text-sm text-navy-500">Chargement…</p> : (
        <>
          <dl className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ["Articles suivis", String(s.followed)],
              ["Disponibles sur commande", String(s.available)],
              ["En rupture chez le fournisseur", String(s.out)],
              ["Pas encore relevés", String(s.never_read)],
            ].map(([k, v]) => (
              <div key={k} className="rounded-xl bg-sand p-3"><dt className="text-xs font-semibold text-navy-600">{k}</dt><dd className="mt-0.5 font-display text-2xl font-extrabold tabular-nums">{v}</dd></div>
            ))}
          </dl>

          <ul className="mt-4 space-y-1 text-sm text-navy-700">
            <li>Dernière lecture réussie : {when(s.last_read)}. Lecture la plus ancienne : {when(s.oldest_read)}.</li>
            <li>Depuis 24 heures : {s.changes_24h.available} {plural(s.changes_24h.available, "article redevenu disponible", "articles redevenus disponibles")}, {s.changes_24h.out} {plural(s.changes_24h.out, "passé en rupture", "passés en rupture")}.</li>
            {s.last_run?.note && <li>Remarque du dernier passage ({when(s.last_run.at)}) : {s.last_run.note}.</li>}
            {s.not_followed > 0 && <li>{s.not_followed} {plural(s.not_followed, "article n'est pas suivi", "articles ne sont pas suivis")} : stock AURA, ou article que vous avez mis « Temporairement indisponible » ou « N'est plus commercialisé ».</li>}
          </ul>

          {!s.ready && <p className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-600">Le relevé n'est pas encore relié : aucun fournisseur suivi, ou adresse de la fonction non réglée.</p>}
          {s.suspect_24h > 0 && s.last_suspect && (
            <p className="mt-4 rounded-xl bg-coral-50 p-3 text-sm font-medium text-coral-800" role="alert">
              Relevé mis de côté le {when(s.last_suspect.at)} : {s.last_suspect.note} Si le fournisseur est vraiment en rupture sur tous ces articles, prévenez la personne qui gère le site ; sinon, rien à faire, le relevé reprendra tout seul.
            </p>
          )}
          {s.failing_count > 0 && (
            <details className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-600">
              <summary className="cursor-pointer font-semibold">{s.failing_count} {plural(s.failing_count, "article illisible chez le fournisseur", "articles illisibles chez le fournisseur")} (leur disponibilité n'a pas été modifiée)</summary>
              <ul className="mt-2 space-y-1 text-navy-800">
                {s.failing.map((f) => <li key={f.sku}><span className="font-semibold">{f.sku}</span> · {f.name}{f.label !== "Format unique" ? ` (${f.label})` : ""} : {f.error ?? "erreur"}, {f.fails} fois de suite</li>)}
              </ul>
            </details>
          )}

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button type="button" className={`btn ${s.enabled ? "btn-outline" : "btn-navy"}`} onClick={toggle} disabled={busy}>{s.enabled ? "Mettre le relevé en pause" : "Activer le relevé"}</button>
            <p className="max-w-xl text-xs text-navy-600">Pour bloquer un article quel que soit le stock du fournisseur, mettez-le « Temporairement indisponible » dans Produits : le relevé n'y touche jamais, pas plus qu'au stock AURA.</p>
          </div>
        </>
      )}
    </section>
  );
}
