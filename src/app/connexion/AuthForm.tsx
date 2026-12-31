"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, Heart, MailCheck, PawPrint, RotateCcw } from "lucide-react";
import Link from "@/components/ui/Link";
import { backend, BackendError, useAccount } from "@/lib/backend";
import { normalizeTnPhone } from "@/lib/format";
import { track } from "@/lib/analytics";
import { isStaffAccount } from "@/lib/staff";

type Mode = "signin" | "signup" | "reset" | "newpass" | "verify";
const RESEND_DELAY = 60; // secondes entre deux envois du code

export function AuthForm() {
  const router = useRouter();
  const { account, loading } = useAccount();
  const [mode, setMode] = useState<Mode>("signin");
  const [f, setF] = useState({ email: "", password: "", firstName: "", lastName: "", phone: "", marketing: false, code: "" });
  const [wait, setWait] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [back, setBack] = useState<string | null>(null); // page demandée avant la connexion ; null = accueil du compte
  const [link, setLink] = useState<"wait" | "ok" | "expired">("wait"); // lien « mot de passe oublié » reçu par e-mail

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const r = q.get("retour");
    // Retour après connexion : seulement une page de la boutique. Un lien piégé (« /\\autre-site », tabulation, « // »)
    // ne doit jamais conduire hors du site.
    if (r && /^\/(?!\/)[A-Za-z0-9\-._~\/?=&%]*$/.test(r) && !/%5c|%09|%0a|%0d|%2f%2f/i.test(r)) setBack(r);
    if (q.get("mode") === "inscription") setMode("signup");
    if (q.get("mode") === "nouveau-mot-de-passe") setMode("newpass");
    // Lien de confirmation expiré ou déjà utilisé : on explique, et la connexion proposera un nouveau code.
    if (q.get("mode") === "lien-expire") setInfo("Ce lien a expiré ou a déjà été utilisé. Connectez-vous : si votre adresse n'est pas encore confirmée, nous vous enverrons un nouveau code.");
  }, []);
  useEffect(() => { if (wait <= 0) return; const t = setTimeout(() => setWait((w) => w - 1), 1000); return () => clearTimeout(t); }, [wait]);
  // Arrivée par un lien de réinitialisation : le client est connecté, mais doit d'abord choisir son mot de passe.
  // Sans page demandée, un membre de l'équipe arrive dans l'administration, un client dans son espace.
  useEffect(() => {
    if (loading || !account || mode === "newpass") return;
    if (back) { router.replace(back); return; }
    let alive = true;
    isStaffAccount().then((staff) => alive && router.replace(staff ? "/admin/" : "/compte/"));
    return () => { alive = false; };
  }, [account, loading, back, router, mode]);

  // Le mot de passe se change sans l'ancien seulement si la session vient du lien reçu. Compte simplement resté ouvert :
  // la page Sécurité, qui demande le mot de passe actuel.
  useEffect(() => {
    if (loading || mode !== "newpass" || link !== "wait") return;
    let alive = true;
    backend.recoverySession().catch(() => false).then((ok) => {
      if (!alive) return;
      if (!ok && account) router.replace("/compte/securite/");
      else setLink(ok ? "ok" : "expired");
    });
    return () => { alive = false; };
  }, [account, loading, link, mode, router]);

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => { setF((s) => ({ ...s, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value })); setError(null); };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null); setInfo(null);
    if (mode === "verify") {
      if (!/^\d{6,8}$/.test(f.code.replace(/\s/g, ""))) return setError("Saisissez le code à chiffres reçu par e-mail.");
      setBusy(true);
      try { await backend.verifyEmail(f.email, f.code); track("sign_up_verified", { method: "email" }); }
      catch (err) { setError(err instanceof BackendError ? err.message : "Une erreur est survenue. Vérifiez votre connexion et réessayez."); }
      finally { setBusy(false); }
      return;
    }
    if (mode !== "newpass" && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(f.email.trim())) return setError("Indiquez une adresse e-mail complète, par exemple prenom@exemple.tn.");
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
        if (r.needsEmailConfirmation) { setMode("verify"); setWait(RESEND_DELAY); }
      } else {
        await backend.signIn(f.email, f.password);
        track("login", { method: "email" });
      }
    } catch (err) {
      // Compte créé mais adresse jamais confirmée : on renvoie un code et on ouvre l'écran de vérification.
      if (err instanceof BackendError && err.code === "unverified") {
        setMode("verify"); setInfo(err.message);
        backend.resendVerification(f.email).then(() => setWait(RESEND_DELAY)).catch(() => {});
      } else setError(err instanceof BackendError ? err.message : "Une erreur est survenue. Vérifiez votre connexion et réessayez.");
    } finally { setBusy(false); }
  }
  async function resend() {
    setError(null); setInfo(null);
    try { await backend.resendVerification(f.email); setWait(RESEND_DELAY); setInfo("Nouveau code envoyé. Pensez à regarder dans les indésirables."); }
    catch (err) { setError(err instanceof BackendError ? err.message : "L'envoi n'a pas abouti. Réessayez dans un instant."); }
  }

  const expired = mode === "newpass" && link === "expired";
  const title = mode === "signin" ? "Connexion" : mode === "signup" ? "Créer mon compte" : mode === "newpass" ? "Nouveau mot de passe" : mode === "verify" ? "Vérifiez votre adresse e-mail" : "Mot de passe oublié";
  return (
    <div className="container-page grid gap-10 pb-12 pt-10 lg:grid-cols-[1fr_1fr] lg:items-start">
      <div className="mx-auto w-full max-w-md rounded-[var(--radius-tile)] bg-white p-6 shadow-[var(--shadow-card)] sm:p-8">
        {(mode === "signin" || mode === "signup") && (
          <div className="mb-6 grid grid-cols-2 rounded-full bg-navy-50 p-1" role="tablist" aria-label="Connexion ou inscription">
            {(["signin", "signup"] as Mode[]).map((m) => (
              <button key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => { setMode(m); setError(null); setInfo(null); }} className={`h-11 rounded-full px-1 font-display text-[0.8125rem] font-bold transition min-[360px]:text-sm ${mode === m ? "bg-white text-navy-900 shadow-sm" : "text-navy-600"}`}>
                {m === "signin" ? "J'ai un compte" : "Créer un compte"}
              </button>
            ))}
          </div>
        )}
        {mode === "verify" && <span className="mb-4 grid h-12 w-12 place-items-center rounded-full bg-peach text-coral-700"><MailCheck size={22} aria-hidden /></span>}
        <h1 className="text-2xl font-extrabold">{title}</h1>
        {mode === "verify" && (
          <p className="mt-3 text-[0.9375rem] leading-relaxed text-navy-700">
            Nous avons envoyé un code à <strong className="wrap-anywhere">{f.email}</strong>. Saisissez-le ci-dessous, ou ouvrez le lien du message : votre compte s'active aussitôt.
            {backend.demo && <span className="mt-2 block rounded-xl bg-amber-50 p-3 text-sm font-medium text-amber-600">Version de test : aucun e-mail n'est envoyé. Le code est 123456.</span>}
          </p>
        )}
        <form onSubmit={submit} className="mt-5 space-y-4" noValidate>
          {mode === "verify" && (
            <div>
              <label className="field-label" htmlFor="a-code">Code reçu par e-mail</label>
              <input id="a-code" className="field text-center font-display text-2xl font-extrabold tracking-[0.3em]" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]*" maxLength={9} placeholder="······" value={f.code} onChange={(e) => { setF((s) => ({ ...s, code: e.target.value.replace(/[^\d ]/g, "") })); setError(null); }} autoFocus />
              <p className="field-hint">Le message peut mettre une minute à arriver. Regardez aussi dans les indésirables.</p>
            </div>
          )}
          {mode === "signup" && (
            <div className="grid grid-cols-2 gap-3">
              <div><label className="field-label" htmlFor="a-first">Prénom</label><input id="a-first" className="field" autoComplete="given-name" maxLength={80} value={f.firstName} onChange={set("firstName")} required /></div>
              <div><label className="field-label" htmlFor="a-last">Nom</label><input id="a-last" className="field" autoComplete="family-name" maxLength={80} value={f.lastName} onChange={set("lastName")} required /></div>
            </div>
          )}
          {expired && <p className="rounded-xl bg-amber-50 p-3 text-sm font-medium text-amber-600" role="alert">Ce lien a expiré ou a déjà été utilisé. Demandez-en un nouveau : il vous sera envoyé par e-mail.</p>}
          {mode !== "newpass" && mode !== "verify" && <div><label className="field-label" htmlFor="a-email">E-mail</label><input id="a-email" className="field" type="email" autoComplete="email" maxLength={254} value={f.email} onChange={set("email")} required /></div>}
          {mode === "signup" && <div><label className="field-label" htmlFor="a-phone">Téléphone <span className="font-normal text-navy-500">(facultatif)</span></label><input id="a-phone" className="field" type="tel" inputMode="tel" autoComplete="tel" placeholder="20 123 456" maxLength={30} value={f.phone} onChange={set("phone")} /></div>}
          {mode !== "reset" && mode !== "verify" && !expired && (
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
          {expired ? <button type="button" className="btn btn-primary btn-lg btn-block whitespace-normal px-4 max-[359px]:text-base" onClick={() => setMode("reset")}>Recevoir un nouveau lien</button>
            : <button type="submit" className="btn btn-primary btn-lg btn-block whitespace-normal px-4 max-[359px]:text-base" disabled={busy || (mode === "newpass" && link !== "ok")}>{busy ? "Un instant…" : mode === "verify" ? "Confirmer mon adresse" : mode === "signin" ? "Me connecter" : mode === "signup" ? "Créer mon compte" : mode === "newpass" ? "Enregistrer le mot de passe" : "Recevoir le lien"}</button>}
        </form>
        <p className="mt-4 text-center text-sm">
          {mode === "signin" && <button type="button" className="inline-flex min-h-11 items-center font-semibold text-coral-700 underline underline-offset-2" onClick={() => { setMode("reset"); setError(null); }}>Mot de passe oublié ?</button>}
          {mode === "reset" && <button type="button" className="inline-flex min-h-11 items-center font-semibold text-coral-700 underline underline-offset-2" onClick={() => { setMode("signin"); setInfo(null); }}>Revenir à la connexion</button>}
          {mode === "verify" && (
            <span className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
              <button type="button" className="inline-flex min-h-11 items-center font-semibold text-coral-700 underline underline-offset-2 disabled:text-navy-500 disabled:no-underline" onClick={resend} disabled={wait > 0}>{wait > 0 ? `Renvoyer le code dans ${wait} s` : "Renvoyer le code"}</button>
              <button type="button" className="inline-flex min-h-11 items-center font-semibold text-navy-700 underline underline-offset-2" onClick={() => { setMode("signup"); setError(null); setInfo(null); setF((s) => ({ ...s, code: "" })); }}>Modifier mon adresse</button>
            </span>
          )}
        </p>
        {mode === "signup" && <p className="mt-3 text-center text-xs text-navy-500">En créant un compte, vous acceptez nos <Link href="/cgv/" target="_blank" className="underline underline-offset-2 hover:text-navy-900">conditions générales de vente</Link> et notre <Link href="/confidentialite/" target="_blank" className="underline underline-offset-2 hover:text-navy-900">politique de confidentialité</Link>.</p>}
      </div>

      <div className="mx-auto w-full max-w-md lg:pt-6">
        <h2 className="text-2xl font-extrabold">Ce que le compte vous apporte</h2>
        <ul className="mt-5 space-y-4">
          {[
            { icon: RotateCcw, t: "Commander à nouveau en deux gestes", d: "Votre historique et vos adresses sont enregistrés." },
            { icon: PawPrint, t: "Le profil de votre animal", d: "Âge, poids, particularités : retrouvez plus vite ce qui lui convient." },
            { icon: Bell, t: "Le suivi de vos commandes", d: "Une notification à chaque étape, de la confirmation à la livraison." },
            { icon: Heart, t: "Vos favoris sur tous vos appareils", d: "Mettez de côté sur le téléphone, commandez sur l'ordinateur." },
          ].map((x) => (
            <li key={x.t} className="flex gap-4">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-peach text-coral-700"><x.icon size={20} aria-hidden /></span>
              <div><p className="font-display font-bold">{x.t}</p><p className="text-sm text-navy-600">{x.d}</p></div>
            </li>
          ))}
        </ul>
        <p className="mt-6 text-sm text-navy-600">Le compte reste facultatif : vous pouvez commander sans vous inscrire.</p>
      </div>
    </div>
  );
}
