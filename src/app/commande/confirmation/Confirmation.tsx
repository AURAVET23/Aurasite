"use client";
import { useEffect, useState } from "react";
import Link from "@/components/ui/Link";
import { CheckCircle2, MessageCircle, PhoneCall } from "lucide-react";
import { backend, canCancel, type Order } from "@/lib/backend";
import { site, telHref, whatsappLink } from "@/lib/config";
import { formatTnPhone } from "@/lib/format";
import { track } from "@/lib/analytics";
import { useHydrated } from "@/lib/hooks";
import { useCheckout } from "@/store/checkout";
import { CancelOrder } from "@/components/account/CancelOrder";
import { OrderCard } from "@/components/account/OrderCard";

/** S'ouvre dès que la commande est enregistrée, avec son numéro ; le détail est relu ensuite, tel qu'il est enregistré. */
export function Confirmation() {
  const hydrated = useHydrated();
  const last = useCheckout((s) => s.last);
  const [order, setOrder] = useState<Order | null>(null);
  const [failed, setFailed] = useState(false);
  const [turn, setTurn] = useState(0);
  const number = last?.number, token = last?.token;
  useEffect(() => {
    if (!number || !token) return;
    let alive = true;
    setFailed(false);
    backend.trackOrder(number, token).then((o) => {
      if (!alive) return;
      setOrder(o);
      setFailed(!o);
      const { last } = useCheckout.getState();
      if (!o || !last || last.counted) return;
      useCheckout.setState({ last: { ...last, counted: true } });
      track("purchase", { transaction_id: o.number, value: o.total / 1000, currency: "TND", shipping: (o.shipping ?? 0) / 1000, payment_type: "cod", items: o.lines.map((l) => ({ item_id: l.sku, item_name: l.name, quantity: l.qty, price: l.unitPrice / 1000 })) });
    }).catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [number, token, turn]);

  if (!hydrated) return <div className="container-page py-10"><div className="h-80 animate-pulse rounded-[var(--radius-tile)] bg-white" /></div>;
  if (!last)
    return (
      <div className="container-page py-14 text-center">
        <h1 className="text-2xl font-extrabold">Aucune commande récente sur cet appareil</h1>
        <p className="mt-2 text-navy-600">Pour retrouver une commande, utilisez son numéro.</p>
        <Link href="/suivi-commande/" className="btn btn-primary mt-6">Suivre une commande</Link>
      </div>
    );
  const who = last.customer;   // null : commande d'un envoi précédent, sans les derniers changements
  const pickup = order ? order.deliveryMethod === "pickup" : who?.pickup;
  const wa = whatsappLink(`Bonjour, je confirme ma commande ${last.number}${who ? ` au nom de ${who.firstName} ${who.lastName}` : ""}.`);
  const follow = `/suivi-commande/?n=${encodeURIComponent(last.number)}&t=${last.token}`;
  const cancelled = order?.status === "cancelled";
  const phone = site.phone && <> au <a href={telHref(site.phone)} className="whitespace-nowrap font-semibold underline underline-offset-2">{site.phone}</a></>;
  return (
    <div className="container-page max-w-3xl pb-10 pt-10">
      <div className="text-center">
        <span className="check-drawn mx-auto grid h-16 w-16 place-items-center rounded-full bg-leaf-50 text-leaf-600"><svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><circle cx="12" cy="12" r="10" pathLength={1} /><path d="m8 12.4 2.8 2.8L16.2 9.6" pathLength={1} /></svg></span>
        <h1 className="mt-4 text-3xl font-extrabold">{who ? `Merci ${who.firstName}, votre commande est enregistrée` : "Votre commande était déjà enregistrée"}</h1>
        <p className="mt-2 text-lg text-navy-700">Numéro de commande : <strong className="whitespace-nowrap font-display font-extrabold text-navy-900">{last.number}</strong></p>
        {backend.demo && <p className="mt-2 text-sm font-semibold text-amber-600">Commande de test : elle n'a été envoyée à personne.</p>}
      </div>

      {!who && (
        <section className="mt-8 rounded-[var(--radius-card)] bg-amber-50 p-6 text-[0.9375rem] leading-relaxed text-navy-800" aria-labelledby="t-already">
          <h2 id="t-already" className="font-display text-lg font-extrabold">Vos derniers changements n'y sont pas</h2>
          <p className="mt-2" role="status">
            {cancelled ? "Cette commande est maintenant annulée." : <>Votre premier envoi nous était bien parvenu : c'est cette commande que nous préparons. {order && !canCancel(order) ? <>Pour la modifier, appelez-nous{phone}.</> : <>Pour la remplacer, annulez-la, puis confirmez de nouveau votre panier. Vous pouvez aussi nous appeler{phone}.</>}</>}{" "}
            Votre panier et vos coordonnées sont conservés.
          </p>
          <div className="mt-4">
            {cancelled ? <Link href="/commande/" className="btn btn-primary btn-sm">Confirmer de nouveau mon panier</Link> : order && <CancelOrder order={order} accessKey={last.token} onDone={setOrder} />}
          </div>
        </section>
      )}

      {!cancelled && <section className="mt-8 rounded-[var(--radius-card)] bg-sand p-6" aria-labelledby="t-next">
        <h2 id="t-next" className="font-display text-lg font-extrabold">La suite</h2>
        <ol className="mt-3 space-y-3 text-[0.9375rem] text-navy-800">
          <li className="flex gap-3"><PhoneCall size={19} aria-hidden className="mt-0.5 shrink-0 text-coral-600" /> <span>Nous vous appelons{who && <> au <span className="whitespace-nowrap">{formatTnPhone(who.phone)}</span></>} pour confirmer la commande{last.shippingToConfirm ? " et les frais de livraison" : ""}.</span></li>
          {pickup != null && <li className="flex gap-3"><CheckCircle2 size={19} aria-hidden className="mt-0.5 shrink-0 text-coral-600" /> {pickup ? "Nous vous prévenons dès qu'elle est prête à être retirée à la clinique vétérinaire AURA. Vous réglez sur place." : "Nous préparons votre colis et vous réglez en espèces au livreur."}</li>}
        </ol>
        <div className="mt-5 flex flex-wrap gap-3">
          {wa && <a href={wa} target="_blank" rel="noopener" className="btn btn-navy"><MessageCircle size={18} aria-hidden /> Confirmer par WhatsApp</a>}
          <Link href={follow} className="btn btn-outline">Suivre ma commande</Link>
        </div>
      </section>}

      {order ? <div className="mt-6"><OrderCard order={order} /></div>
        : !failed ? <div className="mt-6 h-72 animate-pulse rounded-[var(--radius-card)] bg-white" aria-busy="true" />
        : (
          <div className="mt-6 rounded-[var(--radius-card)] bg-white p-5 text-[0.9375rem] text-navy-700 shadow-[var(--shadow-card)]" role="status">
            <p>Votre commande est bien enregistrée. Son détail n'a pas pu s'afficher ici (connexion interrompue) : vous le retrouverez aussi avec « Suivre ma commande ».</p>
            <button type="button" className="btn btn-navy btn-sm mt-4" onClick={() => setTurn((n) => n + 1)}>Afficher le détail</button>
          </div>
        )}
      <p className="mt-8 text-center"><Link href="/" className="font-semibold text-coral-700 underline underline-offset-2">Continuer mes achats</Link></p>
    </div>
  );
}
