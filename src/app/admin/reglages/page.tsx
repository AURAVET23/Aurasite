"use client";
import { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { admin, parsePrice, priceInput, type ShippingRate, type StockAlert } from "@/lib/admin";
import { formatPrice } from "@/lib/format";
import { AdminError, AdminTitle } from "@/components/admin/AdminShell";
import { SupplierStock } from "./SupplierStock";

const kg = (g: number | null) => (g == null ? "" : String(g / 1000).replace(".", ","));
const parseKg = (s: string): number | null => { const t = s.trim().replace(",", "."); return /^\d+(\.\d{1,3})?$/.test(t) ? Math.round(Number(t) * 1000) : null; };

export default function AdminSettings() {
  const [settings, setSettings] = useState<Record<string, unknown> | null>(null);
  const [rates, setRates] = useState<ShippingRate[]>([]);
  const [govs, setGovs] = useState<{ id: number; name: string }[]>([]);
  const [alerts, setAlerts] = useState<StockAlert[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [threshold, setThreshold] = useState("");
  const [nr, setNr] = useState({ name: "", min: "", max: "", gov: "", price: "" });

  const load = () => Promise.all([admin.settings(), admin.shippingRates(), admin.governorates(), admin.stockAlerts()])
    .then(([s, r, g, a]) => { setSettings(s); setRates(r); setGovs(g); setAlerts(a); setThreshold(priceInput((s["shipping.free_threshold_millimes"] as number | null) ?? null)); })
    .catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);
  const done = (msg: string) => { setSaved(msg); setError(null); load(); setTimeout(() => setSaved(null), 4000); };
  const fail = (e: unknown) => { setSaved(null); setError((e as Error).message); };

  async function saveThreshold(e: React.FormEvent) {
    e.preventDefault();
    const v = threshold.trim() ? parsePrice(threshold) : null;
    if (threshold.trim() && (v == null || v <= 0)) return setError("Seuil de livraison offerte : saisissez un montant, par exemple 99,000, ou laissez vide.");
    try { await admin.setSetting("shipping.free_threshold_millimes", v); done(v ? `Livraison offerte dès ${formatPrice(v)} d'achat.` : "Seuil de livraison offerte supprimé."); } catch (er) { fail(er); }
  }
  async function addRate(e: React.FormEvent) {
    e.preventDefault();
    const price = parsePrice(nr.price), min = nr.min.trim() ? parseKg(nr.min) : 0, max = nr.max.trim() ? parseKg(nr.max) : null;
    if (nr.name.trim().length < 3) return setError("Donnez un nom au tarif, par exemple « Colis de 5 à 15 kg ».");
    if (price == null) return setError("Prix du tarif : saisissez un montant, par exemple 14,000.");
    if (min == null || (nr.max.trim() && max == null) || (max != null && max <= min)) return setError("Poids : indiquez des kilos valides, le maximum étant supérieur au minimum.");
    try { await admin.saveRate({ name: nr.name, price_millimes: price, min_weight_g: min, max_weight_g: max, governorate_id: nr.gov ? Number(nr.gov) : null }); setNr({ name: "", min: "", max: "", gov: "", price: "" }); done("Tarif ajouté."); } catch (er) { fail(er); }
  }

  if (!settings) return <><AdminTitle title="Réglages" /><AdminError error={error} />{!error && <div className="h-64 animate-pulse rounded-[var(--radius-card)] bg-white" aria-busy="true" />}</>;
  return (
    <>
      <AdminTitle title="Réglages" />
      <AdminError error={error} />
      {saved && <p className="mb-4 rounded-xl bg-leaf-50 p-3 text-sm font-semibold text-leaf-600" role="status">{saved}</p>}

      <section className="rounded-[var(--radius-card)] bg-white p-5 shadow-[var(--shadow-card)]" aria-labelledby="r-seuil">
        <h2 id="r-seuil" className="font-display text-lg font-extrabold">Livraison offerte</h2>
        <p className="mt-1 max-w-2xl text-sm text-navy-600">À partir de ce montant d'achat, la livraison est gratuite pour le client dès qu'un tarif de la grille s'applique. Les articles volumineux, dont les frais sont confirmés par téléphone, ne sont pas concernés. Vérifiez la rentabilité avant de l'activer : laissez vide pour ne pas offrir la livraison.</p>
        <form onSubmit={saveThreshold} className="mt-4 flex flex-wrap items-end gap-2">
          <div><label className="field-label" htmlFor="r-th">Seuil (DT)</label><input id="r-th" className="field w-40" inputMode="decimal" value={threshold} onChange={(e) => setThreshold(e.target.value)} placeholder="Aucun seuil" /></div>
          <button type="submit" className="btn btn-navy">Enregistrer</button>
        </form>
      </section>

      <section className="mt-6 rounded-[var(--radius-card)] bg-white p-5 shadow-[var(--shadow-card)]" aria-labelledby="r-tarifs">
        <h2 id="r-tarifs" className="font-display text-lg font-extrabold">Tarifs de livraison</h2>
        <p className="mt-1 max-w-2xl text-sm text-navy-600">Le tarif appliqué dépend du poids du colis et, si vous le précisez, du gouvernorat. Sans tarif correspondant, la commande indique « frais à confirmer » et vous les fixez lors de l'appel.</p>
        <div className="relative mt-4 overflow-x-auto">
          <table className="w-full min-w-[36rem] text-sm">
            <thead><tr className="border-b border-line text-left text-xs font-semibold text-navy-500"><th className="py-2 pr-3" scope="col">Tarif</th><th className="py-2 pr-3" scope="col">Poids</th><th className="py-2 pr-3" scope="col">Zone</th><th className="py-2 pr-3" scope="col">Prix</th><th className="py-2 pr-3" scope="col">Actif</th><th className="py-2" scope="col"><span className="sr-only">Supprimer</span></th></tr></thead>
            <tbody>
              {rates.map((r) => (
                <tr key={r.id} className="border-b border-line last:border-0">
                  <td className="py-2.5 pr-3 font-medium">{r.name}</td>
                  <td className="py-2.5 pr-3 tabular-nums">{kg(r.min_weight_g) || "0"} à {r.max_weight_g == null ? "∞" : kg(r.max_weight_g)} kg</td>
                  <td className="py-2.5 pr-3">{r.governorates?.name ?? "Toute la Tunisie"}</td>
                  <td className="py-2.5 pr-3 font-semibold tabular-nums">{formatPrice(r.price_millimes)}</td>
                  <td className="py-2.5 pr-3"><input type="checkbox" aria-label={`Tarif ${r.name} actif`} checked={r.is_active} onChange={(e) => admin.saveRate({ ...r, is_active: e.target.checked }).then(() => done("Tarif mis à jour.")).catch(fail)} className="h-[1.125rem] w-[1.125rem] accent-navy-900" /></td>
                  <td className="py-2.5 text-right"><button type="button" aria-label={`Supprimer le tarif ${r.name}`} className="grid h-9 w-9 place-items-center rounded-full text-navy-600 hover:bg-coral-50 hover:text-coral-700" onClick={() => { if (confirm(`Supprimer le tarif « ${r.name} » ?`)) admin.deleteRate(r.id).then(() => done("Tarif supprimé.")).catch(fail); }}><Trash2 size={16} aria-hidden /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <form onSubmit={addRate} className="mt-4 grid gap-3 rounded-xl bg-sand p-4 sm:grid-cols-2 xl:grid-cols-6">
          <div className="xl:col-span-2"><label className="field-label" htmlFor="nr-name">Nouveau tarif</label><input id="nr-name" className="field" value={nr.name} onChange={(e) => setNr({ ...nr, name: e.target.value })} placeholder="Colis de 5 à 15 kg" /></div>
          <div><label className="field-label" htmlFor="nr-min">De (kg)</label><input id="nr-min" className="field" inputMode="decimal" value={nr.min} onChange={(e) => setNr({ ...nr, min: e.target.value })} placeholder="5" /></div>
          <div><label className="field-label" htmlFor="nr-max">À (kg)</label><input id="nr-max" className="field" inputMode="decimal" value={nr.max} onChange={(e) => setNr({ ...nr, max: e.target.value })} placeholder="15" /></div>
          <div><label className="field-label" htmlFor="nr-gov">Zone</label><select id="nr-gov" className="field" value={nr.gov} onChange={(e) => setNr({ ...nr, gov: e.target.value })}><option value="">Toute la Tunisie</option>{govs.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select></div>
          <div><label className="field-label" htmlFor="nr-price">Prix (DT)</label><input id="nr-price" className="field" inputMode="decimal" value={nr.price} onChange={(e) => setNr({ ...nr, price: e.target.value })} placeholder="14,000" /></div>
          <div className="sm:col-span-2 xl:col-span-6"><button type="submit" className="btn btn-navy btn-sm">Ajouter le tarif</button></div>
        </form>
      </section>

      <section id="alertes" className="mt-6 scroll-mt-6 rounded-[var(--radius-card)] bg-white p-5 shadow-[var(--shadow-card)]" aria-labelledby="r-alertes">
        <h2 id="r-alertes" className="font-display text-lg font-extrabold">Demandes « prévenez-moi du retour »</h2>
        <p className="mt-1 max-w-2xl text-sm text-navy-600">Les clients connectés sont prévenus automatiquement quand vous repassez l'article « en stock ». Les autres ont laissé un e-mail ou un téléphone : à recontacter.</p>
        {alerts.length === 0 ? <p className="mt-3 text-sm text-navy-700">Aucune demande en attente.</p> : (
          <ul className="mt-3 divide-y divide-line text-sm">
            {alerts.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
                <span><span className="font-medium">{a.product_variants?.products?.name ?? "Article"}</span>{a.product_variants && <span className="text-navy-600"> – {a.product_variants.label} ({a.product_variants.sku})</span>}</span>
                <span className="text-navy-700">{a.user_id ? "Client connecté (notification automatique)" : a.email ?? a.phone} · {new Date(a.created_at).toLocaleDateString("fr-FR")}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <SupplierStock onError={setError} onSaved={(m) => { setSaved(m); setTimeout(() => setSaved(null), 6000); }} />

      <section className="mt-6 rounded-[var(--radius-card)] bg-sand p-5" aria-labelledby="r-info">
        <h2 id="r-info" className="font-display text-lg font-extrabold">Réglés à la mise en ligne</h2>
        <p className="mt-1 max-w-2xl text-sm text-navy-700">Le numéro WhatsApp, le téléphone, l'e-mail et l'adresse affichés sur la boutique sont fixés au moment de la publication du site. Communiquez-les à la personne qui déploie le site.</p>
      </section>
    </>
  );
}
