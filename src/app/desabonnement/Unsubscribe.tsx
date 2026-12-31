"use client";
import { useEffect, useState } from "react";
import Link from "@/components/ui/Link";
import { MailX } from "lucide-react";
import { backend, BackendError } from "@/lib/backend";

type State = { step: "busy" } | { step: "done" | "back"; email: string } | { step: "error"; message: string };

/** Lien « Se désabonner » des e-mails d'offres : un clic suffit, sans connexion ; on peut se réabonner aussitôt. */
export function Unsubscribe() {
  const [state, setState] = useState<State>({ step: "busy" });
  const [token, setToken] = useState("");

  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get("t") ?? "";
    setToken(t);
    if (!/^[0-9a-f-]{36}$/i.test(t)) { setState({ step: "error", message: "Ce lien de désabonnement est incomplet. Ouvrez-le depuis l'e-mail reçu, ou réglez vos préférences depuis votre compte." }); return; }
    backend.unsubscribe(t).then((email) => setState({ step: "done", email }))
      .catch((e) => setState({ step: "error", message: e instanceof BackendError && e.code !== "network" ? e.message : "Le désabonnement n'a pas abouti. Vérifiez votre connexion et rechargez la page." }));
  }, []);

  const resubscribe = () => backend.resubscribe(token).then((email) => setState({ step: "back", email })).catch(() => setState({ step: "error", message: "Le réabonnement n'a pas abouti. Réessayez dans un instant." }));

  return (
    <div className="container-page py-14">
      <div className="mx-auto flex max-w-lg flex-col items-center gap-4 rounded-[var(--radius-tile)] bg-white p-8 text-center shadow-[var(--shadow-card)] sm:p-10">
        <span className="grid h-16 w-16 place-items-center rounded-full bg-peach text-coral-700"><MailX size={28} aria-hidden /></span>
        {state.step === "busy" && <><h1 className="text-2xl font-extrabold">Désabonnement en cours…</h1><div className="h-5 w-48 animate-pulse rounded bg-navy-50" aria-busy="true" /></>}
        {state.step === "done" && (
          <>
            <h1 className="text-2xl font-extrabold">Vous êtes désabonné</h1>
            <p className="text-navy-700" role="status">L'adresse <strong>{state.email}</strong> ne recevra plus nos conseils ni nos offres.</p>
            <p className="text-sm text-navy-600">Les e-mails de suivi de commande continuent d'arriver : ils ne sont envoyés que lorsque vous commandez.</p>
            <div className="mt-2 flex flex-wrap justify-center gap-3">
              <Link href="/" className="btn btn-primary">Retour à la boutique</Link>
              <button type="button" className="btn btn-outline" onClick={resubscribe}>Me réabonner</button>
            </div>
          </>
        )}
        {state.step === "back" && (
          <>
            <h1 className="text-2xl font-extrabold">Vous êtes de nouveau inscrit</h1>
            <p className="text-navy-700" role="status">L'adresse <strong>{state.email}</strong> recevra de nouveau nos conseils et nos offres, de temps en temps.</p>
            <Link href="/" className="btn btn-primary mt-2">Retour à la boutique</Link>
          </>
        )}
        {state.step === "error" && (
          <>
            <h1 className="text-2xl font-extrabold">Désabonnement impossible</h1>
            <p className="text-navy-700" role="alert">{state.message}</p>
            <div className="mt-2 flex flex-wrap justify-center gap-3">
              <Link href="/compte/profil/" className="btn btn-primary">Régler mes préférences</Link>
              <Link href="/contact/" className="btn btn-outline">Nous contacter</Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
