"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, PawPrint } from "lucide-react";
import { backend, type Notice, type Order, type Pet } from "@/lib/backend";
import { OrderCard, dateFr } from "@/components/account/OrderCard";
import { ForYourPet } from "@/components/product/ForYourPet";

export default function Dashboard() {
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [pets, setPets] = useState<Pet[]>([]);
  const [notices, setNotices] = useState<Notice[]>([]);
  useEffect(() => {
    backend.myOrders().then(setOrders).catch(() => setOrders([]));
    backend.pets().then(setPets).catch(() => {});
    backend.notices().then(setNotices).catch(() => {});
  }, []);
  const unread = notices.filter((n) => !n.readAt);

  return (
    <div className="space-y-8">
      <h1 className="text-3xl font-extrabold">Tableau de bord</h1>

      {unread.length > 0 && (
        <section aria-labelledby="d-notif" className="rounded-[var(--radius-card)] bg-peach p-5">
          <h2 id="d-notif" className="font-display text-base font-extrabold">À lire</h2>
          <ul className="mt-2 space-y-2">
            {unread.slice(0, 3).map((n) => (
              <li key={n.id} className="text-sm"><Link href={n.url ?? "/compte/notifications/"} className="font-semibold underline underline-offset-2">{n.title}</Link> <span className="text-navy-700">— {n.body}</span></li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="d-last">
        <div className="mb-3 flex items-center justify-between">
          <h2 id="d-last" className="font-display text-xl font-extrabold">Dernière commande</h2>
          {orders && orders.length > 1 && <Link href="/compte/commandes/" className="inline-flex min-h-11 items-center gap-1 text-sm font-bold hover:text-coral-700">Toutes mes commandes <ArrowRight size={15} aria-hidden /></Link>}
        </div>
        {orders == null ? <div className="h-40 animate-pulse rounded-[var(--radius-card)] bg-white" /> : orders.length ? <OrderCard order={orders[0]} expanded={false} /> : (
          <div className="rounded-[var(--radius-card)] bg-white p-6 shadow-[var(--shadow-card)]">
            <p className="font-display font-bold">Aucune commande pour le moment</p>
            <p className="mt-1 text-sm text-navy-600">Vos commandes apparaîtront ici, avec leur suivi étape par étape.</p>
            <div className="mt-4 flex flex-wrap gap-3"><Link href="/chat/" className="btn btn-primary btn-sm">Rayon chat</Link><Link href="/chien/" className="btn btn-outline btn-sm">Rayon chien</Link></div>
          </div>
        )}
      </section>

      <section aria-labelledby="d-pets">
        <div className="mb-3 flex items-center justify-between">
          <h2 id="d-pets" className="font-display text-xl font-extrabold">Mes animaux</h2>
          <Link href="/compte/animaux/" className="inline-flex min-h-11 items-center gap-1 text-sm font-bold hover:text-coral-700">Gérer <ArrowRight size={15} aria-hidden /></Link>
        </div>
        {pets.length ? (
          <ul className="grid gap-3 sm:grid-cols-2">
            {pets.map((p) => (
              <li key={p.id} className="flex items-center gap-4 rounded-[var(--radius-card)] bg-white p-4 shadow-[var(--shadow-card)]">
                <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-full ${p.species === "chat" ? "bg-peach" : "bg-mist"} text-navy-900`}><PawPrint size={22} aria-hidden /></span>
                <div className="min-w-0 flex-1">
                  <p className="font-display font-bold">{p.name}</p>
                  <p className="truncate text-sm text-navy-600">{p.species === "chat" ? "Chat" : "Chien"}{p.breed ? ` · ${p.breed}` : ""}{p.birthDate ? ` · né le ${dateFr(p.birthDate)}` : ""}</p>
                </div>
                <Link href={`/${p.species}/`} className="btn btn-outline btn-sm">Son rayon</Link>
              </li>
            ))}
          </ul>
        ) : (
          <div className="rounded-[var(--radius-card)] bg-white p-6 shadow-[var(--shadow-card)]">
            <p className="font-display font-bold">Présentez-nous votre compagnon</p>
            <p className="mt-1 text-sm text-navy-600">Son espèce, son âge et son poids vous aident à retrouver plus vite les produits adaptés.</p>
            <Link href="/compte/animaux/" className="btn btn-navy btn-sm mt-4">Ajouter mon animal</Link>
          </div>
        )}
      </section>
      <ForYourPet />
    </div>
  );
}
