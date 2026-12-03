"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BadgePercent, ClipboardList, ExternalLink, History, Inbox, LayoutDashboard, LogOut, MessageSquareText, Package, PackageCheck, Search, Settings, ShieldCheck, Users, Mail, Megaphone } from "lucide-react";
import { backend, useAccount } from "@/lib/backend";
import { isDemo, asset } from "@/lib/config";
import { admin } from "@/lib/admin";
import { Logo } from "@/components/ui/Mascot";

const NAV = [
  { href: "/admin/", label: "Tableau de bord", icon: LayoutDashboard },
  { href: "/admin/commandes/", label: "Commandes", icon: ClipboardList },
  { href: "/admin/preparation/", label: "À préparer", icon: PackageCheck },
  { href: "/admin/messages/", label: "Messages", icon: Inbox },
  { href: "/admin/produits/", label: "Produits et prix", icon: Package },
  { href: "/admin/codes-promo/", label: "Codes promo", icon: BadgePercent },
  { href: "/admin/clients/", label: "Clients", icon: Users },
  { href: "/admin/avis/", label: "Avis", icon: MessageSquareText },
  { href: "/admin/recherches/", label: "Recherches", icon: Search },
  { href: "/admin/emails/", label: "E-mails", icon: Mail },
  { href: "/admin/campagnes/", label: "Campagnes", icon: Megaphone },
  { href: "/admin/equipe/", label: "Équipe", icon: ShieldCheck },
  { href: "/admin/journal/", label: "Journal", icon: History },
  { href: "/admin/reglages/", label: "Réglages", icon: Settings },
];

export function AdminShell({ children }: { children: React.ReactNode }) {
  const { account, loading } = useAccount();
  const pathname = usePathname();
  const [staff, setStaff] = useState<boolean | null>(null);
  useEffect(() => {
    if (isDemo || loading) return;
    if (!account) { setStaff(false); return; }
    admin.isStaff().then(setStaff).catch(() => setStaff(false));
  }, [account, loading]);
  // Messages de contact en attente : pastille dans le menu, relue à chaque changement de page.
  const [unread, setUnread] = useState(0);
  useEffect(() => { if (staff) admin.newMessages().then(setUnread).catch(() => {}); }, [staff, pathname]);

  const center = (node: React.ReactNode) => <div className="grid min-h-dvh place-items-center bg-cream p-6"><div className="w-full max-w-md rounded-[var(--radius-tile)] bg-white p-8 text-center shadow-[var(--shadow-card)]"><Logo className="mx-auto mb-6 h-12 w-auto" />{node}</div></div>;
  if (isDemo) return center(<><h1 className="text-xl font-extrabold">Administration indisponible</h1><p className="mt-2 text-navy-600">Cette version du site n'est pas reliée à la base de données.</p></>);
  if (loading || staff === null) return center(<p className="text-navy-600" aria-busy="true">Vérification de vos droits…</p>);
  if (!account) return center(<><h1 className="text-xl font-extrabold">Espace réservé à l'équipe</h1><p className="mt-2 text-navy-600">Connectez-vous avec votre compte AURA PET SHOP.</p><Link href={`/connexion/?retour=${encodeURIComponent(pathname)}`} className="btn btn-primary mt-5">Me connecter</Link></>);
  if (!staff) return center(<><h1 className="text-xl font-extrabold">Accès refusé</h1><p className="mt-2 text-navy-600">Le compte {account.email} ne fait pas partie de l'équipe. Demandez à un administrateur de vous ajouter.</p><Link href="/" className="btn btn-outline mt-5">Retour à la boutique</Link></>);

  return (
    <div className="min-h-dvh bg-cream lg:grid lg:grid-cols-[15.5rem_1fr]">
      <aside className="bg-navy-900 text-white lg:sticky lg:top-0 lg:h-dvh lg:overflow-y-auto print:hidden">
        <div className="flex items-center justify-between px-5 py-4 lg:block">
          <p className="font-display text-lg font-extrabold tracking-tight"><span className="text-coral-400">AURA</span> PET SHOP</p>
          <p className="text-xs font-medium text-navy-200 lg:mt-0.5">Administration</p>
        </div>
        <nav aria-label="Administration" className="scroll-row !gap-1 px-3 pb-3 lg:flex-col lg:overflow-visible">
          {NAV.map((n) => {
            const on = n.href === "/admin/" ? pathname === "/admin/" || pathname === "/admin" : pathname.startsWith(n.href);
            return (
              <Link key={n.href} href={n.href} aria-current={on ? "page" : undefined} className={`flex items-center gap-2.5 whitespace-nowrap rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${on ? "bg-white text-navy-900" : "text-navy-100 hover:bg-white/10"}`}>
                <n.icon size={18} aria-hidden /> {n.label}
                {n.href === "/admin/messages/" && unread > 0 && <span className="ml-auto grid h-5 min-w-5 place-items-center rounded-full bg-coral-500 px-1.5 text-[0.6875rem] font-extrabold text-navy-950" aria-label={`${unread} message(s) à lire`}>{unread}</span>}
              </Link>
            );
          })}
        </nav>
        <div className="hidden border-t border-white/10 px-3 py-3 lg:block">
          <Link href="/" className="flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-navy-100 hover:bg-white/10"><ExternalLink size={18} aria-hidden /> Voir la boutique</Link>
          <button type="button" onClick={() => backend.signOut().finally(() => window.location.assign(asset("/")))} className="flex w-full items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-navy-100 hover:bg-white/10"><LogOut size={18} aria-hidden /> Me déconnecter</button>
          <p className="mt-2 truncate px-3.5 text-xs text-navy-300">{account.email}</p>
        </div>
      </aside>
      <div className="min-w-0 px-4 py-6 sm:px-8 sm:py-8">{children}</div>
    </div>
  );
}

/** En-tête de page d'administration. */
export function AdminTitle({ title, children }: { title: string; children?: React.ReactNode }) {
  return <div className="mb-6 flex flex-wrap items-center justify-between gap-3"><h1 className="text-2xl font-extrabold sm:text-3xl">{title}</h1>{children}</div>;
}
export function AdminError({ error }: { error: string | null }) {
  return error ? <p className="mb-4 rounded-xl bg-coral-50 p-3 text-sm font-medium text-coral-800" role="alert">{error}</p> : null;
}
