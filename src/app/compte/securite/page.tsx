"use client";
import { useState } from "react";
import Link from "@/components/ui/Link";
import { Eye, EyeOff } from "lucide-react";
import { asset } from "@/lib/config";
import { backend, BackendError } from "@/lib/backend";
import { useMe } from "@/components/account/AccountShell";

export default function SecurityPage() {
  const { account, leave } = useMe();
  const [f, setF] = useState({ current: "", next: "" });
  const [show, setShow] = useState(false);
  const [pw, setPw] = useState<{ busy: boolean; done: boolean; error: string | null }>({ busy: false, done: false, error: null });
  const [reset, setReset] = useState<"idle" | "busy" | "sent">("idle");
  const [out, setOut] = useState<{ busy: boolean; error: string | null }>({ busy: false, error: null });
  const [del, setDel] = useState<{ step: "idle" | "ask" | "sent"; busy: boolean; error: string | null }>({ step: "idle", busy: false, error: null });

  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    if (f.next.length < 8) return setPw({ busy: false, done: false, error: "Le nouveau mot de passe doit contenir au moins 8 caractères." });
    if (f.next === f.current) return setPw({ busy: false, done: false, error: "Le nouveau mot de passe est identique à l'actuel." });
    setPw({ busy: true, done: false, error: null });
    try { await backend.changePassword(f.current, f.next); setF({ current: "", next: "" }); setPw({ busy: false, done: true, error: null }); }
    catch (err) { setPw({ busy: false, done: false, error: err instanceof BackendError ? err.message : "Le mot de passe n'a pas pu être changé. Réessayez." }); }
  }
  async function sendReset() {
    setReset("busy"); setPw({ busy: false, done: false, error: null });
    try { await backend.resetPassword(account.email); setReset("sent"); }
    catch (err) { setReset("idle"); setPw({ busy: false, done: false, error: err instanceof BackendError ? err.message : "Le lien n'a pas pu être envoyé. Réessayez dans un moment." }); }
  }
  async function signOutEverywhere() {
    setOut({ busy: true, error: null }); leave();
    try { await backend.signOutEverywhere(); window.location.assign(asset("/connexion/")); }
    catch { leave(false); setOut({ busy: false, error: "La déconnexion n'a pas abouti. Réessayez." }); }
  }
  async function requestDeletion() {
    setDel({ step: "ask", busy: true, error: null });
    const name = `${account.firstName} ${account.lastName}`.trim();
    try {
      await backend.sendContactMessage({
        name: name.length >= 2 ? name : account.email, contact: account.email, topic: "autre", orderNumber: "",
        message: `Demande de suppression de compte.\nJe souhaite que mon compte client (${account.email}) et mes données personnelles soient supprimés.`,
      });
      setDel({ step: "sent", busy: false, error: null });
    } catch (err) { setDel({ step: "ask", busy: false, error: err instanceof BackendError ? err.message : "La demande n'a pas pu être envoyée. Réessayez." }); }
  }

  return (
    <div>
      <h1 className="text-3xl font-extrabold">Sécurité</h1>

      <form onSubmit={changePassword} className="mt-6 max-w-2xl rounded-[var(--radius-card)] bg-white p-5 shadow-[var(--shadow-card)] sm:p-7">
        <h2 className="font-display text-lg font-extrabold">Changer mon mot de passe</h2>
        {/* Champ caché : les gestionnaires de mots de passe rattachent le nouveau mot de passe au bon compte. */}
        <input type="email" name="username" autoComplete="username" value={account.email} readOnly hidden />
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div><label className="field-label" htmlFor="se-current">Mot de passe actuel</label><input id="se-current" className="field" type={show ? "text" : "password"} autoComplete="current-password" value={f.current} onChange={(e) => setF({ ...f, current: e.target.value })} required /></div>
          <div><label className="field-label" htmlFor="se-next">Nouveau mot de passe</label><input id="se-next" className="field" type={show ? "text" : "password"} autoComplete="new-password" value={f.next} onChange={(e) => setF({ ...f, next: e.target.value })} required minLength={8} aria-describedby="se-hint" /><p id="se-hint" className="field-hint">8 caractères au minimum.</p></div>
        </div>
        <button type="button" onClick={() => setShow((s) => !s)} aria-pressed={show} className="mt-3 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-navy-700 hover:text-navy-950">
          {show ? <EyeOff size={17} aria-hidden /> : <Eye size={17} aria-hidden />} {show ? "Masquer les mots de passe" : "Afficher les mots de passe"}
        </button>
        {pw.error && <p className="field-error" role="alert">{pw.error}</p>}
        {reset === "sent" && <p className="mt-3 text-sm font-semibold text-leaf-600" role="status">Nous vous avons envoyé un lien à {account.email} pour choisir un nouveau mot de passe.{backend.demo ? " (Démonstration : aucun e-mail n'est réellement envoyé.)" : ""}</p>}
        {pw.done && <p className="mt-3 text-sm font-semibold text-leaf-600" role="status">Mot de passe changé. Utilisez-le à votre prochaine connexion.</p>}
        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
          <button type="submit" className="btn btn-primary" disabled={pw.busy}>Changer le mot de passe</button>
          <button type="button" onClick={sendReset} disabled={reset === "busy"} className="inline-flex min-h-11 items-center text-sm font-semibold text-navy-700 underline underline-offset-2 hover:text-coral-700">Mot de passe actuel oublié ?</button>
        </div>
      </form>

      <section aria-labelledby="se-devices" className="mt-5 max-w-2xl rounded-[var(--radius-card)] bg-white p-5 shadow-[var(--shadow-card)] sm:p-7">
        <h2 id="se-devices" className="font-display text-lg font-extrabold">Mes appareils</h2>
        <p className="mt-1 text-sm text-navy-600">Vous vous êtes connecté sur un téléphone ou un ordinateur qui n'est pas le vôtre ? Fermez votre session sur tous vos appareils, celui-ci compris, puis reconnectez-vous.</p>
        {out.error && <p className="field-error" role="alert">{out.error}</p>}
        <button type="button" className="btn btn-outline mt-4" onClick={signOutEverywhere} disabled={out.busy}>Me déconnecter partout</button>
      </section>

      <section aria-labelledby="se-delete" className="mt-5 max-w-2xl rounded-[var(--radius-card)] bg-white p-5 shadow-[var(--shadow-card)] sm:p-7">
        <h2 id="se-delete" className="font-display text-lg font-extrabold">Supprimer mon compte</h2>
        {del.step === "sent" ? (
          <p className="mt-2 text-sm font-semibold text-leaf-600" role="status">Demande envoyée. L'équipe vous répond à {account.email} pour confirmer la suppression.{backend.demo ? " (Démonstration : aucun message n'est réellement envoyé.)" : ""}</p>
        ) : (
          <>
            <p className="mt-1 text-sm text-navy-600">Votre demande est transmise à l'équipe, qui supprime votre compte, vos adresses, vos favoris et le profil de vos animaux, puis vous le confirme par e-mail. Une commande en cours reste livrée normalement. Le détail figure dans la <Link href="/confidentialite/" className="font-semibold underline underline-offset-2 hover:text-coral-700">politique de confidentialité</Link>.</p>
            {del.error && <p className="field-error" role="alert">{del.error}</p>}
            {del.step === "idle" ? (
              <button type="button" className="btn btn-outline mt-4" onClick={() => setDel({ step: "ask", busy: false, error: null })}>Demander la suppression</button>
            ) : (
              <div className="mt-4 rounded-2xl bg-sand p-4" role="group" aria-label="Confirmer la demande de suppression">
                <p className="text-sm font-semibold">Envoyer la demande de suppression du compte {account.email} ?</p>
                <div className="mt-3 flex flex-wrap gap-3">
                  <button type="button" className="btn btn-navy btn-sm" onClick={requestDeletion} disabled={del.busy}>Oui, envoyer la demande</button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setDel({ step: "idle", busy: false, error: null })} disabled={del.busy}>Non, garder mon compte</button>
                </div>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}
