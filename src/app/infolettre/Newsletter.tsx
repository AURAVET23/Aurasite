"use client";
import { useEffect, useState } from "react";
import Link from "@/components/ui/Link";
import { BellRing, BookOpen, MailCheck, Tag } from "lucide-react";
import { backend, BackendError } from "@/lib/backend";
import { NewsletterForm } from "@/components/layout/NewsletterForm";

type Confirm = { step: "none" | "busy" } | { step: "done"; email: string } | { step: "error"; message: string };

/** Page de l'infolettre : ce que l'on reçoit, inscription, et confirmation depuis le lien reçu par e-mail. */
export function Newsletter() {
  const [confirm, setConfirm] = useState<Confirm>({ step: "none" });
  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get("confirmer");
    if (!t) return;
    if (!/^[0-9a-f-]{36}$/i.test(t)) { setConfirm({ step: "error", message: "Ce lien de confirmation est incomplet. Ouvrez-le depuis l'e-mail reçu, ou inscrivez-vous de nouveau ci-dessous." }); return; }
    setConfirm({ step: "busy" });
    backend.confirmNewsletter(t).then((email) => setConfirm({ step: "done", email }))
      .catch((e) => setConfirm({ step: "error", message: e instanceof BackendError && e.code !== "network" ? e.message : "La confirmation n'a pas abouti. Vérifiez votre connexion et rechargez la page." }));
  }, []);

  return (
    <div className="container-page pb-14 pt-10">
      <div className="mx-auto max-w-3xl">
        {confirm.step !== "none" && (
          <div className="mb-8 flex items-start gap-4 rounded-[var(--radius-card)] bg-white p-5 shadow-[var(--shadow-card)]">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-peach text-coral-700"><MailCheck size={22} aria-hidden /></span>
            {confirm.step === "busy" && <p className="pt-3 font-semibold" aria-busy="true">Confirmation en cours…</p>}
            {confirm.step === "done" && <div role="status"><p className="font-display text-lg font-extrabold">Inscription confirmée</p><p className="mt-1 text-navy-700">L'adresse <strong>{confirm.email}</strong> recevra nos conseils et nos offres, de temps en temps. Chaque e-mail contient un lien pour se désabonner.</p></div>}
            {confirm.step === "error" && <div role="alert"><p className="font-display text-lg font-extrabold">Confirmation impossible</p><p className="mt-1 text-navy-700">{confirm.message}</p></div>}
          </div>
        )}

        <h1 className="text-3xl font-extrabold sm:text-4xl">Des conseils utiles, pas de spam</h1>
        <p className="mt-3 max-w-2xl text-lg leading-relaxed text-navy-700">Un e-mail de temps en temps, écrit pour les maîtres de chats et de chiens en Tunisie. Vous vous désabonnez en un clic, à tout moment.</p>

        <ul className="mt-8 grid gap-4 sm:grid-cols-3">
          {[
            { icon: BookOpen, t: "Des conseils pour bien choisir", d: "Alimentation, hygiène, transition alimentaire : l'essentiel, expliqué simplement." },
            { icon: BellRing, t: "Un rappel au bon moment", d: "Quand le sac de croquettes approche de la fin, nous vous le rappelons." },
            { icon: Tag, t: "Les offres du moment", d: "Les promotions en cours sur la boutique, sans exagération ni faux rabais." },
          ].map((x) => (
            <li key={x.t} className="rounded-[var(--radius-card)] bg-white p-5 shadow-[var(--shadow-card)]">
              <span className="grid h-11 w-11 place-items-center rounded-full bg-peach text-coral-700"><x.icon size={20} aria-hidden /></span>
              <p className="mt-3 font-display font-bold">{x.t}</p>
              <p className="mt-1 text-sm text-navy-600">{x.d}</p>
            </li>
          ))}
        </ul>

        <section className="mt-8 rounded-[var(--radius-tile)] bg-navy-900 p-6 sm:p-8" aria-labelledby="t-inscription">
          <h2 id="t-inscription" className="text-xl font-extrabold text-white">Je m'inscris</h2>
          <p className="mt-1 mb-4 text-sm text-navy-200">Nous vous envoyons d'abord un e-mail pour confirmer votre adresse.</p>
          <NewsletterForm source="page-infolettre" idPrefix="nlp" />
        </section>
        <p className="mt-5 text-sm text-navy-600">Vous avez un compte ? Réglez vos préférences depuis <Link href="/compte/profil/" className="font-semibold text-coral-700 underline underline-offset-2">Mon compte</Link>. Vos données ne sont jamais partagées : voir notre <Link href="/confidentialite/" className="font-semibold text-coral-700 underline underline-offset-2">politique de confidentialité</Link>.</p>
      </div>
    </div>
  );
}
