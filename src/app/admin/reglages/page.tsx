"use client";
import { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { admin, confirmAmount, parsePrice, priceInput, type RatePatch, type ShippingRate } from "@/lib/admin";
import { formatPrice } from "@/lib/format";
import { AdminDone, AdminError, AdminTitle } from "@/components/admin/AdminShell";
import { useAnswer } from "@/components/admin/useAnswer";
import { SupplierStock } from "./SupplierStock";

const kg = (g: number | null) => (g == null ? "" : String(g / 1000).replace(".", ","));
const parseKg = (s: string): number | null => { const t = s.trim().replace(",", "."); return /^\d+(\.\d{1,3})?$/.test(t) ? Math.round(Number(t) * 1000) : null; };

/** Tarifs actifs en concurrence : même zone, même minimum d'achat, poids en commun. La base applique alors le moins cher. */
function clashes(rates: ShippingRate[]): [ShippingRate, ShippingRate][] {
  const on = rates.filter((r) => r.is_active);
  return on.flatMap((a, i) => on.slice(i + 1).filter((b) => a.governorate_id === b.governorate_id && a.min_order_millimes === b.min_order_millimes
    && a.min_weight_g < (b.max_weight_g ?? Infinity) && b.min_weight_g < (a.max_weight_g ?? Infinity)).map((b) => [a, b] as [ShippingRate, ShippingRate]));
}

export default function AdminSettings() {
  const { data, error: unread, reload } = useAnswer("reglages", () => Promise.all([admin.settings(), admin.shippingRates(), admin.governorates()]));
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [threshold, setThreshold] = useState<string | null>(null); // null : pas touché, il suit la base
  const [nr, setNr] = useState({ name: "", min: "", max: "", gov: "", price: "" });
  useEffect(() => { if (!saved) return; const t = window.setTimeout(() => setSaved(null), 6000); return () => window.clearTimeout(t); }, [saved]);
  /** Enregistre, puis relit les réglages, même après un refus. Rend vrai si c'est enregistré. */
  const run = async (save: () => Promise<unknown>, message: string) => {
    let refusal: string | null = null;
    try { await save(); } catch (e) { refusal = (e as Error).message; }
    await reload();
    setError(refusal); setSaved(refusal ? null : message);
    return refusal === null;
  };

  async function saveThreshold(e: React.FormEvent) {
    e.preventDefault();
    const v = limit.trim() ? parsePrice(limit) : null;
    if (limit.trim() && (v == null || v <= 0)) return setError("Seuil de livraison offerte : saisissez un montant, par exemple 99,000, ou laissez vide.");
    if (await run(() => admin.setSetting("shipping.free_threshold_millimes", v), v ? `Livraison offerte dès ${formatPrice(v)} d'achat.` : "Seuil de livraison offerte supprimé.")) setThreshold(null);
  }
  async function addRate(e: React.FormEvent) {
    e.preventDefault();
    let price = parsePrice(nr.price);
    const min = nr.min.trim() ? parseKg(nr.min) : 0, max = nr.max.trim() ? parseKg(nr.max) : null;
    if (nr.name.trim().length < 3) return setError("Donnez un nom au tarif, par exemple « Colis de 5 à 15 kg ».");
    if (price == null) return setError("Prix du tarif : saisissez un montant, par exemple 14,000.");
    if (min == null || (nr.max.trim() && max == null) || (max != null && max <= min)) return setError("Poids : indiquez des kilos valides, le maximum étant supérieur au minimum.");
    if (price > 100_000) price = confirmAmount("Prix du tarif", price, 20_000);
    if (price === null) return;
    const rate = { name: nr.name, price_millimes: price, min_weight_g: min, max_weight_g: max, governorate_id: nr.gov ? Number(nr.gov) : null };
    if (await run(() => admin.addRate(rate), "Tarif ajouté.")) setNr({ name: "", min: "", max: "", gov: "", price: "" });
  }

  if (!data) return <><AdminTitle title="Réglages" /><AdminError error={unread} />{!unread && <div className="h-64 animate-pulse rounded-[var(--radius-card)] bg-white" aria-busy="true" />}</>;
  const [settings, rates, govs] = data;
  const limit = threshold ?? priceInput((settings["shipping.free_threshold_millimes"] as number | null) ?? null);
  return (
    <>
      <AdminTitle title="Réglages" />
      <AdminError error={error ?? unread} />
      <AdminDone message={saved} />

      <section className="rounded-[var(--radius-card)] bg-white p-5 shadow-[var(--shadow-card)]" aria-labelledby="r-seuil">
        <h2 id="r-seuil" className="font-display text-lg font-extrabold">Livraison offerte</h2>
        <p className="mt-1 max-w-2xl text-sm text-navy-600">À partir de ce montant d'achat, la livraison est gratuite pour le client dès qu'un tarif de la grille s'applique. Les articles volumineux, dont les frais sont confirmés par téléphone, ne sont pas concernés. Vérifiez la rentabilité avant de l'activer : laissez vide pour ne pas offrir la livraison.</p>
        <form onSubmit={saveThreshold} className="mt-4 flex flex-wrap items-end gap-2">
          <div><label className="field-label" htmlFor="r-th">Seuil (DT)</label><input id="r-th" className="field w-40" inputMode="decimal" value={limit} onChange={(e) => setThreshold(e.target.value)} placeholder="Aucun seuil" /></div>
          <button type="submit" className="btn btn-navy">Enregistrer</button>
        </form>
      </section>

      <section className="mt-6 rounded-[var(--radius-card)] bg-white p-5 shadow-[var(--shadow-card)]" aria-labelledby="r-tarifs">
        <h2 id="r-tarifs" className="font-display text-lg font-extrabold">Tarifs de livraison</h2>
        <p className="mt-1 max-w-2xl text-sm text-navy-600">Le tarif appliqué dépend du poids du colis et, si vous le précisez, du gouvernorat. Sans tarif correspondant, la commande indique « frais à confirmer » et vous les fixez lors de l'appel.</p>
        <p className="mt-2 max-w-2xl text-sm text-navy-600">Les prix de livraison écrits sur l'accueil, les fiches produits, la page Livraison et la FAQ ne suivent pas ce tableau : après un changement, demandez la mise à jour de ces textes.</p>
        {clashes(rates).map(([a, b]) => <p key={a.id + b.id} className="mt-3 max-w-2xl rounded-xl bg-amber-50 p-3 text-sm text-navy-800" role="status">« {a.name} » et « {b.name} » couvrent en partie les mêmes poids dans la même zone : le client paie toujours le moins cher des deux. Changez le prix de l'ancien tarif, ou décochez-le.</p>)}
        <div className="relative mt-4 overflow-x-auto">
          <table className="w-full min-w-[36rem] text-sm">
            <thead><tr className="border-b border-line text-left text-xs font-semibold text-navy-500"><th className="py-2 pr-3" scope="col">Tarif</th><th className="py-2 pr-3" scope="col">Poids</th><th className="py-2 pr-3" scope="col">Zone</th><th className="py-2 pr-3" scope="col">Prix</th><th className="py-2 pr-3" scope="col">Actif</th><th className="py-2" scope="col"><span className="sr-only">Supprimer</span></th></tr></thead>
            <tbody>
              {rates.map((r) => <RateRow key={r.id} r={r} run={run} onError={setError} />)}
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

      <SupplierStock onError={setError} onSaved={setSaved} />

      <section className="mt-6 rounded-[var(--radius-card)] bg-sand p-5" aria-labelledby="r-info">
        <h2 id="r-info" className="font-display text-lg font-extrabold">Réglés à la mise en ligne</h2>
        <p className="mt-1 max-w-2xl text-sm text-navy-700">Le numéro WhatsApp, le téléphone, l'e-mail et l'adresse affichés sur la boutique sont fixés au moment de la publication du site. Communiquez-les à la personne qui déploie le site.</p>
      </section>
    </>
  );
}

function RateRow({ r, run, onError }: { r: ShippingRate; run: (save: () => Promise<unknown>, message: string) => Promise<boolean>; onError: (m: string) => void }) {
  const [typed, setTyped] = useState<string | null>(null); // prix en cours de saisie
  const dirty = typed !== null && typed.trim() !== priceInput(r.price_millimes);
  const update = async (patch: RatePatch) => {
    const now = await admin.updateRate(r.id, patch, r);
    if (now) throw new Error(`Le tarif « ${r.name} » vient d'être modifié par une autre personne${now.price_millimes == null ? "" : ` (prix actuel : ${formatPrice(now.price_millimes)})`}. Rien n'a été enregistré : vérifiez, puis recommencez.`);
  };
  const savePrice = async (e: React.FormEvent) => {
    e.preventDefault();
    let price = parsePrice(typed ?? "");
    if (price == null) return onError(`Tarif « ${r.name} » : saisissez un montant, par exemple 14,000.`);
    if (price > 100_000 || price > r.price_millimes * 3 || price < r.price_millimes / 3) price = confirmAmount(`Tarif « ${r.name} »`, price, r.price_millimes || 20_000);
    if (price !== null && await run(() => update({ price_millimes: price! }), "Prix du tarif enregistré.")) setTyped(null);
  };
  return (
    <tr className="border-b border-line last:border-0">
      <td className="py-2.5 pr-3 font-medium">{r.name}</td>
      <td className="py-2.5 pr-3 tabular-nums">{kg(r.min_weight_g) || "0"} à {r.max_weight_g == null ? "∞" : kg(r.max_weight_g)} kg</td>
      <td className="py-2.5 pr-3">{r.governorates?.name ?? "Toute la Tunisie"}</td>
      <td className="py-2.5 pr-3">
        <form className="flex items-center gap-2" onSubmit={savePrice}>
          <input aria-label={`Prix du tarif ${r.name} (DT)`} className="field !min-h-9 w-24 !py-1 tabular-nums" inputMode="decimal" value={typed ?? priceInput(r.price_millimes)} onChange={(e) => setTyped(e.target.value)} />
          <button type="submit" className={`btn btn-navy btn-sm ${dirty ? "" : "invisible"}`} disabled={!dirty}>Enregistrer</button>
        </form>
      </td>
      <td className="py-2.5 pr-3"><input type="checkbox" aria-label={`Tarif ${r.name} actif`} checked={r.is_active} onChange={(e) => { const on = e.target.checked; run(() => update({ is_active: on }), "Tarif mis à jour."); }} className="h-[1.125rem] w-[1.125rem] accent-navy-900" /></td>
      <td className="py-2.5 text-right"><button type="button" aria-label={`Supprimer le tarif ${r.name}`} className="grid h-9 w-9 place-items-center rounded-full text-navy-600 hover:bg-coral-50 hover:text-coral-700" onClick={() => { if (confirm(`Supprimer le tarif « ${r.name} » ?`)) run(() => admin.deleteRate(r.id), "Tarif supprimé."); }}><Trash2 size={16} aria-hidden /></button></td>
    </tr>
  );
}
