"use client";
import { useEffect, useState, useRef } from "react";
import { MapPin, Pencil, Plus, Trash2 } from "lucide-react";
import { backend, BackendError, type Address } from "@/lib/backend";
import { GOVERNORATES } from "@/lib/config";
import { normalizeTnPhone, formatTnPhone } from "@/lib/format";
import { useMe } from "@/components/account/AccountShell";
import { LoadError } from "@/components/account/LoadError";

type Draft = Omit<Address, "id"> & { id?: string };

export default function AddressesPage() {
  const { account } = useMe();
  const blank: Draft = { label: "Maison", fullName: `${account.firstName} ${account.lastName}`.trim(), phone: account.phone, governorate: "", city: "", postalCode: "", street: "", isDefault: false };
  const [list, setList] = useState<Address[] | null>(null);
  const [edit, setEdit] = useState<Draft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const load = () => { setFailed(false); return backend.addresses().then(setList).catch(() => setFailed(true)); };
  useEffect(() => { load(); }, []);

  const [notice, setNotice] = useState<string | null>(null);
  const remove = async (a: Address) => {
    if (!confirm(`Supprimer l'adresse « ${a.label} » ?`)) return;
    setNotice(null);
    try { await backend.deleteAddress(a.id); if (edit?.id === a.id) setEdit(null); await load(); }
    catch { setNotice(`L'adresse « ${a.label} » n'a pas été supprimée. Vérifiez votre connexion, puis réessayez.`); }
  };
  const saving = useRef(false);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!edit || saving.current) return;   // un double appui ne crée pas deux lignes
    if (!edit.governorate || edit.city.trim().length < 2 || edit.street.trim().length < 6) return setError("Complétez le gouvernorat, la ville et l'adresse.");
    if (edit.fullName.trim().length < 2) return setError("Indiquez le nom de la personne qui recevra le colis.");
    if (!normalizeTnPhone(edit.phone)) return setError("Indiquez un numéro tunisien à 8 chiffres.");
    if (edit.postalCode.trim() && !/^\d{4}$/.test(edit.postalCode.trim())) return setError("Le code postal compte 4 chiffres. Vous pouvez aussi laisser ce champ vide.");
    saving.current = true;
    try { await backend.saveAddress({ ...edit, phone: normalizeTnPhone(edit.phone)! }); setEdit(null); setError(null); load(); }
    catch (err) { setError(err instanceof BackendError && err.code !== "network" ? err.message : "L'enregistrement n'a pas abouti. Vérifiez votre connexion, puis réessayez."); }
    finally { saving.current = false; }
  }
  const set = (k: keyof Draft) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setEdit((s) => (s ? { ...s, [k]: e.target.value } : s));

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-extrabold">Mes adresses</h1>
        {!edit && <button type="button" className="btn btn-navy btn-sm" onClick={() => setEdit({ ...blank, isDefault: !list?.length })}><Plus size={16} aria-hidden /> Ajouter une adresse</button>}
      </div>
      {edit && (
        <form onSubmit={save} className="mt-6 rounded-[var(--radius-card)] bg-white p-5 shadow-[var(--shadow-card)] sm:p-7">
          <div className="grid gap-4 sm:grid-cols-2">
            <div><label className="field-label" htmlFor="ad-label">Nom de l'adresse</label><input id="ad-label" className="field" value={edit.label} onChange={set("label")} placeholder="Maison, bureau…" maxLength={30} /></div>
            <div><label className="field-label" htmlFor="ad-name">Destinataire</label><input id="ad-name" className="field" maxLength={160} value={edit.fullName} onChange={set("fullName")} autoComplete="name" /></div>
            <div><label className="field-label" htmlFor="ad-phone">Téléphone</label><input id="ad-phone" className="field" type="tel" inputMode="tel" maxLength={30} value={edit.phone} onChange={set("phone")} placeholder="20 123 456" /></div>
            <div>
              <label className="field-label" htmlFor="ad-gov">Gouvernorat</label>
              <select id="ad-gov" className="field" value={edit.governorate} onChange={set("governorate")}><option value="">Choisir…</option>{GOVERNORATES.map((g) => <option key={g}>{g}</option>)}</select>
            </div>
            <div><label className="field-label" htmlFor="ad-city">Ville ou délégation</label><input id="ad-city" className="field" maxLength={80} value={edit.city} onChange={set("city")} /></div>
            <div><label className="field-label" htmlFor="ad-zip">Code postal <span className="font-normal text-navy-500">(facultatif)</span></label><input id="ad-zip" className="field" inputMode="numeric" maxLength={4} value={edit.postalCode} onChange={set("postalCode")} /></div>
            <div className="sm:col-span-2"><label className="field-label" htmlFor="ad-street">Adresse</label><input id="ad-street" className="field" maxLength={300} value={edit.street} onChange={set("street")} placeholder="Rue, numéro, immeuble, repère" /></div>
          </div>
          <label className="mt-4 flex cursor-pointer items-center gap-3 text-sm"><input type="checkbox" checked={edit.isDefault} onChange={(e) => setEdit({ ...edit, isDefault: e.target.checked })} className="h-[1.125rem] w-[1.125rem] accent-navy-900" /> Utiliser par défaut pour mes commandes</label>
          {error && <p className="field-error" role="alert">{error}</p>}
          <div className="mt-5 flex gap-3"><button type="submit" className="btn btn-primary">Enregistrer</button><button type="button" className="btn btn-ghost" onClick={() => { setEdit(null); setError(null); }}>Annuler</button></div>
        </form>
      )}
      {notice && <p className="mt-6 rounded-xl bg-coral-50 p-3 text-sm font-semibold text-coral-800" role="alert">{notice}</p>}
      {failed ? <LoadError onRetry={load} /> : list == null ? <div className="mt-6 h-32 animate-pulse rounded-[var(--radius-card)] bg-white" /> : list.length === 0 && !edit ? (
        <div className="mt-6 rounded-[var(--radius-card)] bg-white p-6 shadow-[var(--shadow-card)]"><p className="font-display font-bold">Aucune adresse enregistrée</p><p className="mt-1 text-sm text-navy-600">Enregistrez votre adresse pour ne plus la saisir à chaque commande.</p></div>
      ) : (
        <ul className="mt-6 grid gap-4 sm:grid-cols-2">
          {list.map((a) => (
            <li key={a.id} className="rounded-[var(--radius-card)] bg-white p-5 shadow-[var(--shadow-card)]">
              <div className="flex items-start gap-3">
                <MapPin size={20} aria-hidden className="mt-0.5 shrink-0 text-coral-600" />
                <div className="min-w-0 flex-1 text-sm">
                  <p className="font-display text-base font-bold">{a.label} {a.isDefault && <span className="badge badge-soft ml-1">Par défaut</span>}</p>
                  <p className="mt-1 text-navy-700">{a.fullName}<br />{a.street}<br />{[a.postalCode, a.city, a.governorate].filter(Boolean).join(" ")}<br />{formatTnPhone(a.phone)}</p>
                </div>
                <div className="flex gap-1">
                  <button type="button" className="grid h-11 w-11 place-items-center rounded-full text-navy-600 hover:bg-navy-50" aria-label={`Modifier l'adresse ${a.label}`} onClick={() => setEdit(a)}><Pencil size={16} aria-hidden /></button>
                  <button type="button" className="grid h-11 w-11 place-items-center rounded-full text-navy-600 hover:bg-coral-50 hover:text-coral-700" aria-label={`Supprimer l'adresse ${a.label}`} onClick={() => void remove(a)}><Trash2 size={16} aria-hidden /></button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
