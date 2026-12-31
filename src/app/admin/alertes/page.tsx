"use client";
import { useState } from "react";
import { MessageCircle, Phone } from "lucide-react";
import { admin, type StockAlert } from "@/lib/admin";
import { AVAILABILITY, STAFF_AVAILABILITY } from "@/lib/availability";
import { AdminError, AdminMore, AdminTitle } from "@/components/admin/AdminShell";
import { useAnswer } from "@/components/admin/useAnswer";

const PAGE = 100;
const day = (iso: string) => new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
const tel = (p: string) => p.replace(/^\+216/, "").replace(/(\d{2})(\d{3})(\d{3})/, "$1 $2 $3");

/** Clients qui attendent le retour d'un article : ceux à rappeler, et ceux que la base prévient toute seule. */
export default function AdminAlerts() {
  return (
    <>
      <AdminTitle title="Demandes « prévenez-moi »" />
      <p className="-mt-3 mb-5 max-w-3xl text-sm text-navy-600">Les clients qui attendent le retour d'un article. Les articles déjà revenus sont en tête de liste.</p>
      <Waiting phone title="À rappeler" empty="Personne à rappeler.">Ces personnes n'ont laissé qu'un téléphone : aucun message ne part tout seul. Appelez-les quand l'article est revenu, puis classez la demande.</Waiting>
      <Waiting phone={false} title="Prévenus automatiquement" empty="Aucune demande en attente.">Ces personnes reçoivent un e-mail dès que l'article est de nouveau en vente, et une notification dans leur compte si elles en ont un. La demande quitte alors cette liste : vous n'avez rien à faire.</Waiting>
    </>
  );
}

function Waiting({ phone, title, empty, children }: { phone: boolean; title: string; empty: string; children: React.ReactNode }) {
  const [limit, setLimit] = useState(PAGE);
  const { data, error: unread, reload } = useAnswer("demandes", () => admin.stockAlerts(phone, limit), { size: limit });
  const [error, setError] = useState<string | null>(null);
  const close = (a: StockAlert) => {
    if (confirm(`Classer la demande du ${tel(a.phone ?? "")} ? Elle quittera cette liste.`)) admin.closeStockAlert(a.id).then(() => setError(null), (e) => setError(e.message)).then(reload);
  };
  const id = phone ? "al-tel" : "al-auto";
  return (
    <section className="mb-6 rounded-[var(--radius-card)] bg-white p-5 shadow-[var(--shadow-card)]" aria-labelledby={id}>
      <h2 id={id} className="font-display text-lg font-extrabold">{title}{data && data.total > 0 ? ` (${data.total})` : ""}</h2>
      <p className="mt-1 max-w-2xl text-sm text-navy-600">{children}</p>
      <div className="mt-3"><AdminError error={error ?? unread} /></div>
      {data == null ? (!unread && <div className="h-24 animate-pulse rounded-xl bg-sand" aria-busy="true" />) : data.rows.length === 0 ? <p className="text-sm text-navy-700">{empty}</p> : (
        <ul className="divide-y divide-line text-sm">
          {data.rows.map((a) => {
            const v = a.product_variants, name = v?.products?.name ?? "Article supprimé";
            const back = v != null && v.is_active && v.products?.status === "published" && AVAILABILITY[v.availability].orderable;
            return (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
                <div className="min-w-0 flex-1 basis-64">
                  <p><span className="font-medium">{name}</span>{v && <span className="text-navy-600"> – {v.label} ({v.sku})</span>}</p>
                  <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-navy-500">
                    {v && <span className={`badge ${back ? "badge-ok" : "badge-mute"}`}>{!v.is_active || v.products?.status !== "published" ? "Retiré de la boutique" : STAFF_AVAILABILITY[v.availability]}</span>}
                    demandé le {day(a.created_at)}
                  </p>
                </div>
                {phone && a.phone ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <a href={`tel:${a.phone}`} className={`btn btn-sm ${back ? "btn-primary" : "btn-outline"}`}><Phone size={15} aria-hidden /> {tel(a.phone)}</a>
                    <a href={`https://wa.me/${a.phone.replace("+", "")}?text=${encodeURIComponent(`Bonjour, ici AURA PET SHOP au sujet de l'article que vous attendez : ${name}.`)}`} target="_blank" rel="noopener" className="btn btn-outline btn-sm"><MessageCircle size={15} aria-hidden /> WhatsApp</a>
                    <button type="button" className="btn btn-navy btn-sm" onClick={() => close(a)}>Classer</button>
                  </div>
                ) : <span className="wrap-anywhere text-navy-700">{a.email ?? "Client connecté"}</span>}
              </li>
            );
          })}
        </ul>
      )}
      {data && <AdminMore shown={data.rows.length} total={data.total} what="demandes affichées" onMore={() => setLimit(limit + PAGE)} />}
    </section>
  );
}
