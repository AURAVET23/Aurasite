"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Printer, RefreshCw } from "lucide-react";
import { admin, type PrepItem, type PrepOrder } from "@/lib/admin";
import { ORDER_STATUS } from "@/lib/backend/types";
import { AdminError, AdminTitle } from "@/components/admin/AdminShell";

type Filter = "all" | PrepOrder["status"];
const FILTERS: [Filter, string][] = [["all", "Tout"], ["confirmed", "Confirmées, à lancer"], ["awaiting_supplier", "Attendues du fournisseur"], ["preparing", "En préparation"]];
const NO_SUPPLIER = "Fournisseur non renseigné";
const day = (iso: string) => new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
const article = (i: Pick<PrepItem, "name" | "variant_label">) => `${i.name}${i.variant_label && i.variant_label !== "Format unique" ? ` – ${i.variant_label}` : ""}`;

interface Line extends PrepItem { orders: { number: string; qty: number }[] }

/** Ce que l'équipe doit sortir du stock ou commander au fournisseur pour honorer les commandes confirmées. */
export default function AdminPreparation() {
  const [orders, setOrders] = useState<PrepOrder[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [view, setView] = useState<"articles" | "commandes">("articles");
  const load = useCallback(() => admin.toPrepare().then((o) => { setOrders(o); setError(null); }).catch((e) => setError(e.message)), []);
  useEffect(() => { load(); }, [load]);

  const shown = useMemo(() => (orders ?? []).filter((o) => filter === "all" || o.status === filter), [orders, filter]);
  // Une ligne par article, toutes commandes confondues, rangée par fournisseur : c'est la liste d'achat.
  const groups = useMemo(() => {
    const lines = new Map<string, Line>();
    for (const o of shown) for (const i of o.order_items) {
      const l = lines.get(i.sku);
      if (l) { l.quantity += i.quantity; l.orders.push({ number: o.number, qty: i.quantity }); }
      else lines.set(i.sku, { ...i, orders: [{ number: o.number, qty: i.quantity }] });
    }
    const bySupplier = new Map<string, Line[]>();
    for (const l of lines.values()) { const k = l.supplier ?? NO_SUPPLIER; bySupplier.set(k, [...(bySupplier.get(k) ?? []), l]); }
    return [...bySupplier.entries()].sort(([a], [b]) => (a === NO_SUPPLIER ? 1 : b === NO_SUPPLIER ? -1 : a.localeCompare(b, "fr")))
      .map(([name, ls]) => ({ name, lines: ls.sort((a, b) => a.name.localeCompare(b.name, "fr")) }));
  }, [shown]);
  const units = shown.reduce((n, o) => n + o.order_items.reduce((m, i) => m + i.quantity, 0), 0);

  return (
    <>
      <AdminTitle title="À préparer">
        <div className="flex gap-2 print:hidden">
          <button type="button" className="btn btn-outline btn-sm" onClick={load}><RefreshCw size={15} aria-hidden /> Actualiser</button>
          <button type="button" className="btn btn-navy btn-sm" onClick={() => window.print()} disabled={!shown.length}><Printer size={15} aria-hidden /> Imprimer la liste</button>
        </div>
      </AdminTitle>
      <p className="-mt-3 mb-5 max-w-3xl text-sm text-navy-600 print:hidden">Les articles des commandes confirmées avec le client et pas encore expédiées : ce qu'il faut sortir du stock ou commander au fournisseur. Les commandes de test n'y figurent pas.</p>
      <AdminError error={error} />
      <div className="mb-4 flex flex-wrap items-center gap-2 print:hidden">
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filtrer par état">
          {FILTERS.map(([k, l]) => {
            const n = k === "all" ? orders?.length : orders?.filter((o) => o.status === k).length;
            return <button key={k} type="button" role="tab" aria-selected={filter === k} aria-current={filter === k ? "true" : undefined} className="chip" onClick={() => setFilter(k)}>{l}{n != null ? ` (${n})` : ""}</button>;
          })}
        </div>
        <div className="ml-auto flex gap-2" role="tablist" aria-label="Présentation">
          <button type="button" role="tab" aria-selected={view === "articles"} aria-current={view === "articles" ? "true" : undefined} className="chip" onClick={() => setView("articles")}>Par article</button>
          <button type="button" role="tab" aria-selected={view === "commandes"} aria-current={view === "commandes" ? "true" : undefined} className="chip" onClick={() => setView("commandes")}>Par commande</button>
        </div>
      </div>

      {orders == null ? (!error && <div className="h-40 animate-pulse rounded-[var(--radius-card)] bg-white" aria-busy="true" />) : shown.length === 0 ? (
        <p className="rounded-[var(--radius-card)] bg-white p-8 text-center text-navy-600 shadow-[var(--shadow-card)]">{orders.length ? "Aucune commande dans cet état." : "Rien à préparer : aucune commande confirmée en attente."}</p>
      ) : (
        <>
          <p className="mb-4 text-sm font-semibold text-navy-800">{units} article{units > 1 ? "s" : ""} pour {shown.length} commande{shown.length > 1 ? "s" : ""}<span className="hidden font-normal print:inline"> — liste du {new Date().toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })}</span></p>
          {view === "articles" ? (
            <div className="space-y-5">
              {groups.map((g) => (
                <section key={g.name} className="overflow-x-auto rounded-[var(--radius-card)] bg-white shadow-[var(--shadow-card)] print:break-inside-avoid print:shadow-none" aria-label={g.name}>
                  <h2 className="border-b border-line px-5 py-3 font-display font-bold">{g.name} <span className="text-sm font-normal text-navy-500">· {g.lines.reduce((n, l) => n + l.quantity, 0)} article{g.lines.reduce((n, l) => n + l.quantity, 0) > 1 ? "s" : ""}</span></h2>
                  <table className="w-full min-w-[44rem] text-sm">
                    <thead><tr className="border-b border-line text-left text-xs font-semibold text-navy-500"><th className="p-3 pl-5" scope="col">Qté</th><th className="p-3" scope="col">Article</th><th className="p-3" scope="col">Réf. fournisseur</th><th className="p-3" scope="col">Stock AURA</th><th className="p-3 pr-5" scope="col">Commandes</th></tr></thead>
                    <tbody>
                      {g.lines.map((l) => (
                        <tr key={l.sku} className="border-b border-line align-top last:border-0">
                          <td className="p-3 pl-5 font-display text-base font-extrabold tabular-nums">{l.quantity}</td>
                          <td className="p-3"><span className="font-medium">{article(l)}</span><br /><span className="text-xs text-navy-500">{l.sku}</span></td>
                          <td className="p-3 tabular-nums">{l.supplier_ref ?? "—"}</td>
                          <td className="p-3"><Stock l={l} /></td>
                          <td className="p-3 pr-5 text-xs text-navy-700">{l.orders.map((o) => `${o.number}${l.orders.length > 1 || o.qty > 1 ? ` (${o.qty})` : ""}`).join(", ")}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </section>
              ))}
            </div>
          ) : (
            <ul className="grid gap-4 lg:grid-cols-2 print:block">
              {shown.map((o) => (
                <li key={o.id} className="rounded-[var(--radius-card)] bg-white p-5 shadow-[var(--shadow-card)] print:mb-4 print:break-inside-avoid print:shadow-none">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                    <h2 className="font-display font-bold">{o.number} <span className="text-sm font-normal text-navy-600">· {o.customer_first_name} {o.customer_last_name}</span></h2>
                    <span className="text-xs text-navy-500">{day(o.created_at)} · {o.delivery_method === "pickup" ? "Retrait" : "Livraison"} · {ORDER_STATUS[o.status].label}</span>
                  </div>
                  <ul className="mt-3 divide-y divide-line text-sm">
                    {o.order_items.map((i) => (
                      <li key={i.sku} className="flex gap-3 py-2"><span className="w-7 shrink-0 font-display font-extrabold tabular-nums">{i.quantity}</span><span className="min-w-0 flex-1"><span className="font-medium">{article(i)}</span><br /><span className="text-xs text-navy-500">{i.sku}{i.supplier ? ` · ${i.supplier}` : ""}</span></span><span className="shrink-0"><Stock l={i} /></span></li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </>
  );
}

/** Peut-on servir cet article depuis le stock d'AURA, ou faut-il le commander ? */
function Stock({ l }: { l: PrepItem }) {
  if (l.availability == null) return <span className="badge badge-mute">Article retiré</span>;
  if (l.availability === "in_stock" || l.availability === "consignment") {
    const have = l.stock_qty ?? 0;
    return have >= l.quantity ? <span className="badge badge-ok">En stock : {have}</span> : <span className="badge badge-wait">Stock : {have}, manque {l.quantity - have}</span>;
  }
  if (l.availability === "supplier" || l.availability === "on_order") return <span className="badge badge-wait">À commander</span>;
  return <span className="badge badge-mute">Indisponible</span>;
}
