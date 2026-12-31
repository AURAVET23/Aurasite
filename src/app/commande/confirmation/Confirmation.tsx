"use client";
import { useEffect, useState } from "react";
import Link from "@/components/ui/Link";
import { CheckCircle2, MessageCircle, PhoneCall } from "lucide-react";
import type { Order } from "@/lib/backend";
import { whatsappLink } from "@/lib/config";
import { OrderCard } from "@/components/account/OrderCard";

export function Confirmation() {
  const [order, setOrder] = useState<Order | null | undefined>(undefined);
  useEffect(() => {
    try { setOrder(JSON.parse(sessionStorage.getItem("aura-last-order") || "null")); } catch { setOrder(null); }
  }, []);
  if (order === undefined) return <div className="container-page py-10"><div className="h-80 animate-pulse rounded-[var(--radius-tile)] bg-white" /></div>;
  if (!order)
    return (
      <div className="container-page py-14 text-center">
        <h1 className="text-2xl font-extrabold">Aucune commande récente sur cet appareil</h1>
        <p className="mt-2 text-navy-600">Pour retrouver une commande, utilisez son numéro.</p>
        <Link href="/suivi-commande/" className="btn btn-primary mt-6">Suivre une commande</Link>
      </div>
    );
  const wa = whatsappLink(`Bonjour, je confirme ma commande ${order.number} au nom de ${order.customer.firstName} ${order.customer.lastName}.`);
  const track = `/suivi-commande/?n=${encodeURIComponent(order.number)}${order.token ? `&t=${order.token}` : ""}`;
  return (
    <div className="container-page max-w-3xl pb-10 pt-10">
      <div className="text-center">
        <span className="check-drawn mx-auto grid h-16 w-16 place-items-center rounded-full bg-leaf-50 text-leaf-600"><svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><circle cx="12" cy="12" r="10" pathLength={1} /><path d="m8 12.4 2.8 2.8L16.2 9.6" pathLength={1} /></svg></span>
        <h1 className="mt-4 text-3xl font-extrabold">Merci {order.customer.firstName}, votre commande est enregistrée</h1>
        <p className="mt-2 text-lg text-navy-700">Numéro de commande : <strong className="font-display font-extrabold text-navy-900">{order.number}</strong></p>
        {order.isDemo && <p className="mt-2 text-sm font-semibold text-amber-600">Commande de test : elle n'a été envoyée à personne.</p>}
      </div>

      <section className="mt-8 rounded-[var(--radius-card)] bg-sand p-6" aria-labelledby="t-next">
        <h2 id="t-next" className="font-display text-lg font-extrabold">La suite</h2>
        <ol className="mt-3 space-y-3 text-[0.9375rem] text-navy-800">
          <li className="flex gap-3"><PhoneCall size={19} aria-hidden className="mt-0.5 shrink-0 text-coral-600" /> Nous vous appelons au {order.customer.phone.replace(/(\d{2})(\d{3})(\d{3})/, "$1 $2 $3")} pour confirmer la commande{order.shipping == null ? " et les frais de livraison" : ""}.</li>
          <li className="flex gap-3"><CheckCircle2 size={19} aria-hidden className="mt-0.5 shrink-0 text-coral-600" /> {order.deliveryMethod === "pickup" ? "Nous vous prévenons dès qu'elle est prête à être retirée à la clinique vétérinaire AURA. Vous réglez sur place." : "Nous préparons votre colis et vous réglez en espèces au livreur."}</li>
        </ol>
        <div className="mt-5 flex flex-wrap gap-3">
          {wa && <a href={wa} target="_blank" rel="noopener" className="btn btn-navy"><MessageCircle size={18} aria-hidden /> Confirmer par WhatsApp</a>}
          <Link href={track} className="btn btn-outline">Suivre ma commande</Link>
        </div>
      </section>

      {order.partial
        ? <p className="mt-6 rounded-[var(--radius-card)] bg-white p-5 text-[0.9375rem] text-navy-700 shadow-[var(--shadow-card)]" role="status">Votre commande est bien enregistrée. Son détail n'a pas pu s'afficher ici (connexion interrompue) : vous le retrouverez avec « Suivre ma commande ».</p>
        : <div className="mt-6"><OrderCard order={order} /></div>}
      <p className="mt-8 text-center"><Link href="/" className="font-semibold text-coral-700 underline underline-offset-2">Continuer mes achats</Link></p>
    </div>
  );
}
