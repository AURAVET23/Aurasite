"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, Heart, PawPrint, RotateCcw } from "lucide-react";
import { backend, BackendError, useAccount } from "@/lib/backend";
import { normalizeTnPhone } from "@/lib/format";
import { track } from "@/lib/analytics";

type Mode = "signin" | "signup" | "reset" | "newpass";

export function AuthForm() {
  const router = useRouter();
  const { account, loading } = useAccount();
  const [mode, setMode] = useState<Mode>("signin");
  const [f, setF] = useState({ email: "", password: "", firstName: "", lastName: "", phone: "", marketing: false });
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [back, setBack] = useState("/compte/");

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const r = q.get("retour");
    if (r && r.startsWith("/") && !r.startsWith("//")) setBack(r);
    if (q.get("mode") === "inscription") setMode("signup");
    if (q.get("mode") === "nouveau-mot-de-passe") setMode("newpass");
  }, []);
  // Arrivée par un lien de réinitialisation : le client est connecté, mais doit d'abord choisir son mot de passe.
  useEffect(() => { if (!loading && account && mode !== "newpass") router.replace(back); }, [account, loading, back, router, mode]);

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => { setF((s) => ({ ...s, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value })); setError(null); };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null); setInfo(null);
    if (mode !== "reset" && f.password.length < 8) return setError("Le mot de passe doit contenir au moins 8 caractères.");
    if (mode === "signup") {
      if (f.firstName.trim().length < 2 || f.lastName.trim().length < 2) return setError("Indiquez votre prénom et votre nom.");
      if (f.phone && !normalizeTnPhone(f.phone)) return setError("Indiquez un numéro tunisien à 8 chiffres, ou laissez le champ vide.");
    }
    setBusy(true);
    try {
      if (mode === "newpass") {
        await backend.updatePassword(f.password);
        router.replace("/compte/");
      } else if (mode === "reset") {
        await backend.resetPassword(f.email);
        setInfo("Si un compte existe avec cet e-mail, un lien de réinitialisation vient de lui être envoyé.");
      } else if (mode === "signup") {
        const r = await backend.signUp({ ...f, phone: normalizeTnPhone(f.phone) ?? "" });
        track("sign_up", { method: "email" });
        if (r.needsEmailConfirmation) setInfo("Compte créé. Ouvrez l'e-mail que nous venons de vous envoyer pour l'activer, puis connectez-vous.");
      } else {
        await backend.signIn(f.email, f.password);
        track("login", { method: "email" });
      }
    } catch (err) {
      setError(err instanceof BackendError ? err.message : "Une erreur est survenue. Vérifiez votre connexion et réessayez.");
    } finally { setBusy(false); }
  }

  const title = mode === "signin" ? "Connexion" : mode === "signup" ? "Créer mon compte" : mode === "newpass" ? "Nouveau mot de passe" : "Mot de passe oublié";
  return (
    <div className="container-page grid gap-10 pb-12 pt-10 lg:grid-cols-[1fr_1fr] lg:items-start">
      <div className="mx-auto w-full max-w-md rounded-[var(--radius-tile)] bg-white p-6 shadow-[var(--shadow-card)] sm:p-8">
        {(mode === "signin" || mode === "signup") && (
          <div className="mb-6 grid grid-cols-2 rounded-full bg-navy-50 p-1" role="tablist" aria-label="Connexion ou inscription">
            {(["signin", "signup"] as Mode[]).map((m) => (
              <button key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => { setMode(m); setError(null); setInfo(null); }} className={`h-10 rounded-full font-display text-sm font-bold transition ${mode === m ? "bg-white text-navy-900 shadow-sm" : "text-navy-600"}`}>
                {m === "signin" ? "J'ai un compte" : "Créer un compte"}
              </button>
            ))}
          </div>
        )}
        <h1 className="text-2xl font-extrabold">{title}</h1>
        <form onSubmit={submit} className="mt-5 space-y-4" noValidate>
          {mode === "signup" && (
            <div className="grid grid-cols-2 gap-3">
              <div><label className="field-label" htmlFor="a-first">Prénom</label><input id="a-first" className="field" autoComplete="given-name" value={f.firstName} onChange={set("firstName")} required /></div>
              <div><label className="field-label" htmlFor="a-last">Nom</label><input id="a-last" className="field" autoComplete="family-name" value={f.lastName} onChange={set("lastName")} required /></div>
            </div>
          )}
          {mode === "newpass" && !loading && !account && <p className="rounded-xl bg-amber-50 p-3 text-sm font-medium text-amber-600" role="alert">Ce lien a expiré ou a déjà été utilisé. Demandez-en un nouveau depuis « Mot de passe oublié ».</p>}
          {mode !== "newpass" && <div><label className="field-label" htmlFor="a-email">E-mail</label><input id="a-email" className="field" type="email" autoComplete="email" value={f.email} onChange={set("email")} required /></div>}
          {mode === "signup" && <div><label className="field-label" htmlFor="a-phone">Téléphone <span className="font-normal text-navy-500">(facultatif)</span></label><input id="a-phone" className="field" type="tel" inputMode="tel" autoComplete="tel" placeholder="20 123 456" value={f.phone} onChange={set("phone")} /></div>}
          {mode !== "reset" && (
            <div>
              <label className="field-label" htmlFor="a-pass">{mode === "newpass" ? "Votre nouveau mot de passe" : "Mot de passe"}</label>
              <input id="a-pass" className="field" type="password" autoComplete={mode === "signin" ? "current-password" : "new-password"} value={f.password} onChange={set("password")} required minLength={8} />
              {mode !== "signin" && <p className="field-hint">8 caractères au minimum.</p>}
            </div>
          )}
          {mode === "signup" && (
            <label className="flex cursor-pointer items-start gap-3 text-sm text-navy-700">
              <input type="checkbox" checked={f.marketing} onChange={set("marketing")} className="mt-0.5 h-[1.125rem] w-[1.125rem] accent-navy-900" />
              <span>Je souhaite recevoir les conseils et les offres d'AURA PET SHOP par e-mail.</span>
            </label>
          )}
          {error && <p className="rounded-xl bg-coral-50 p-3 text-sm font-medium text-coral-800" role="alert">{error}</p>}
          {info && <p className="rounded-xl bg-leaf-50 p-3 text-sm font-medium text-leaf-600" role="status">{info}</p>}
          <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={busy || (mode === "newpass" && !account)}>{busy ? "Un instant…" : mode === "signin" ? "Me connecter" : mode === "signup" ? "Créer mon compte" : mode === "newpass" ? "Enregistrer le mot de passe" : "Recevoir le lien"}</button>
        </form>
        <p className="mt-4 text-center text-sm">
          {mode === "signin" && <button type="button" className="font-semibold text-coral-700 underline underline-offset-2" onClick={() => { setMode("reset"); setError(null); }}>Mot de passe oublié ?</button>}
          {mode === "reset" && <button type="button" className="font-semibold text-coral-700 underline underline-offset-2" onClick={() => { setMode("signin"); setInfo(null); }}>Revenir à la connexion</button>}
        </p>
        {mode === "signup" && <p className="mt-3 text-center text-xs text-navy-500">En créant un compte, vous acceptez nos conditions générales de vente et notre politique de confidentialité.</p>}
      </div>

      <div className="mx-auto w-full max-w-md lg:pt-6">
        <h2 className="text-2xl font-extrabold">Ce que le compte vous apporte</h2>
        <ul className="mt-5 space-y-4">
          {[
            { icon: RotateCcw, t: "Commander à nouveau en deux gestes", d: "Votre historique et vos adresses sont enregistrés." },
            { icon: PawPrint, t: "Le profil de votre animal", d: "Âge, poids, particularités : retrouvez plus vite ce qui lui convient." },
            { icon: Bell, t: "Le suivi de vos commandes", d: "Une notification à chaque étape, de la confirmation à la livraison." },
            { icon: Heart, t: "Vos favoris sur tous vos appareils", d: "Mettez de côté sur le téléphone, commandez sur l'ordinateur." },
          ].map((x) => (
            <li key={x.t} className="flex gap-4">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-peach text-coral-700"><x.icon size={20} aria-hidden /></span>
              <div><p className="font-display font-bold">{x.t}</p><p className="text-sm text-navy-600">{x.d}</p></div>
            </li>
          ))}
        </ul>
        <p className="mt-6 text-sm text-navy-600">Le compte reste facultatif : vous pouvez commander sans vous inscrire.</p>
      </div>
    </div>
  );
}
