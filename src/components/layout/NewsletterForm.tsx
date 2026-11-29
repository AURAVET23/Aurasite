"use client";
import { useState } from "react";
import { Check } from "lucide-react";
import { getSupabase } from "@/lib/supabase";

export function NewsletterForm() {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle");
  const [consent, setConsent] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!consent) return;
    setState("busy");
    const sb = getSupabase();
    if (sb) {
      const { error } = await sb.from("newsletter_subscribers").insert({ email: email.trim().toLowerCase(), source: "footer", consent_at: new Date().toISOString() });
      // 23505 = déjà inscrit : on confirme sans révéler l'information
      if (error && error.code !== "23505") { setState("error"); return; }
    }
    setState("done");
  }

  if (state === "done")
    return <p className="flex items-center gap-2 rounded-2xl bg-white/10 p-4 font-semibold text-white" role="status"><Check size={20} aria-hidden className="text-coral-400" /> Inscription enregistrée. À bientôt dans votre boîte mail.</p>;

  return (
    <form onSubmit={submit} className="w-full">
      <div className="flex flex-col gap-2 sm:flex-row">
        <label htmlFor="nl-email" className="sr-only">Votre adresse e-mail</label>
        <input id="nl-email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="votre@email.tn" className="h-12 flex-1 rounded-full bg-white px-5 text-navy-900 placeholder:text-navy-400 focus:outline-none focus:ring-2 focus:ring-coral-400" />
        <button type="submit" disabled={state === "busy" || !consent} className="btn btn-primary h-12">S'inscrire</button>
      </div>
      <label className="mt-3 flex cursor-pointer items-start gap-2.5 text-xs text-navy-200">
        <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 h-4 w-4 accent-coral-500" required />
        <span>J'accepte de recevoir les e-mails d'AURA PET SHOP. Mes données ne sont pas partagées.</span>
      </label>
      {state === "error" && <p className="mt-2 text-sm font-semibold text-coral-300" role="alert">L'inscription n'a pas abouti. Vérifiez votre connexion et réessayez.</p>}
    </form>
  );
}
