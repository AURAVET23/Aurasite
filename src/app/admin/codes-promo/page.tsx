"use client";
import { useState } from "react";
import { Trash2 } from "lucide-react";
import { admin, parsePrice, priceInput, type PromoCode } from "@/lib/admin";
import { formatPrice } from "@/lib/format";
import { AdminError, AdminTitle, useAdmin } from "@/components/admin/AdminShell";
import { useAnswer } from "@/components/admin/useAnswer";

const KIND = { percent: "Pourcentage", fixed: "Montant fixe", free_shipping: "Livraison offerte" } as const;
const blank = { code: "", kind: "percent" as PromoCode["kind"], value: "", min: "", ends: "", limit: "" };
const describe = (p: PromoCode) => (p.kind === "percent" ? `− ${p.value} %` : p.kind === "fixed" ? `− ${formatPrice(p.value)}` : "Livraison offerte");

export default function AdminPromos() {
  const { role } = useAdmin();
  const { data: list, error: unread, reload: load } = useAnswer("codes", admin.promoCodes);
  const [error, setError] = useState<string | null>(null);
  const [f, setF] = useState(blank);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    const code = f.code.trim().toUpperCase();
    if (!/^[A-Z0-9_-]{3,24}$/.test(code)) return setError("Le code doit faire 3 à 24 caractères : lettres, chiffres, tiret.");
    let value = 0;
    if (f.kind === "percent") { value = Number(f.value); if (!Number.isInteger(value) || value < 1 || value > 90) return setError("Le pourcentage doit être un entier entre 1 et 90."); }
    if (f.kind === "fixed") { const m = parsePrice(f.value); if (m == null || m <= 0) return setError("Indiquez le montant de la remise, par exemple 5,000."); value = m; }
    const min = f.min.trim() ? parsePrice(f.min) : 0;
    if (min == null) return setError("Minimum de commande : saisissez un montant, par exemple 50,000.");
    const limit = f.limit.trim() ? Number(f.limit) : null;
    if (limit != null && (!Number.isInteger(limit) || limit < 1)) return setError("Le nombre d'utilisations doit être un entier positif.");
    try { await admin.savePromo({ code, kind: f.kind, value, min_order_millimes: min, ends_at: f.ends ? new Date(f.ends + "T23:59:59").toISOString() : null, usage_limit: limit }); setF(blank); setError(null); load(); }
    catch (err) { setError(/duplicate|unique/i.test((err as Error).message) ? "Ce code existe déjà." : (err as Error).message); }
  }

  return (
    <>
      <AdminTitle title="Codes promo" />
      <AdminError error={error ?? unread} />
      <form onSubmit={create} className="mb-6 rounded-[var(--radius-card)] bg-white p-5 shadow-[var(--shadow-card)]">
        <h2 className="font-display text-lg font-extrabold">Nouveau code</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-6">
          <div><label className="field-label" htmlFor="pc-code">Code</label><input id="pc-code" className="field uppercase" value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} placeholder="BIENVENUE10" /></div>
          <div><label className="field-label" htmlFor="pc-kind">Type</label><select id="pc-kind" className="field" aria-describedby="pc-aide" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as PromoCode["kind"], value: "" })}>{Object.entries(KIND).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
          <div><label className="field-label" htmlFor="pc-value">{f.kind === "percent" ? "Remise (%)" : f.kind === "fixed" ? "Remise (DT)" : "Valeur"}</label><input id="pc-value" className="field" inputMode="decimal" disabled={f.kind === "free_shipping"} value={f.kind === "free_shipping" ? "" : f.value} onChange={(e) => setF({ ...f, value: e.target.value })} placeholder={f.kind === "percent" ? "10" : f.kind === "fixed" ? "5,000" : "—"} /></div>
          <div><label className="field-label" htmlFor="pc-min">Minimum d'achat (DT)</label><input id="pc-min" className="field" inputMode="decimal" value={f.min} onChange={(e) => setF({ ...f, min: e.target.value })} placeholder="Aucun" /></div>
          <div><label className="field-label" htmlFor="pc-ends">Valable jusqu'au</label><input id="pc-ends" type="date" className="field" value={f.ends} onChange={(e) => setF({ ...f, ends: e.target.value })} /></div>
          <div><label className="field-label" htmlFor="pc-limit">Utilisations max.</label><input id="pc-limit" className="field" inputMode="numeric" value={f.limit} onChange={(e) => setF({ ...f, limit: e.target.value })} placeholder="Illimité" /></div>
        </div>
        <p id="pc-aide" className="field-hint max-w-3xl" role="status">{f.kind === "free_shipping" && "La livraison sera offerte sur toute la commande, articles volumineux compris (arbres à chat, cages, gros sacs). Fixez un minimum d'achat pour ne pas livrer un colis lourd à perte."}</p>
        <button type="submit" className="btn btn-primary mt-4">Créer le code</button>
      </form>

      {list == null ? (!unread && <div className="h-32 animate-pulse rounded-[var(--radius-card)] bg-white" aria-busy="true" />) : list.length === 0 ? (
        <p className="rounded-[var(--radius-card)] bg-white p-8 text-center text-navy-600 shadow-[var(--shadow-card)]">Aucun code promo. Créez-en un ci-dessus : il sera utilisable tout de suite à la commande.</p>
      ) : (
        <div className="relative overflow-x-auto rounded-[var(--radius-card)] bg-white shadow-[var(--shadow-card)]">
          <table className="w-full min-w-[40rem] text-sm">
            <thead><tr className="border-b border-line text-left text-xs font-semibold text-navy-500"><th className="p-3 pl-5" scope="col">Code</th><th className="p-3" scope="col">Avantage</th><th className="p-3" scope="col">Conditions</th><th className="p-3" scope="col">Utilisé</th><th className="p-3" scope="col">Actif</th><th className="p-3 pr-5" scope="col"><span className="sr-only">Supprimer</span></th></tr></thead>
            <tbody>
              {list.map((p) => {
                const expired = p.ends_at != null && new Date(p.ends_at) < new Date();
                return (
                  <tr key={p.id} className="border-b border-line last:border-0">
                    <td className="p-3 pl-5 font-display font-bold">{p.code}{expired && <span className="badge badge-mute ml-2">Expiré</span>}</td>
                    <td className="p-3">{describe(p)}</td>
                    <td className="p-3 text-navy-700">{p.min_order_millimes > 0 ? `Dès ${priceInput(p.min_order_millimes)} DT d'achat` : "Sans minimum"}{p.ends_at ? ` · jusqu'au ${new Date(p.ends_at).toLocaleDateString("fr-FR")}` : ""}</td>
                    <td className="p-3 tabular-nums">{p.used_count}{p.usage_limit ? ` / ${p.usage_limit}` : ""}</td>
                    <td className="p-3"><input type="checkbox" aria-label={`Code ${p.code} actif`} checked={p.is_active} onChange={(e) => admin.savePromo({ ...p, is_active: e.target.checked }).then(() => setError(null), (er) => setError(er.message)).then(load)} className="h-[1.125rem] w-[1.125rem] accent-navy-900" /></td>
                    <td className="p-3 pr-5 text-right">{role === "admin" && <button type="button" aria-label={`Supprimer le code ${p.code}`} className="grid h-9 w-9 place-items-center rounded-full text-navy-600 hover:bg-coral-50 hover:text-coral-700" onClick={() => { if (confirm(`Supprimer le code ${p.code} ?`)) admin.deletePromo(p.id).then(() => setError(null), (er) => setError(er.message)).then(load); }}><Trash2 size={16} aria-hidden /></button>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
