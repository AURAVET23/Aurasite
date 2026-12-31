"use client";
import { useCallback, useEffect, useState } from "react";
import { Trash2, UserPlus } from "lucide-react";
import { admin, type StaffMember, type StaffRole } from "@/lib/admin";
import { AdminDone, AdminError, AdminTitle } from "@/components/admin/AdminShell";

// Les droits sont appliqués par la base (migration « roles_equipe ») ; ces textes les décrivent.
const ROLES: { id: StaffRole; name: string; can: string }[] = [
  { id: "support", name: "Employé", can: "Commandes, préparation et messages. Il ne voit ni les prix d'achat ni le chiffre d'affaires, et ne modifie ni les produits ni les prix." },
  { id: "manager", name: "Gestionnaire", can: "En plus : produits, prix, disponibilités, codes promo, avis, clients et tableau de bord. Il ne supprime rien et ne voit pas les prix d'achat." },
  { id: "admin", name: "Administrateur", can: "Tout : aussi les réglages, les tarifs de livraison, les prix d'achat, les e-mails, les campagnes, le journal et l'équipe. À réserver aux personnes de confiance." },
];
const options = ROLES.map((r) => <option key={r.id} value={r.id}>{r.name}</option>);
const since = (iso: string) => new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });

const sure = (role: StaffRole, who: string) => role !== "admin" || confirm(`Donner tous les droits à ${who} ? Cette personne pourra tout modifier, y compris les prix, les réglages et l'équipe.`);

export default function AdminTeam() {
  const [list, setList] = useState<StaffMember[] | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ email: "", role: "support" as StaffRole });
  const load = useCallback(() => Promise.all([admin.staff(), admin.isAdmin()]).then(([l, a]) => { setList(l); setIsAdmin(a); }).catch((e) => setError(e.message)), []);
  useEffect(() => { load(); }, [load]);
  const run = async (fn: () => Promise<void>, message: string) => {
    setBusy(true); setError(null); setDone(null);
    try { await fn(); await load(); setDone(message); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  /** Se retirer ses propres droits ne se rattrape pas seul : il faut alors un autre administrateur. */
  const leave = (m: StaffMember, what: string) => !m.is_me || confirm(`${what} Vous n'aurez plus accès à cette page, et seul un autre administrateur pourra revenir en arrière.`);
  const name = (m: StaffMember) => [m.first_name, m.last_name].filter(Boolean).join(" ") || m.email;

  return (
    <>
      <AdminTitle title="Équipe" />
      <p className="-mt-3 mb-5 max-w-3xl text-sm text-navy-600">Les personnes qui ont accès à cette administration. Le rôle choisi limite ce que chacune peut voir et modifier.</p>
      <dl className="mb-6 grid gap-3 md:grid-cols-3">
        {ROLES.map((r) => <div key={r.id} className="rounded-[var(--radius-card)] bg-sand p-4"><dt className="font-display font-bold">{r.name}</dt><dd className="mt-1 text-sm text-navy-700">{r.can}</dd></div>)}
      </dl>
      <AdminError error={error} />
      <AdminDone message={done} />

      {list == null ? (!error && <div className="h-40 animate-pulse rounded-[var(--radius-card)] bg-white" aria-busy="true" />) : (
        <>
          <ul className="space-y-3">
            {list.map((m) => (
              <li key={m.user_id} className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-[var(--radius-card)] bg-white p-5 shadow-[var(--shadow-card)]">
                <div className="min-w-0 flex-1 basis-56">
                  <p className="font-display font-bold">{name(m)} {m.is_me && <span className="badge badge-soft ml-1 align-middle">Vous</span>} {!m.is_active && <span className="badge badge-mute ml-1 align-middle">Accès suspendu</span>}</p>
                  <p className="truncate text-sm text-navy-600">{m.email} · dans l'équipe depuis le {since(m.created_at)}</p>
                </div>
                {isAdmin ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <select aria-label={`Rôle de ${name(m)}`} className="field !min-h-10 !w-auto !py-1.5" value={m.role} disabled={busy}
                      onChange={(e) => leave(m, "Changer votre propre rôle ?") && sure(e.target.value as StaffRole, name(m)) && run(() => admin.saveStaff(m.email, e.target.value as StaffRole, m.is_active), `${name(m)} : rôle mis à jour.`)}>
                      {options}
                    </select>
                    <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={() => leave(m, "Suspendre votre propre accès ?") && run(() => admin.saveStaff(m.email, m.role, !m.is_active), m.is_active ? `Accès de ${name(m)} suspendu.` : `Accès de ${name(m)} rétabli.`)}>{m.is_active ? "Suspendre l'accès" : "Rétablir l'accès"}</button>
                    <button type="button" aria-label={`Retirer ${name(m)} de l'équipe`} className="grid h-10 w-10 place-items-center rounded-full text-navy-600 hover:bg-coral-50 hover:text-coral-700" disabled={busy}
                      onClick={() => { if (confirm(`Retirer ${name(m)} de l'équipe ? Son compte client reste intact.`)) run(() => admin.removeStaff(m.user_id), `${name(m)} ne fait plus partie de l'équipe.`); }}><Trash2 size={18} aria-hidden /></button>
                  </div>
                ) : <span className="badge badge-mute">{ROLES.find((r) => r.id === m.role)?.name}</span>}
              </li>
            ))}
          </ul>

          {isAdmin ? (
            <form className="mt-6 rounded-[var(--radius-card)] bg-white p-5 shadow-[var(--shadow-card)]" aria-labelledby="t-add"
              onSubmit={(e) => { e.preventDefault(); const email = form.email.trim(); if (sure(form.role, email)) run(async () => { await admin.saveStaff(email, form.role); setForm({ email: "", role: "support" }); }, `${email} fait maintenant partie de l'équipe.`); }}>
              <h2 id="t-add" className="font-display text-lg font-extrabold">Ajouter une personne</h2>
              <p className="mt-1 text-sm text-navy-600">Elle doit d'abord créer son compte sur la boutique, avec l'adresse e-mail indiquée ici. Elle se connecte ensuite avec ce même compte.</p>
              <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto_auto] sm:items-end">
                <div><label className="field-label" htmlFor="t-email">Adresse e-mail de son compte</label><input id="t-email" className="field" type="email" required autoComplete="off" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="prenom@exemple.tn" /></div>
                <div><label className="field-label" htmlFor="t-role">Rôle</label><select id="t-role" className="field" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as StaffRole })}>{options}</select></div>
                <button type="submit" className="btn btn-navy" disabled={busy}><UserPlus size={17} aria-hidden /> Ajouter</button>
              </div>
            </form>
          ) : <p className="mt-6 rounded-[var(--radius-card)] bg-sand p-5 text-sm text-navy-700">Seul un administrateur peut ajouter une personne, changer un rôle ou retirer un accès.</p>}
        </>
      )}
    </>
  );
}
