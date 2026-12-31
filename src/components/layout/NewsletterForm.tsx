"use client";
import { useState } from "react";
import { Check } from "lucide-react";
import { backend, BackendError } from "@/lib/backend";

/** Inscription aux conseils et offres. L'adresse est confirmée par un clic dans un e-mail avant tout envoi. */
export function NewsletterForm({ source = "footer", idPrefix = "nl" }: { source?: string; idPrefix?: string }) {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  const [error, setError] = useState<string | null>(null);
  const [consent, setConsent] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!consent) return;
    setState("busy"); setError(null);
    // Inscription par fonction SQL : idempotente, ne révèle pas si l'adresse est déjà inscrite.
    try { await backend.subscribeNewsletter(email, source); setState("done"); }
    catch (err) { setState("idle"); setError(err instanceof BackendError && err.code !== "network" ? err.message : "L'inscription n'a pas abouti. Vérifiez votre connexion, puis réessayez."); }
  }

  if (state === "done")
    return <p className="flex items-start gap-2 rounded-2xl bg-white/10 p-4 font-semibold text-white" role="status"><Check size={20} aria-hidden className="mt-0.5 shrink-0 text-coral-400" /> <span>Inscription enregistrée. {backend.demo ? "Version de test : aucun e-mail n'est envoyé." : "Ouvrez l'e-mail que nous venons de vous envoyer pour la confirmer."}</span></p>;

  return (
    <form onSubmit={submit} className="w-full">
      <div className="flex flex-col gap-2 sm:flex-row">
        <label htmlFor={`${idPrefix}-email`} className="sr-only">Votre adresse e-mail</label>
        <input id={`${idPrefix}-email`} type="email" required autoComplete="email" maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="votre@email.tn" className="h-12 min-h-12 w-full rounded-full bg-white px-5 sm:w-auto sm:flex-1 text-navy-900 placeholder:text-navy-400 focus:outline-none focus:ring-2 focus:ring-coral-400" />
        <button type="submit" disabled={state === "busy" || !consent} className="btn btn-primary h-12">S'inscrire</button>
      </div>
      <label className="mt-3 flex min-h-11 cursor-pointer items-start gap-3 py-1 text-xs text-navy-200">
        <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="h-5 w-5 shrink-0 accent-coral-500" required />
        <span>J'accepte de recevoir les e-mails d'AURA PET SHOP. Mes données ne sont pas partagées.</span>
      </label>
      {error && <p className="mt-2 text-sm font-semibold text-coral-300" role="alert">{error}</p>}
    </form>
  );
}
