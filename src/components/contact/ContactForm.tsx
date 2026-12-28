"use client";
import { useEffect, useState } from "react";
import { CheckCircle2, Send } from "lucide-react";
import { backend, useAccount, type ContactTopic } from "@/lib/backend";
import { isDemo } from "@/lib/config";

const TOPICS: [ContactTopic, string][] = [["question", "Une question"], ["commande", "Une commande"], ["produit", "Un produit"], ["autre", "Autre"]];

/** Formulaire « Nous contacter » : le message arrive dans l'administration, l'équipe répond par téléphone ou par e-mail. */
export function ContactForm() {
  const { account } = useAccount();
  const [f, setF] = useState({ name: "", contact: "", topic: "question" as ContactTopic, orderNumber: "", message: "", site: "" });
  const [state, setState] = useState<"idle" | "busy" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((v) => ({ ...v, [k]: e.target.value }));

  // Client connecté : nom et coordonnées déjà connus, il n'a plus qu'à écrire.
  useEffect(() => {
    if (!account) return;
    setF((v) => ({ ...v, name: v.name || `${account.firstName} ${account.lastName}`.trim(), contact: v.contact || account.phone || account.email }));
  }, [account]);
  // Lien depuis une commande : /contact/?commande=AP-…
  useEffect(() => {
    const n = new URLSearchParams(window.location.search).get("commande");
    if (n) setF((v) => ({ ...v, topic: "commande", orderNumber: n.slice(0, 24) }));
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (f.site) return setState("sent"); // champ piège rempli : un robot, on ne transmet rien
    setState("busy"); setError(null);
    try {
      await backend.sendContactMessage({ name: f.name, contact: f.contact, message: f.message, topic: f.topic, orderNumber: f.topic === "commande" ? f.orderNumber : "" });
      setState("sent");
    } catch (err) {
      setError((err as Error).message || "L'envoi n'a pas abouti. Vérifiez votre connexion et réessayez.");
      setState("idle");
    }
  }

  if (state === "sent") return (
    <div className="rounded-[var(--radius-card)] bg-white p-6 shadow-[var(--shadow-card)] sm:p-8" role="status">
      <CheckCircle2 size={36} className="animate-pop text-leaf-600" aria-hidden />
      <h2 className="mt-3 font-display text-xl font-extrabold">Message envoyé</h2>
      <p className="mt-2 text-navy-700">{isDemo ? "Ceci est la démonstration : le message n'a pas été transmis." : "Nous vous répondons au numéro ou à l'adresse indiqués, dès que possible."}</p>
      <button type="button" className="btn btn-outline btn-sm mt-5" onClick={() => { setF((v) => ({ ...v, message: "", orderNumber: "" })); setState("idle"); }}>Écrire un autre message</button>
    </div>
  );

  return (
    <form onSubmit={submit} className="rounded-[var(--radius-card)] bg-white p-5 shadow-[var(--shadow-card)] sm:p-8" aria-labelledby="contact-form-title">
      <h2 id="contact-form-title" className="font-display text-xl font-extrabold">Écrivez-nous</h2>
      <p className="mt-1 text-[0.9375rem] text-navy-700">Nous répondons par téléphone ou par e-mail, selon ce que vous indiquez.</p>
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <div><label className="field-label" htmlFor="c-name">Votre nom</label><input id="c-name" className="field" required minLength={2} maxLength={80} autoComplete="name" value={f.name} onChange={set("name")} /></div>
        <div><label className="field-label" htmlFor="c-contact">Téléphone ou e-mail</label><input id="c-contact" className="field" required maxLength={254} autoComplete="tel" value={f.contact} onChange={set("contact")} placeholder="20 123 456" /></div>
        <div><label className="field-label" htmlFor="c-topic">Votre message concerne</label>
          <select id="c-topic" className="field" value={f.topic} onChange={set("topic")}>{TOPICS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        </div>
        {f.topic === "commande" && <div><label className="field-label" htmlFor="c-order">Numéro de commande <span className="font-normal text-navy-500">(si vous l'avez)</span></label><input id="c-order" className="field" maxLength={24} autoCapitalize="characters" value={f.orderNumber} onChange={set("orderNumber")} placeholder="AP-261129-7KQ4MX" /></div>}
        <div className="sm:col-span-2"><label className="field-label" htmlFor="c-message">Votre message</label><textarea id="c-message" className="field min-h-36 resize-y py-3" required minLength={10} maxLength={2000} value={f.message} onChange={set("message")} /></div>
        {/* Champ piège : invisible pour un visiteur, souvent rempli par les robots. */}
        <div className="hidden" aria-hidden><label htmlFor="c-site">Site web</label><input id="c-site" tabIndex={-1} autoComplete="off" value={f.site} onChange={set("site")} /></div>
      </div>
      {error && <p className="field-error mt-4" role="alert">{error}</p>}
      <button type="submit" className="btn btn-primary mt-5" disabled={state === "busy"}><Send size={17} aria-hidden /> {state === "busy" ? "Envoi…" : "Envoyer le message"}</button>
    </form>
  );
}
