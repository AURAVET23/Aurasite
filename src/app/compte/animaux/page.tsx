"use client";
import { useEffect, useState, useRef } from "react";
import Link from "@/components/ui/Link";
import { PawPrint, Pencil, Plus, Trash2 } from "lucide-react";
import { backend, BackendError, type Pet } from "@/lib/backend";
import { LoadError } from "@/components/account/LoadError";

const blank: Omit<Pet, "id"> & { id?: string } = { name: "", species: "chat", breed: "", birthDate: null, weightKg: null, sterilised: null, notes: "" };

/** Lien vers le rayon adapté : jeune animal (moins d'un an) ou adulte. Aucune déduction médicale. */
function shelf(p: Pet): { href: string; label: string } {
  const young = p.birthDate ? (Date.now() - new Date(p.birthDate).getTime()) / 31557600000 < 1 : false;
  const life = p.species === "chat" ? "chaton" : "chiot";
  if (young) return { href: `/${p.species}/alimentation/?life=${life}`, label: `Alimentation pour ${life}` };
  if (p.species === "chat" && p.sterilised) return { href: "/chat/alimentation/?flags=sterilise", label: "Alimentation pour chat stérilisé" };
  return { href: `/${p.species}/alimentation/`, label: `Alimentation pour ${p.species}` };
}

export default function PetsPage() {
  const [pets, setPets] = useState<Pet[] | null>(null);
  const [edit, setEdit] = useState<(Omit<Pet, "id"> & { id?: string }) | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const load = () => { setFailed(false); return backend.pets().then(setPets).catch(() => setFailed(true)); };
  useEffect(() => { load(); }, []);

  const [notice, setNotice] = useState<string | null>(null);
  const remove = async (p: Pet) => {
    if (!confirm(`Supprimer la fiche de ${p.name} ?`)) return;
    setNotice(null);
    try { await backend.deletePet(p.id); if (edit?.id === p.id) setEdit(null); await load(); }
    catch { setNotice(`La fiche de ${p.name} n'a pas été supprimée. Vérifiez votre connexion, puis réessayez.`); }
  };
  const saving = useRef(false);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!edit || saving.current) return;   // un double appui ne crée pas deux lignes
    if (edit.name.trim().length < 1) return setError("Indiquez le nom de votre animal.");
    if (edit.weightKg != null && (edit.weightKg <= 0 || edit.weightKg > 120)) return setError("Le poids doit être compris entre 0,1 et 120 kg.");
    saving.current = true;
    try { await backend.savePet({ ...edit, name: edit.name.trim() }); setEdit(null); setError(null); load(); }
    catch (err) { setError(err instanceof BackendError && err.code !== "network" ? err.message : "L'enregistrement n'a pas abouti. Vérifiez votre connexion, puis réessayez."); }
    finally { saving.current = false; }
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-extrabold">Mes animaux</h1>
        {!edit && <button type="button" className="btn btn-navy btn-sm" onClick={() => setEdit({ ...blank })}><Plus size={16} aria-hidden /> Ajouter un animal</button>}
      </div>
      <p className="mt-2 max-w-2xl text-sm text-navy-600">Ces informations servent uniquement à vous orienter vers les produits adaptés. Elles ne constituent pas un dossier médical et ne remplacent pas l'avis de votre vétérinaire.</p>

      {edit && (
        <form onSubmit={save} className="mt-6 rounded-[var(--radius-card)] bg-white p-5 shadow-[var(--shadow-card)] sm:p-7">
          <h2 className="font-display text-xl font-extrabold">{edit.id ? "Modifier la fiche" : "Nouvel animal"}</h2>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div><label className="field-label" htmlFor="p-name">Nom</label><input id="p-name" className="field" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} required maxLength={40} /></div>
            <fieldset>
              <legend className="field-label">Espèce</legend>
              <div className="flex gap-2">
                {(["chat", "chien"] as const).map((s) => (
                  <button key={s} type="button" className="chip flex-1 justify-center" aria-pressed={edit.species === s} onClick={() => setEdit({ ...edit, species: s })}>{s === "chat" ? "Chat" : "Chien"}</button>
                ))}
              </div>
            </fieldset>
            <div><label className="field-label" htmlFor="p-breed">Race <span className="font-normal text-navy-500">(facultatif)</span></label><input id="p-breed" className="field" value={edit.breed} onChange={(e) => setEdit({ ...edit, breed: e.target.value })} maxLength={60} /></div>
            <div><label className="field-label" htmlFor="p-birth">Date de naissance <span className="font-normal text-navy-500">(même approximative)</span></label><input id="p-birth" type="date" className="field" value={edit.birthDate ?? ""} max={new Date().toISOString().slice(0, 10)} onChange={(e) => setEdit({ ...edit, birthDate: e.target.value || null })} /></div>
            <div><label className="field-label" htmlFor="p-weight">Poids en kg <span className="font-normal text-navy-500">(facultatif)</span></label><input id="p-weight" type="number" step="0.1" min="0.1" max="120" inputMode="decimal" className="field" value={edit.weightKg ?? ""} onChange={(e) => setEdit({ ...edit, weightKg: e.target.value ? Number(e.target.value) : null })} /></div>
            <fieldset>
              <legend className="field-label">Stérilisé(e)</legend>
              <div className="flex gap-2">
                {([[true, "Oui"], [false, "Non"], [null, "Je ne sais pas"]] as const).map(([v, l]) => (
                  <button key={l} type="button" className="chip flex-1 justify-center" aria-pressed={edit.sterilised === v} onClick={() => setEdit({ ...edit, sterilised: v })}>{l}</button>
                ))}
              </div>
            </fieldset>
            <div className="sm:col-span-2"><label className="field-label" htmlFor="p-notes">Préférences ou particularités <span className="font-normal text-navy-500">(facultatif)</span></label><textarea id="p-notes" className="field min-h-20" rows={2} maxLength={300} value={edit.notes} onChange={(e) => setEdit({ ...edit, notes: e.target.value })} placeholder="Goûts préférés, aliment actuel, sensibilité signalée par votre vétérinaire…" /></div>
          </div>
          {error && <p className="field-error" role="alert">{error}</p>}
          <div className="mt-5 flex gap-3"><button type="submit" className="btn btn-primary">Enregistrer</button><button type="button" className="btn btn-ghost" onClick={() => { setEdit(null); setError(null); }}>Annuler</button></div>
        </form>
      )}

      {notice && <p className="mt-6 rounded-xl bg-coral-50 p-3 text-sm font-semibold text-coral-800" role="alert">{notice}</p>}
      {failed ? <LoadError onRetry={load} /> : pets == null ? <div className="mt-6 h-40 animate-pulse rounded-[var(--radius-card)] bg-white" /> : pets.length === 0 && !edit ? (
        <div className="mt-6 rounded-[var(--radius-card)] bg-white p-6 shadow-[var(--shadow-card)]">
          <p className="font-display font-bold">Aucun animal enregistré</p>
          <p className="mt-1 text-sm text-navy-600">Ajoutez votre chat ou votre chien pour accéder en un geste à son rayon.</p>
        </div>
      ) : (
        <ul className="mt-6 grid gap-4 sm:grid-cols-2">
          {pets.map((p) => {
            const s = shelf(p);
            return (
              <li key={p.id} className="rounded-[var(--radius-card)] bg-white p-5 shadow-[var(--shadow-card)]">
                <div className="flex items-start gap-4">
                  <span className={`grid h-14 w-14 shrink-0 place-items-center rounded-full ${p.species === "chat" ? "bg-peach" : "bg-mist"}`}><PawPrint size={26} aria-hidden /></span>
                  <div className="min-w-0 flex-1">
                    <h2 className="font-display text-lg font-extrabold">{p.name}</h2>
                    <p className="text-sm text-navy-600">{[p.species === "chat" ? "Chat" : "Chien", p.breed, p.weightKg ? `${String(p.weightKg).replace(".", ",")} kg` : null, p.sterilised === true ? "stérilisé(e)" : null].filter(Boolean).join(" · ")}</p>
                    {p.notes && <p className="mt-1 text-sm text-navy-700">{p.notes}</p>}
                  </div>
                  <div className="flex gap-1">
                    <button type="button" className="grid h-11 w-11 place-items-center rounded-full text-navy-600 hover:bg-navy-50" aria-label={`Modifier la fiche de ${p.name}`} onClick={() => setEdit(p)}><Pencil size={16} aria-hidden /></button>
                    <button type="button" className="grid h-11 w-11 place-items-center rounded-full text-navy-600 hover:bg-coral-50 hover:text-coral-700" aria-label={`Supprimer la fiche de ${p.name}`} onClick={() => void remove(p)}><Trash2 size={16} aria-hidden /></button>
                  </div>
                </div>
                <Link href={s.href} className="btn btn-outline btn-sm mt-4">{s.label}</Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
