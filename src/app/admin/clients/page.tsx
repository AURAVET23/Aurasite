"use client";
import { useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";
import { admin, type Customer } from "@/lib/admin";
import { formatPrice } from "@/lib/format";
import { AdminError, AdminTitle } from "@/components/admin/AdminShell";

export default function AdminCustomers() {
  const [list, setList] = useState<Customer[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  useEffect(() => { admin.customers().then(setList).catch((e) => setError(e.message)); }, []);
  const rows = useMemo(() => (list ?? []).filter((c) => `${c.first_name} ${c.last_name} ${c.email} ${c.phone}`.toLowerCase().includes(q.trim().toLowerCase())), [list, q]);
  const d = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" }) : "—");
  return (
    <>
      <AdminTitle title="Clients" />
      <p className="-mt-3 mb-5 text-sm text-navy-600">Les clients ayant créé un compte. Les commandes passées sans compte se retrouvent dans « Commandes ».</p>
      <AdminError error={error} />
      <label className="relative mb-4 block w-full sm:w-80">
        <span className="sr-only">Rechercher un client</span>
        <Search size={17} aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-navy-500" />
        <input className="field !min-h-10 !pl-10" placeholder="Nom, e-mail ou téléphone" value={q} onChange={(e) => setQ(e.target.value)} />
      </label>
      {list == null ? <div className="h-40 animate-pulse rounded-[var(--radius-card)] bg-white" aria-busy="true" /> : rows.length === 0 ? (
        <p className="rounded-[var(--radius-card)] bg-white p-8 text-center text-navy-600 shadow-[var(--shadow-card)]">{list.length ? "Aucun client ne correspond." : "Aucun compte client pour le moment."}</p>
      ) : (
        <div className="overflow-x-auto rounded-[var(--radius-card)] bg-white shadow-[var(--shadow-card)]">
          <table className="w-full min-w-[46rem] text-sm">
            <thead><tr className="border-b border-line text-left text-xs font-semibold text-navy-500"><th className="p-3 pl-5" scope="col">Client</th><th className="p-3" scope="col">Contact</th><th className="p-3" scope="col">Inscrit le</th><th className="p-3 text-right" scope="col">Commandes</th><th className="p-3 text-right" scope="col">Montant livré</th><th className="p-3" scope="col">Animaux</th><th className="p-3 pr-5" scope="col">E-mails</th></tr></thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.id} className="border-b border-line last:border-0">
                  <td className="p-3 pl-5 font-medium">{[c.first_name, c.last_name].filter(Boolean).join(" ") || "—"}</td>
                  <td className="p-3"><a href={`mailto:${c.email}`} className="hover:underline">{c.email}</a>{c.phone && <><br /><a href={`tel:${c.phone}`} className="text-xs tabular-nums text-navy-600 hover:underline">{c.phone}</a></>}</td>
                  <td className="p-3">{d(c.created_at)}</td>
                  <td className="p-3 text-right tabular-nums">{c.orders_count}{c.last_order_at && <><br /><span className="text-xs text-navy-500">dernière : {d(c.last_order_at)}</span></>}</td>
                  <td className="p-3 text-right font-semibold tabular-nums">{formatPrice(Number(c.delivered_total))}</td>
                  <td className="p-3 tabular-nums">{c.pets_count}</td>
                  <td className="p-3 pr-5">{c.marketing_email ? <span className="badge badge-ok">Accepte</span> : <span className="badge badge-mute">Non</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
