"use client";
import { useEffect, useState } from "react";
import Link from "@/components/ui/Link";
import { ArrowRight, ChevronRight, PawPrint, Star } from "lucide-react";
import { ACCOUNT_NAV } from "@/components/account/AccountShell";
import { backend, type Notice, type Order, type Pet } from "@/lib/backend";
import { OrderCard, dateFr } from "@/components/account/OrderCard";
import { ForYourPet } from "@/components/product/ForYourPet";
import { LoadError } from "@/components/account/LoadError";
import { fr } from "@/lib/format";

export default function Dashboard() {
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [pets, setPets] = useState<Pet[]>([]);
  const [notices, setNotices] = useState<Notice[]>([]);
  const [failed, setFailed] = useState(false);
  const load = () => {
    setFailed(false);
    backend.myOrders().then(setOrders).catch(() => setFailed(true));
    backend.pets().then(setPets).catch(() => {});
    backend.notices().then(setNotices).catch(() => {});
  };
  useEffect(load, []);
  const unread = notices.filter((n) => !n.readAt);
  const toReview = (orders ?? []).filter((o) => o.status === "delivered").reduce((n, o) => n + o.lines.filter((l) => l.itemId && !l.review).length, 0);

  return (
    <div className="space-y-8">
      <h1 className="text-3xl font-extrabold">Tableau de bord</h1>

      {unread.length > 0 && (
        <section aria-labelledby="d-notif" className="rounded-[var(--radius-card)] bg-peach p-5">
          <h2 id="d-notif" className="font-display text-base font-extrabold">À lire</h2>
          <ul className="mt-2 space-y-2">
            {unread.slice(0, 3).map((n) => (
              <li key={n.id} className="text-sm"><Link href={n.url ?? "/compte/notifications/"} className="font-semibold underline underline-offset-2">{fr(n.title)}</Link> <span className="text-navy-700">— {fr(n.body)}</span></li>
            ))}
          </ul>
        </section>
      )}

      {toReview > 0 && (
        <Link href="/compte/avis/" className="flex items-center gap-4 rounded-[var(--radius-card)] bg-white p-4 shadow-[var(--shadow-card)] transition hover:shadow-[var(--shadow-pop)]">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-peach text-coral-700"><Star size={20} aria-hidden /></span>
          <span className="min-w-0 flex-1"><span className="block font-display font-bold">{toReview} article{toReview > 1 ? "s" : ""} à évaluer</span><span className="block text-sm text-navy-600">Votre avis aide les autres propriétaires à choisir.</span></span>
          <ChevronRight size={18} aria-hidden className="shrink-0 text-navy-500" />
        </Link>
      )}

      <section aria-labelledby="d-last">
        <div className="mb-3 flex items-center justify-between">
          <h2 id="d-last" className="font-display text-xl font-extrabold">Dernière commande</h2>
          {orders && orders.length > 1 && <Link href="/compte/commandes/" className="inline-flex min-h-11 items-center gap-1 text-sm font-bold hover:text-coral-700">Toutes mes commandes <ArrowRight size={15} aria-hidden /></Link>}
        </div>
        {failed ? <LoadError onRetry={load} className="" /> : orders == null ? <div className="h-40 animate-pulse rounded-[var(--radius-card)] bg-white" /> : orders.length ? <OrderCard order={orders[0]} expanded={false} /> : (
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

      {/* Téléphone : le menu défile ; cette liste montre d'un coup tout ce que contient le compte. */}
      <nav aria-labelledby="d-all" className="lg:hidden">
        <h2 id="d-all" className="mb-3 font-display text-xl font-extrabold">Tout mon compte</h2>
        <ul className="overflow-hidden rounded-[var(--radius-card)] bg-white shadow-[var(--shadow-card)]">
          {ACCOUNT_NAV.slice(1).map((n) => (
            <li key={n.href} className="border-b border-line last:border-0">
              <Link href={n.href} className="flex min-h-14 items-center gap-3.5 px-4 py-3 hover:bg-navy-50">
                <n.icon size={20} aria-hidden className="shrink-0 text-navy-700" />
                <span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{n.label}</span><span className="block truncate text-xs text-navy-500">{n.hint}</span></span>
                <ChevronRight size={18} aria-hidden className="shrink-0 text-navy-400" />
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
