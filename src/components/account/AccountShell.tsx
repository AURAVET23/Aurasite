"use client";
import { asset } from "@/lib/config";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import Link from "@/components/ui/Link";
import { usePathname, useRouter } from "next/navigation";
import { Bell, BellRing, Heart, LayoutDashboard, LifeBuoy, LogOut, MapPin, Package, PawPrint, ShieldCheck, Star, Store, UserRound } from "lucide-react";
import { backend, useAccount, type Account } from "@/lib/backend";
import { useIsStaff } from "@/lib/staff";

/** `leave` annonce un départ voulu (déconnexion) : la page demandée ensuite n'est pas remplacée par le renvoi vers la connexion. */
const Ctx = createContext<{ account: Account; refresh: () => void; leave: (on?: boolean) => void } | null>(null);
export const useMe = () => useContext(Ctx)!;

/** Les rubriques du compte, dans l'ordre du menu. `hint` décrit la rubrique sur le tableau de bord. */
export const ACCOUNT_NAV = [
  { href: "/compte/", label: "Tableau de bord", icon: LayoutDashboard, hint: "" },
  { href: "/compte/commandes/", label: "Mes commandes", icon: Package, hint: "Suivi, annulation, recommander" },
  { href: "/compte/favoris/", label: "Mes favoris", icon: Heart, hint: "Les produits mis de côté" },
  { href: "/compte/animaux/", label: "Mes animaux", icon: PawPrint, hint: "Leur profil, pour mieux choisir" },
  { href: "/compte/adresses/", label: "Mes adresses", icon: MapPin, hint: "Pour commander plus vite" },
  { href: "/compte/avis/", label: "Mes avis", icon: Star, hint: "Noter les articles reçus" },
  { href: "/compte/alertes/", label: "Mes alertes", icon: BellRing, hint: "Retours en stock demandés" },
  { href: "/compte/notifications/", label: "Notifications", icon: Bell, hint: "Les nouvelles de vos commandes" },
  { href: "/compte/profil/", label: "Mon profil", icon: UserRound, hint: "Nom, téléphone, préférences" },
  { href: "/compte/securite/", label: "Sécurité", icon: ShieldCheck, hint: "Mot de passe, appareils, compte" },
];
const NAV = ACCOUNT_NAV;

export function AccountShell({ children }: { children: React.ReactNode }) {
  const { account, loading, refresh } = useAccount();
  const pathname = usePathname();
  const router = useRouter();
  const [unread, setUnread] = useState(0);
  const staff = useIsStaff(account?.id, loading);
  // Un membre de l'équipe n'a pas d'espace client : son compte ouvre l'administration. Seule la page Sécurité
  // (mot de passe, appareils) lui reste, l'administration y renvoie.
  const security = pathname.startsWith("/compte/securite");
  const toAdmin = staff === true && !security;
  useEffect(() => { if (toAdmin) router.replace("/admin/"); }, [toAdmin, router]);
  const leaving = useRef(false);
  const leave = useCallback((on = true) => { leaving.current = on; }, []);
  const navRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (loading || account || leaving.current) return;
    // Retour d'un lien de confirmation refusé par le service (expiré, déjà utilisé) : on l'explique au lieu d'un simple renvoi.
    const expired = /error_code=|error=access_denied/.test(window.location.hash);
    router.replace(expired ? "/connexion/?mode=lien-expire" : `/connexion/?retour=${encodeURIComponent(pathname)}`);
  }, [loading, account, pathname, router]);
  useEffect(() => { if (account) backend.notices().then((n) => setUnread(n.filter((x) => !x.readAt).length)).catch(() => {}); }, [account, pathname]);

  // Téléphone : le menu défile à l'horizontale, la rubrique ouverte est amenée à l'écran.
  useEffect(() => {
    const nav = navRef.current; const on = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (nav && on && nav.scrollWidth > nav.clientWidth) nav.scrollLeft = on.offsetLeft - nav.offsetLeft - (nav.clientWidth - on.offsetWidth) / 2;
  }, [pathname, account]);

  if (loading || !account || staff === null || toAdmin) return <div className="container-page py-10"><div className="h-96 animate-pulse rounded-[var(--radius-tile)] bg-white" aria-busy="true" aria-label="Chargement du compte" /></div>;

  return (
    <div className="container-page grid gap-8 pb-10 pt-8 lg:grid-cols-[15rem_1fr]">
      {/* min-w-0 : sans lui, la colonne prend la largeur du menu entier et toute la page déborde sur téléphone. */}
      <aside className="min-w-0">
        <p className="font-display text-xl font-extrabold">Bonjour {account.firstName || "à vous"}</p>
        <p className="truncate text-sm text-navy-600">{account.email}</p>
        {staff && <Link href="/admin/" className="btn btn-primary mt-4 w-full"><Store size={18} aria-hidden /> Retour à l'administration</Link>}
        <nav ref={navRef} aria-label="Mon compte" className="scroll-row mt-5 !gap-2 lg:flex-col lg:overflow-visible">
          {(staff ? NAV.filter((n) => n.href === "/compte/securite/") : NAV).map((n) => {
            const on = n.href === "/compte/" ? pathname === "/compte/" || pathname === "/compte" : pathname.startsWith(n.href);
            return (
              <Link key={n.href} href={n.href} aria-current={on ? "page" : undefined} className={`flex items-center gap-2.5 whitespace-nowrap rounded-full px-4 py-2.5 text-sm font-semibold transition lg:rounded-xl ${on ? "bg-navy-900 text-white" : "bg-white text-navy-800 shadow-[inset_0_0_0_1.5px_var(--color-navy-100)] hover:bg-navy-50"}`}>
                <n.icon size={18} aria-hidden /> {n.label}
                {n.href === "/compte/notifications/" && unread > 0 && <span className="ml-auto grid h-5 min-w-5 place-items-center rounded-full bg-coral-500 px-1 text-xs font-extrabold text-navy-950">{unread}</span>}
              </Link>
            );
          })}
          <button type="button" onClick={() => { leave(); backend.signOut().finally(() => window.location.assign(asset("/"))); }} className="flex items-center gap-2.5 whitespace-nowrap rounded-full px-4 py-2.5 text-sm font-semibold text-navy-600 hover:bg-navy-50 lg:rounded-xl">
            <LogOut size={18} aria-hidden /> Me déconnecter
          </button>
        </nav>
        {!staff && <p className="mt-6 hidden items-start gap-2.5 rounded-xl bg-white p-4 text-sm text-navy-700 shadow-[inset_0_0_0_1.5px_var(--color-navy-100)] lg:flex">
          <LifeBuoy size={18} aria-hidden className="mt-0.5 shrink-0 text-coral-700" />
          <span>Une question sur une commande ? <Link href="/contact/" className="font-semibold text-navy-950 underline underline-offset-2 hover:text-coral-700">Écrivez-nous</Link>, nous répondons par téléphone ou par e-mail.</span>
        </p>}
      </aside>
      <div className="min-w-0"><Ctx.Provider value={{ account, refresh, leave }}>{children}</Ctx.Provider></div>
    </div>
  );
}
