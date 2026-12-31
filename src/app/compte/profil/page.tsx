"use client";
import { useState } from "react";
import { backend } from "@/lib/backend";
import { normalizeTnPhone } from "@/lib/format";
import { useMe } from "@/components/account/AccountShell";
import { LoadError } from "@/components/account/LoadError";

/** Profil non lu : pas de formulaire vide, que le client enregistrerait par-dessus ses vraies coordonnées. */
export default function ProfilePage() {
  const { account, refresh } = useMe();
  return account.partial ? <div><h1 className="text-3xl font-extrabold">Mon profil</h1><LoadError onRetry={refresh} /></div> : <ProfileForm />;
}

function ProfileForm() {
  const { account, refresh } = useMe();
  const [f, setF] = useState({ firstName: account.firstName, lastName: account.lastName, phone: account.phone, marketingEmail: account.marketingEmail, marketingWhatsapp: account.marketingWhatsapp });
  const [state, setState] = useState<"idle" | "saved" | "error">("idle");
  const [error, setError] = useState<string | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (f.phone && !normalizeTnPhone(f.phone)) return setError("Indiquez un numéro tunisien à 8 chiffres.");
    try { await backend.updateAccount({ ...f, phone: normalizeTnPhone(f.phone) ?? "" }); setState("saved"); refresh(); }
    catch { setState("error"); }
  }
  return (
    <div>
      <h1 className="text-3xl font-extrabold">Mon profil</h1>
      <form onSubmit={save} className="mt-6 max-w-2xl rounded-[var(--radius-card)] bg-white p-5 shadow-[var(--shadow-card)] sm:p-7">
        <div className="grid gap-4 sm:grid-cols-2">
          <div><label className="field-label" htmlFor="pr-first">Prénom</label><input id="pr-first" className="field" maxLength={80} value={f.firstName} onChange={(e) => setF({ ...f, firstName: e.target.value })} autoComplete="given-name" /></div>
          <div><label className="field-label" htmlFor="pr-last">Nom</label><input id="pr-last" className="field" maxLength={80} value={f.lastName} onChange={(e) => setF({ ...f, lastName: e.target.value })} autoComplete="family-name" /></div>
          <div><label className="field-label" htmlFor="pr-email">E-mail</label><input id="pr-email" className="field bg-navy-50" value={account.email} readOnly /></div>
          <div><label className="field-label" htmlFor="pr-phone">Téléphone</label><input id="pr-phone" className="field" type="tel" inputMode="tel" maxLength={30} value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} placeholder="20 123 456" /></div>
        </div>
        <fieldset className="mt-6">
          <legend className="font-display text-base font-bold">Mes préférences de contact</legend>
          <p className="mt-1 text-sm text-navy-600">Le suivi de commande vous est toujours communiqué. Ces choix concernent uniquement les conseils et les offres.</p>
          <label className="mt-3 flex cursor-pointer items-center gap-3 text-sm"><input type="checkbox" checked={f.marketingEmail} onChange={(e) => setF({ ...f, marketingEmail: e.target.checked })} className="h-[1.125rem] w-[1.125rem] accent-navy-900" /> Recevoir les conseils et offres par e-mail</label>
          <label className="mt-2 flex cursor-pointer items-center gap-3 text-sm"><input type="checkbox" checked={f.marketingWhatsapp} onChange={(e) => setF({ ...f, marketingWhatsapp: e.target.checked })} className="h-[1.125rem] w-[1.125rem] accent-navy-900" /> Recevoir les offres par WhatsApp</label>
        </fieldset>
        {error && <p className="field-error" role="alert">{error}</p>}
        {state === "saved" && <p className="mt-3 text-sm font-semibold text-leaf-600" role="status">Profil enregistré.</p>}
        {state === "error" && <p className="field-error" role="alert">L'enregistrement n'a pas abouti. Réessayez.</p>}
        <button type="submit" className="btn btn-primary mt-5">Enregistrer</button>
      </form>
    </div>
  );
}
