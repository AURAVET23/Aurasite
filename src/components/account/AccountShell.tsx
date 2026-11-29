"use client";
import { asset } from "@/lib/config";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Bell, LayoutDashboard, LogOut, MapPin, Package, PawPrint, UserRound } from "lucide-react";
import { backend, useAccount, type Account } from "@/lib/backend";

const Ctx = createContext<{ account: Account; refresh: () => void } | null>(null);
export const useMe = () => useContext(Ctx)!;

const NAV = [
  { href: "/compte/", label: "Tableau de bord", icon: LayoutDashboard },
  { href: "/compte/commandes/", label: "Mes commandes", icon: Package },
  { href: "/compte/animaux/", label: "Mes animaux", icon: PawPrint },
  { href: "/compte/adresses/", label: "Mes adresses", icon: MapPin },
  { href: "/compte/notifications/", label: "Notifications", icon: Bell },
  { href: "/compte/profil/", label: "Mon profil", icon: UserRound },
];

export function AccountShell({ children }: { children: React.ReactNode }) {
  const { account, loading, refresh } = useAccount();
  const pathname = usePathname();
  const router = useRouter();
  const [unread, setUnread] = useState(0);
  const leaving = useRef(false);

  useEffect(() => {
    if (loading || account || leaving.current) return;
    // Retour d'un lien de confirmation refusé par le service (expiré, déjà utilisé) : on l'explique au lieu d'un simple renvoi.
    const expired = /error_code=|error=access_denied/.test(window.location.hash);
    router.replace(expired ? "/connexion/?mode=lien-expire" : `/connexion/?retour=${encodeURIComponent(pathname)}`);
  }, [loading, account, pathname, router]);
  useEffect(() => { if (account) backend.notices().then((n) => setUnread(n.filter((x) => !x.readAt).length)).catch(() => {}); }, [account, pathname]);

  if (loading || !account) return <div className="container-page py-10"><div className="h-96 animate-pulse rounded-[var(--radius-tile)] bg-white" aria-busy="true" aria-label="Chargement du compte" /></div>;

  return (
    <div className="container-page grid gap-8 pb-10 pt-8 lg:grid-cols-[15rem_1fr]">
      <aside>
        <p className="font-display text-xl font-extrabold">Bonjour {account.firstName || "à vous"}</p>
        <p className="truncate text-sm text-navy-600">{account.email}</p>
        <nav aria-label="Mon compte" className="scroll-row mt-5 !gap-2 lg:flex-col lg:overflow-visible">
          {NAV.map((n) => {
            const on = n.href === "/compte/" ? pathname === "/compte/" || pathname === "/compte" : pathname.startsWith(n.href);
            return (
              <Link key={n.href} href={n.href} aria-current={on ? "page" : undefined} className={`flex items-center gap-2.5 whitespace-nowrap rounded-full px-4 py-2.5 text-sm font-semibold transition lg:rounded-xl ${on ? "bg-navy-900 text-white" : "bg-white text-navy-800 shadow-[inset_0_0_0_1.5px_var(--color-navy-100)] hover:bg-navy-50"}`}>
                <n.icon size={18} aria-hidden /> {n.label}
                {n.href === "/compte/notifications/" && unread > 0 && <span className="ml-auto grid h-5 min-w-5 place-items-center rounded-full bg-coral-500 px-1 text-xs font-extrabold text-navy-950">{unread}</span>}
              </Link>
            );
          })}
          <button type="button" onClick={() => { leaving.current = true; backend.signOut().finally(() => window.location.assign(asset("/"))); }} className="flex items-center gap-2.5 whitespace-nowrap rounded-full px-4 py-2.5 text-sm font-semibold text-navy-600 hover:bg-navy-50 lg:rounded-xl">
            <LogOut size={18} aria-hidden /> Me déconnecter
          </button>
        </nav>
      </aside>
      <div className="min-w-0"><Ctx.Provider value={{ account, refresh }}>{children}</Ctx.Provider></div>
    </div>
  );
}
