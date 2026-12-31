/* eslint-disable @next/next/no-img-element */
"use client";
import { useEffect, useState } from "react";
import Link from "@/components/ui/Link";
import { BellRing, Trash2 } from "lucide-react";
import { asset } from "@/lib/config";
import { backend, type StockAlertItem } from "@/lib/backend";
import { dateFr } from "@/components/account/OrderCard";
import { LoadError } from "@/components/account/LoadError";

const thumb = (file: string | null) => (file ? asset(`/media/p/s/${file.replace(/\.[^.]+$/, "")}.webp`) : asset("/brand/photo-a-venir.webp"));

export default function AlertsPage() {
  const [list, setList] = useState<StockAlertItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const load = () => { setFailed(false); return backend.myAlerts().then(setList).catch(() => setFailed(true)); };
  useEffect(() => { load(); }, []);

  async function remove(a: StockAlertItem) {
    setBusy(a.id); setError(null);
    try { await backend.deleteAlert(a.id); setList((l) => (l ?? []).filter((x) => x.id !== a.id)); }
    catch { setError("L'alerte n'a pas pu être retirée. Réessayez."); }
    finally { setBusy(null); }
  }
  const waiting = (list ?? []).filter((a) => !a.notifiedAt);
  const done = (list ?? []).filter((a) => a.notifiedAt);

  const row = (a: StockAlertItem) => (
    <li key={a.id} className="flex items-center gap-4 rounded-[var(--radius-card)] bg-white p-4 shadow-[var(--shadow-card)]">
      <img src={thumb(a.image)} alt="" width={64} height={64} loading="lazy" className="h-16 w-16 shrink-0 rounded-xl bg-sand object-contain p-1" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">
          {a.slug ? <Link href={`/p/${a.slug}/`} className="hover:text-coral-700 hover:underline">{a.productName}</Link> : a.productName}
          {a.label !== "Format unique" && <span className="font-normal text-navy-600"> – {a.label}</span>}
        </p>
        <p className="mt-1 text-xs text-navy-500">{a.notifiedAt ? `De retour : nous vous avons prévenu le ${dateFr(a.notifiedAt)}` : `Demandée le ${dateFr(a.createdAt)}`}</p>
        {a.notifiedAt && a.slug && <Link href={`/p/${a.slug}/`} className="btn btn-outline btn-sm mt-3">Voir le produit</Link>}
      </div>
      <button type="button" onClick={() => remove(a)} disabled={busy === a.id} aria-label={`${a.notifiedAt ? "Retirer de la liste" : "Ne plus me prévenir pour"} ${a.productName}`} title={a.notifiedAt ? "Retirer de la liste" : "Ne plus me prévenir"} className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-navy-600 hover:bg-navy-50 hover:text-coral-700 disabled:opacity-50">
        <Trash2 size={18} aria-hidden />
      </button>
    </li>
  );

  return (
    <div>
      <h1 className="text-3xl font-extrabold">Mes alertes</h1>
      <p className="mt-2 max-w-2xl text-sm text-navy-600">Les produits indisponibles pour lesquels vous avez demandé à être prévenu. Dès leur retour, vous recevez un e-mail et une notification dans votre compte.</p>
      {error && <p className="field-error" role="alert">{error}</p>}
      {failed ? <LoadError onRetry={load} /> : list == null ? <div className="mt-6 h-32 animate-pulse rounded-[var(--radius-card)] bg-white" aria-busy="true" /> : list.length === 0 ? (
        <div className="mt-6 flex max-w-2xl items-start gap-4 rounded-[var(--radius-card)] bg-white p-6 shadow-[var(--shadow-card)]">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-peach text-coral-700"><BellRing size={22} aria-hidden /></span>
          <div>
            <p className="font-display font-bold">Aucune alerte en cours</p>
            <p className="mt-1 text-sm text-navy-600">Sur la fiche d'un produit indisponible, le bouton « Me prévenir » enregistre votre demande. Elle apparaît ensuite ici.</p>
          </div>
        </div>
      ) : (
        <>
          {waiting.length > 0 && (
            <section aria-labelledby="al-wait" className="mt-6">
              <h2 id="al-wait" className="font-display text-xl font-extrabold">En attente du retour</h2>
              <ul className="mt-3 space-y-3">{waiting.map(row)}</ul>
            </section>
          )}
          {done.length > 0 && (
            <section aria-labelledby="al-done" className="mt-8">
              <h2 id="al-done" className="font-display text-xl font-extrabold">De retour en boutique</h2>
              <ul className="mt-3 space-y-3">{done.map(row)}</ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}
