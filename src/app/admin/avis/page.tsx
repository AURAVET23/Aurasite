"use client";
import { useEffect, useState } from "react";
import { admin, type AdminReview } from "@/lib/admin";
import { Stars } from "@/components/product/ProductReviews";
import { AdminError, AdminTitle } from "@/components/admin/AdminShell";

type Tab = "pending" | "approved" | "rejected";
const TABS: [Tab, string][] = [["pending", "À valider"], ["approved", "Publiés"], ["rejected", "Refusés"]];

export default function AdminReviews() {
  const [tab, setTab] = useState<Tab>("pending");
  const [list, setList] = useState<AdminReview[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = (t: Tab) => { setList(null); admin.reviews(t).then(setList).catch((e) => setError(e.message)); };
  useEffect(() => { load(tab); }, [tab]);
  const act = (id: string, status: "approved" | "rejected") => admin.moderate(id, status).then(() => load(tab)).catch((e) => setError(e.message));
  return (
    <>
      <AdminTitle title="Avis clients" />
      <p className="-mt-3 mb-5 max-w-3xl text-sm text-navy-600">Seuls les clients ayant reçu un produit peuvent le noter. Un avis n'apparaît sur la boutique qu'après votre validation. Refusez uniquement ce qui est injurieux ou hors sujet, pas ce qui est critique.</p>
      <AdminError error={error} />
      <div className="mb-4 flex gap-2" role="tablist">{TABS.map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={tab === k} aria-current={tab === k ? "true" : undefined} className="chip" onClick={() => setTab(k)}>{l}</button>)}</div>
      {list == null ? <div className="h-32 animate-pulse rounded-[var(--radius-card)] bg-white" aria-busy="true" /> : list.length === 0 ? (
        <p className="rounded-[var(--radius-card)] bg-white p-8 text-center text-navy-600 shadow-[var(--shadow-card)]">{tab === "pending" ? "Aucun avis en attente." : "Aucun avis dans cette liste."}</p>
      ) : (
        <ul className="space-y-3">
          {list.map((r) => (
            <li key={r.id} className="rounded-[var(--radius-card)] bg-white p-5 shadow-[var(--shadow-card)]">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div><Stars value={r.rating} /><p className="mt-1 text-sm font-medium">{r.products?.name ?? "Produit supprimé"}</p></div>
                <time className="text-xs text-navy-500" dateTime={r.created_at}>{new Date(r.created_at).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })}</time>
              </div>
              {r.title && <p className="mt-3 font-display font-bold">{r.title}</p>}
              {r.body && <p className="mt-1 text-[0.9375rem] leading-relaxed text-navy-700">{r.body}</p>}
              <div className="mt-4 flex gap-2">
                {tab !== "approved" && <button type="button" className="btn btn-navy btn-sm" onClick={() => act(r.id, "approved")}>Publier</button>}
                {tab !== "rejected" && <button type="button" className="btn btn-outline btn-sm" onClick={() => act(r.id, "rejected")}>{tab === "approved" ? "Retirer de la boutique" : "Refuser"}</button>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
