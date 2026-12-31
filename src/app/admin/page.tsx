"use client";
import { useEffect, useState } from "react";
import Link from "@/components/ui/Link";
import { admin, type Dashboard } from "@/lib/admin";
import { ORDER_STATUS, type OrderStatus } from "@/lib/backend/types";
import { formatPrice } from "@/lib/format";
import { AdminError, AdminTitle } from "@/components/admin/AdminShell";

const TODO: OrderStatus[] = ["new", "pending_confirmation", "confirmed", "preparing", "awaiting_supplier", "ready_to_ship", "shipped"];

export default function AdminHome() {
  const [d, setD] = useState<Dashboard | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const load = () => admin.dashboard().then(setD).catch((e) => setError(e.message));
    load();
    const t = setInterval(load, 60_000); // les nouvelles commandes apparaissent sans recharger
    return () => clearInterval(t);
  }, []);
  if (!d) return <><AdminTitle title="Tableau de bord" /><AdminError error={error} />{!error && <div className="h-64 animate-pulse rounded-[var(--radius-card)] bg-white" aria-busy="true" />}</>;
  const m = d.last_30d;
  const rate = (n: number, of: number) => (of ? `${Math.round((n / of) * 100)} %` : "—");
  const max = Math.max(1, ...d.daily.map((x) => x.orders));
  const toProcess = (d.by_status.new ?? 0) + (d.by_status.pending_confirmation ?? 0);

  return (
    <>
      <AdminTitle title="Tableau de bord" />
      {toProcess > 0 && (
        <Link href="/admin/commandes/" className="mb-6 flex items-center justify-between gap-4 rounded-[var(--radius-card)] bg-coral-500 p-5 font-display font-bold text-navy-950">
          <span>{toProcess} commande{toProcess > 1 ? "s" : ""} à appeler pour confirmation</span><span className="underline underline-offset-4">Traiter</span>
        </Link>
      )}

      <section aria-labelledby="k-etat">
        <h2 id="k-etat" className="mb-3 font-display text-lg font-extrabold">Commandes en cours</h2>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-7">
          {TODO.map((s) => (
            <li key={s} className="rounded-2xl bg-white p-4 shadow-[var(--shadow-card)]">
              <p className="font-display text-2xl font-extrabold tabular-nums">{d.by_status[s] ?? 0}</p>
              <p className="text-xs font-medium text-navy-600">{ORDER_STATUS[s].label}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-8" aria-labelledby="k-30">
        <h2 id="k-30" className="mb-1 font-display text-lg font-extrabold">Les 30 derniers jours</h2>
        <p className="mb-3 text-sm text-navy-600">Avec le paiement à la livraison, seule une commande livrée est une vente : les trois montants sont distincts.</p>
        <ul className="grid gap-3 sm:grid-cols-3">
          <li className="rounded-2xl bg-white p-5 shadow-[var(--shadow-card)]"><p className="text-sm font-semibold text-navy-600">Passées</p><p className="font-display text-2xl font-extrabold tabular-nums">{formatPrice(m.placed_total)}</p><p className="text-sm text-navy-600">{m.placed_count} commande{m.placed_count > 1 ? "s" : ""}</p></li>
          <li className="rounded-2xl bg-white p-5 shadow-[var(--shadow-card)]"><p className="text-sm font-semibold text-navy-600">Confirmées</p><p className="font-display text-2xl font-extrabold tabular-nums">{formatPrice(m.confirmed_total)}</p><p className="text-sm text-navy-600">{m.confirmed_count} · {rate(m.confirmed_count, m.placed_count)} des passées</p></li>
          <li className="rounded-2xl bg-leaf-50 p-5"><p className="text-sm font-semibold text-leaf-600">Livrées (chiffre réel)</p><p className="font-display text-2xl font-extrabold tabular-nums">{formatPrice(m.delivered_total)}</p><p className="text-sm text-navy-700">{m.delivered_count} · {rate(m.delivered_count, m.placed_count)} des passées</p></li>
        </ul>
        <p className="mt-3 text-sm text-navy-600">Refusées à la livraison : {m.refused_count} · Annulées : {m.cancelled_count} · Retournées : {m.returned_count} · Aujourd'hui : {d.today.orders} commande{d.today.orders > 1 ? "s" : ""} ({formatPrice(d.today.total)})</p>
      </section>

      <div className="mt-8 grid gap-6 xl:grid-cols-2">
        <section className="rounded-[var(--radius-card)] bg-white p-5 shadow-[var(--shadow-card)]" aria-labelledby="k-jours">
          <h2 id="k-jours" className="font-display text-lg font-extrabold">Commandes par jour (14 jours)</h2>
          <ol className="mt-4 flex h-36 items-end gap-1.5" aria-label="Nombre de commandes par jour">
            {d.daily.map((x) => (
              <li key={x.day} className="flex flex-1 flex-col items-center justify-end gap-1" title={`${new Date(x.day).toLocaleDateString("fr-FR", { day: "numeric", month: "short" })} : ${x.orders} commande(s), ${formatPrice(x.total)}`}>
                <span className="text-[0.6875rem] font-semibold tabular-nums text-navy-600">{x.orders || ""}</span>
                <span className="w-full rounded-t-md bg-navy-900" style={{ height: `${Math.max(2, (x.orders / max) * 100)}%`, opacity: x.orders ? 1 : 0.15 }} />
                <span className="text-[0.625rem] text-navy-500">{new Date(x.day).getDate()}</span>
              </li>
            ))}
          </ol>
        </section>
        <section className="rounded-[var(--radius-card)] bg-white p-5 shadow-[var(--shadow-card)]" aria-labelledby="k-top">
          <h2 id="k-top" className="font-display text-lg font-extrabold">Produits les plus commandés (30 jours)</h2>
          {d.top_products.length === 0 ? <p className="mt-3 text-sm text-navy-600">Aucune commande sur la période.</p> : (
            <ol className="mt-3 divide-y divide-line text-sm">
              {d.top_products.map((t) => <li key={t.name} className="flex items-center justify-between gap-4 py-2"><span className="line-clamp-1">{t.name}</span><span className="shrink-0 font-semibold tabular-nums">{t.quantity} · {formatPrice(t.total)}</span></li>)}
            </ol>
          )}
        </section>
      </div>

      <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <li><Link href="/admin/avis/" className="block rounded-2xl bg-white p-4 shadow-[var(--shadow-card)]"><p className="font-display text-2xl font-extrabold">{d.pending_reviews}</p><p className="text-xs font-medium text-navy-600">Avis à valider</p></Link></li>
        <li><Link href="/admin/reglages/#alertes" className="block rounded-2xl bg-white p-4 shadow-[var(--shadow-card)]"><p className="font-display text-2xl font-extrabold">{d.open_stock_alerts}</p><p className="text-xs font-medium text-navy-600">Demandes « prévenez-moi »</p></Link></li>
        <li><Link href="/admin/clients/" className="block rounded-2xl bg-white p-4 shadow-[var(--shadow-card)]"><p className="font-display text-2xl font-extrabold">{d.customers}</p><p className="text-xs font-medium text-navy-600">Comptes clients</p></Link></li>
        <li className="rounded-2xl bg-white p-4 shadow-[var(--shadow-card)]"><p className="font-display text-2xl font-extrabold">{d.newsletter}</p><p className="text-xs font-medium text-navy-600">Inscrits aux e-mails</p></li>
      </ul>
    </>
  );
}
