/* eslint-disable @next/next/no-img-element */
"use client";
import { useEffect, useState } from "react";
import Link from "@/components/ui/Link";
import { Star } from "lucide-react";
import { asset } from "@/lib/config";
import { backend, type MyReview, type Order } from "@/lib/backend";
import { ReviewPrompt } from "@/components/account/ReviewPrompt";
import { dateFr } from "@/components/account/OrderCard";
import { LoadError } from "@/components/account/LoadError";

const thumb = (file: string | null) => (file ? asset(`/media/p/s/${file.replace(/\.[^.]+$/, "")}.webp`) : asset("/brand/photo-a-venir.webp"));
const STATE: Record<MyReview["status"], { label: string; cls: string; help: string }> = {
  pending: { label: "En attente de validation", cls: "badge-wait", help: "Nous relisons chaque avis avant de le publier." },
  approved: { label: "Publié", cls: "badge-ok", help: "Visible sur la fiche du produit, avec votre prénom et l'initiale de votre nom." },
  rejected: { label: "Non publié", cls: "badge-mute", help: "Cet avis n'a pas été retenu. Écrivez-nous si vous souhaitez en parler." },
};

export default function MyReviewsPage() {
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [reviews, setReviews] = useState<MyReview[] | null>(null);
  const [failed, setFailed] = useState(false);
  const load = () => {
    setFailed(false);
    backend.myOrders().then(setOrders).catch(() => setFailed(true));
    backend.myReviews().then(setReviews).catch(() => setFailed(true));
  };
  useEffect(load, []);
  // À évaluer : les commandes livrées dont au moins un article n'a pas encore d'avis.
  const todo = (orders ?? []).filter((o) => o.status === "delivered" && o.lines.some((l) => l.itemId && !l.review));
  const ready = orders != null && reviews != null;

  return (
    <div>
      <h1 className="text-3xl font-extrabold">Mes avis</h1>
      <p className="mt-2 max-w-2xl text-sm text-navy-600">Seuls les articles d'une commande livrée peuvent être notés : chaque avis de la boutique vient d'un achat réel.</p>

      {failed ? <LoadError onRetry={load} /> : !ready ? <div className="mt-6 h-40 animate-pulse rounded-[var(--radius-card)] bg-white" aria-busy="true" /> : (
        <>
          {todo.length > 0 && (
            <section aria-labelledby="rv-todo" className="mt-8">
              <h2 id="rv-todo" className="font-display text-xl font-extrabold">À évaluer</h2>
              <ul className="mt-3 space-y-5">
                {todo.map((o) => (
                  <li key={o.number}>
                    <p className="text-sm text-navy-600">Commande <span className="whitespace-nowrap font-semibold text-navy-900">{o.number}</span> du {dateFr(o.createdAt)}</p>
                    <ReviewPrompt order={o} onDone={load} />
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section aria-labelledby="rv-mine" className="mt-8">
            <h2 id="rv-mine" className="font-display text-xl font-extrabold">Avis déposés</h2>
            {reviews!.length === 0 ? (
              <div className="mt-3 flex max-w-2xl items-start gap-4 rounded-[var(--radius-card)] bg-white p-6 shadow-[var(--shadow-card)]">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-peach text-coral-700"><Star size={22} aria-hidden /></span>
                <div>
                  <p className="font-display font-bold">Aucun avis pour le moment</p>
                  <p className="mt-1 text-sm text-navy-600">{todo.length ? "Notez un article ci-dessus : votre avis aide les autres propriétaires à choisir." : "Après la livraison d'une commande, vous pourrez noter ici chaque article reçu."}</p>
                  {!todo.length && <Link href="/compte/commandes/" className="btn btn-outline btn-sm mt-4">Voir mes commandes</Link>}
                </div>
              </div>
            ) : (
              <ul className="mt-3 space-y-3">
                {reviews!.map((r) => (
                  <li key={r.id} className="flex gap-4 rounded-[var(--radius-card)] bg-white p-4 shadow-[var(--shadow-card)] sm:p-5">
                    <img src={thumb(r.image)} alt="" width={72} height={72} loading="lazy" className="h-[4.5rem] w-[4.5rem] shrink-0 rounded-xl bg-sand object-contain p-1" />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span className="flex" role="img" aria-label={`${r.rating} sur 5`}>{[1, 2, 3, 4, 5].map((n) => <Star key={n} size={16} aria-hidden className={n <= r.rating ? "fill-coral-500 text-coral-500" : "text-navy-200"} />)}</span>
                        <span className={`badge ${STATE[r.status].cls}`}>{STATE[r.status].label}</span>
                        <time className="text-xs text-navy-500" dateTime={r.createdAt}>{dateFr(r.createdAt)}</time>
                      </div>
                      <p className="mt-1.5 text-sm font-semibold">
                        {r.slug ? <Link href={`/p/${r.slug}/`} className="hover:text-coral-700 hover:underline">{r.productName}</Link> : r.productName}
                        {r.label !== "Format unique" && <span className="font-normal text-navy-600"> – {r.label}</span>}
                      </p>
                      {r.title && <p className="mt-2 font-display font-bold">{r.title}</p>}
                      {r.body && <p className="mt-1 whitespace-pre-line text-sm text-navy-800">{r.body}</p>}
                      <p className="mt-2 text-xs text-navy-500">{STATE[r.status].help}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}
