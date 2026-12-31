"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import Link from "@/components/ui/Link";
import { usePathname, useRouter } from "next/navigation";
import { BadgePercent, Bell, BellRing, KeyRound, Menu, X, BellOff, ClipboardList, ExternalLink, History, Inbox, LayoutDashboard, LogOut, MessageSquareText, Package, PackageCheck, PackagePlus, Search, Settings, ShieldCheck, Users, Mail, Megaphone } from "lucide-react";
import { backend, useAccount } from "@/lib/backend";
import { isDemo, asset } from "@/lib/config";
import { admin, MAX_ROWS, type StaffRole } from "@/lib/admin";
import { Logo } from "@/components/ui/Logo";
import { useAnswer, useRefresh } from "./useAnswer";

/** `from` : premier niveau qui a accès à la page. La base applique les mêmes droits (migration « roles_equipe »). */
/** Les rubriques du menu, dans l'ordre du travail : ce qui se traite chaque jour d'abord, les réglages à la fin. */
const GROUPS = ["Au quotidien", "Catalogue", "Clients", "Communication", "Gestion"];
const NAV: { href: string; group: number; from: StaffRole; label: string; icon: typeof Package }[] = [
  { href: "/admin/", group: 0, from: "manager", label: "Tableau de bord", icon: LayoutDashboard },
  { href: "/admin/commandes/", group: 0, from: "support", label: "Commandes", icon: ClipboardList },
  { href: "/admin/preparation/", group: 0, from: "support", label: "À préparer", icon: PackageCheck },
  { href: "/admin/messages/", group: 0, from: "support", label: "Messages", icon: Inbox },
  { href: "/admin/produits/", group: 1, from: "manager", label: "Produits et prix", icon: Package },
  { href: "/admin/nouveautes/", group: 1, from: "admin", label: "Nouveautés fournisseur", icon: PackagePlus },
  { href: "/admin/codes-promo/", group: 1, from: "manager", label: "Codes promo", icon: BadgePercent },
  { href: "/admin/clients/", group: 2, from: "manager", label: "Clients", icon: Users },
  { href: "/admin/alertes/", group: 2, from: "manager", label: "Prévenez-moi", icon: BellRing },
  { href: "/admin/avis/", group: 2, from: "manager", label: "Avis", icon: MessageSquareText },
  { href: "/admin/recherches/", group: 2, from: "manager", label: "Recherches", icon: Search },
  { href: "/admin/emails/", group: 3, from: "admin", label: "E-mails", icon: Mail },
  { href: "/admin/campagnes/", group: 3, from: "admin", label: "Campagnes", icon: Megaphone },
  { href: "/admin/equipe/", group: 4, from: "admin", label: "Équipe", icon: ShieldCheck },
  { href: "/admin/journal/", group: 4, from: "admin", label: "Journal", icon: History },
  { href: "/admin/reglages/", group: 4, from: "admin", label: "Réglages", icon: Settings },
];
const LEVEL: Record<StaffRole, number> = { support: 1, manager: 2, admin: 3 };
const isOn = (href: string, pathname: string) => (href === "/admin/" ? pathname === "/admin/" || pathname === "/admin" : pathname.startsWith(href));

/** Rôle du compte connecté, et relecture des pastilles du menu après une action. */
const AdminContext = createContext<{ role: StaffRole | null; recount: () => void }>({ role: null, recount: () => {} });
export const useAdmin = () => useContext(AdminContext);

/** Deux notes brèves, produites par le navigateur (aucun fichier son). Sans effet si le son est bloqué. */
function chime() {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    [[880, 0], [1175, 0.18]].forEach(([freq, at]) => {
      const osc = ctx.createOscillator(), gain = ctx.createGain();
      osc.type = "sine"; osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, ctx.currentTime + at);
      gain.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + at + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + at + 0.32);
      osc.connect(gain).connect(ctx.destination);
      osc.start(ctx.currentTime + at); osc.stop(ctx.currentTime + at + 0.34);
    });
    window.setTimeout(() => ctx.close().catch(() => {}), 900);
  } catch { /* son indisponible : le compteur reste affiché */ }
}

export function AdminShell({ children }: { children: React.ReactNode }) {
  const { account, loading } = useAccount();
  const pathname = usePathname();
  const router = useRouter();
  // Le rôle est relu à chaque retour sur l'onglet. Une coupure garde celui déjà connu : la page ouverte et la saisie en cours restent là.
  const [known, setKnown] = useState<{ user: string; role: StaffRole | null } | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (isDemo || !account) return;
    let alive = true;
    const ask = () => { setFailed(false); admin.myRole(account.id).then((r) => { if (alive) setKnown({ user: account.id, role: r }); }).catch(() => { if (alive) setFailed(true); }); };
    ask();
    window.addEventListener("online", ask);
    return () => { alive = false; window.removeEventListener("online", ask); };
  }, [account, attempt]);
  const role = account && known?.user === account.id ? known.role : undefined; // undefined : pas encore vérifié
  const nav = role ? NAV.filter((n) => LEVEL[role] >= LEVEL[n.from]) : [];
  const page = NAV.find((n) => isOn(n.href, pathname));
  const allowed = !role || !page || LEVEL[role] >= LEVEL[page.from];
  // Un employé n'a pas le tableau de bord (chiffre d'affaires) : il commence par les commandes.
  const toOrders = !allowed && page?.href === "/admin/";
  useEffect(() => { if (toOrders) router.replace("/admin/commandes/"); }, [toOrders, router]);
  const [menu, setMenu] = useState(false); // téléphone : menu déplié
  useEffect(() => setMenu(false), [pathname]);
  const [sound, setSound] = useState(true);
  useEffect(() => { try { setSound(localStorage.getItem("aura-admin-son") !== "non"); } catch { /* stockage indisponible */ } }, []);

  // Pastilles du menu et titre de l'onglet : commandes à prendre et messages à lire, relus à chaque page, après chaque action et
  // chaque minute. Onglet caché, seules les commandes le sont encore, et seulement si le son doit prévenir l'équipe.
  const orders = useAnswer(role ? "commandes" : null, admin.newOrders);
  const messages = useAnswer(role ? "messages" : null, admin.newMessages);
  const toHandle = orders.data?.count ?? 0, unread = messages.data ?? 0;
  useRefresh(orders.reload, 60_000, sound);
  useRefresh(messages.reload, 60_000);
  const recount = useCallback(() => { orders.reload(); messages.reload(); }, [orders.reload, messages.reload]);
  useEffect(recount, [recount, pathname]);
  // Le son annonce une commande plus récente que la dernière connue, pas un nombre en hausse : une commande prise pendant
  // qu'une autre arrive laisse le nombre inchangé.
  const last = orders.data?.last, heard = useRef<string | null>(null);
  useEffect(() => {
    if (last === undefined) return;
    if (heard.current !== null && last > heard.current && sound) chime();
    if (heard.current === null || last > heard.current) heard.current = last;
  }, [last, sound]);
  useEffect(() => {
    if (!role) return;
    const base = document.title.replace(/^\(\d+\) /, "");
    document.title = toHandle > 0 ? `(${toHandle}) ${base}` : base;
  }, [role, toHandle, pathname]);
  const shared = useMemo(() => ({ role: role ?? null, recount }), [role, recount]);
  const toggleSound = () => setSound((on) => { try { localStorage.setItem("aura-admin-son", on ? "non" : "oui"); } catch { /* idem */ } if (!on) chime(); return !on; });

  const center = (node: React.ReactNode) => <div className="grid min-h-dvh place-items-center bg-cream p-6"><div className="w-full max-w-md rounded-[var(--radius-tile)] bg-white p-8 text-center shadow-[var(--shadow-card)]"><Logo className="mx-auto mb-6 h-12 w-auto" />{node}</div></div>;
  if (isDemo) return center(<><h1 className="text-xl font-extrabold">Administration indisponible</h1><p className="mt-2 text-navy-600">Cette version du site n'est pas reliée à la base de données.</p></>);
  const checking = <p className="text-navy-600" aria-busy="true">Vérification de vos droits…</p>;
  if (loading) return center(checking);
  if (!account) return center(<><h1 className="text-xl font-extrabold">Espace réservé à l'équipe</h1><p className="mt-2 text-navy-600">Connectez-vous avec votre compte AURA PET SHOP.</p><Link href={`/connexion/?retour=${encodeURIComponent(pathname)}`} className="btn btn-primary mt-5">Me connecter</Link></>);
  if (role === undefined) return center(failed ? <><h1 className="text-xl font-extrabold">Connexion impossible</h1><p className="mt-2 text-navy-600">Vos droits n'ont pas pu être vérifiés. Contrôlez votre connexion internet, puis réessayez.</p><button type="button" className="btn btn-primary mt-5" onClick={() => setAttempt((n) => n + 1)}>Réessayer</button></> : checking);
  if (!role) return center(<><h1 className="text-xl font-extrabold">Accès refusé</h1><p className="mt-2 text-navy-600">Le compte {account.email} ne fait pas partie de l'équipe. Demandez à un administrateur de vous ajouter.</p><Link href="/" className="btn btn-outline mt-5">Retour à la boutique</Link></>);

  return (
    <div className="min-h-dvh bg-cream lg:grid lg:grid-cols-[15.5rem_1fr]">
      <aside className="bg-navy-900 text-white lg:sticky lg:top-0 lg:h-dvh lg:overflow-y-auto print:hidden">
        <div className="flex items-center justify-between px-5 py-4 lg:block">
          <p className="font-display text-lg font-extrabold tracking-tight"><span className="text-coral-400">AURA</span> PET SHOP</p>
          <p className="hidden text-xs font-medium text-navy-200 lg:mt-0.5 lg:block">Administration</p>
          <button type="button" onClick={() => setMenu((v) => !v)} aria-expanded={menu} aria-controls="menu-admin" className="flex h-11 items-center gap-2 rounded-full bg-white/10 px-4 text-sm font-semibold lg:hidden">
            {menu ? <X size={18} aria-hidden /> : <Menu size={18} aria-hidden />} Menu
            {!menu && toHandle + unread > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-coral-500 px-1.5 text-[0.6875rem] font-extrabold text-navy-950" aria-label={`${toHandle + unread} élément(s) à traiter`}>{toHandle + unread}</span>}
          </button>
        </div>
        <nav id="menu-admin" aria-label="Administration" className={`${menu ? "block" : "hidden"} px-3 pb-3 lg:block`}>
          {GROUPS.map((title, g) => {
            const items = nav.filter((n) => n.group === g);
            if (!items.length) return null;
            return (
              <div key={title} role="group" aria-labelledby={`menu-admin-${g}`} className="mt-4 first:mt-0">
                <p id={`menu-admin-${g}`} className="px-3.5 pb-1.5 text-xs font-semibold text-navy-300">{title}</p>
                <div className="grid grid-cols-1 gap-1 min-[420px]:grid-cols-2 lg:flex lg:flex-col">
                  {items.map((n) => {
                    const on = isOn(n.href, pathname);
                    return (
                    <Link key={n.href} href={n.href} aria-current={on ? "page" : undefined} className={`flex items-center gap-2.5 whitespace-nowrap rounded-xl px-3.5 py-2.5 text-sm lg:py-2 font-semibold transition ${on ? "bg-white text-navy-900" : "text-navy-100 hover:bg-white/10"}`}>
                      <n.icon size={18} aria-hidden /> {n.label}
                      {n.href === "/admin/commandes/" && toHandle > 0 && <span className="ml-auto grid h-5 min-w-5 place-items-center rounded-full bg-coral-500 px-1.5 text-[0.6875rem] font-extrabold text-navy-950" aria-label={`${toHandle} commande(s) à traiter`}>{toHandle}</span>}
                      {n.href === "/admin/messages/" && unread > 0 && <span className="ml-auto grid h-5 min-w-5 place-items-center rounded-full bg-coral-500 px-1.5 text-[0.6875rem] font-extrabold text-navy-950" aria-label={`${unread} message(s) à lire`}>{unread}</span>}
                    </Link>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </nav>
        <div className={`${menu ? "block" : "hidden"} border-t border-white/10 px-3 py-3 lg:block`}>
          <Link href="/" className="flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-navy-100 hover:bg-white/10"><ExternalLink size={18} aria-hidden /> Voir la boutique</Link>
          <Link href="/compte/securite/" className="flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-navy-100 hover:bg-white/10"><KeyRound size={18} aria-hidden /> Mot de passe et sécurité</Link>
          <button type="button" onClick={() => backend.signOut().finally(() => window.location.assign(asset("/")))} className="flex w-full items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-navy-100 hover:bg-white/10"><LogOut size={18} aria-hidden /> Me déconnecter</button>
          <button type="button" onClick={toggleSound} aria-pressed={sound} className="flex w-full items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-left text-sm font-semibold text-navy-100 hover:bg-white/10">{sound ? <Bell size={18} aria-hidden /> : <BellOff size={18} aria-hidden />} Son des commandes : {sound ? "activé" : "coupé"}</button>
          <p className="mt-2 truncate px-3.5 text-xs text-navy-300">{account.email}</p>
        </div>
      </aside>
      <div className="min-w-0 px-4 py-6 sm:px-8 sm:py-8">
        {allowed ? <AdminContext.Provider value={shared}>{children}</AdminContext.Provider> : toOrders ? null : (
          <div className="mx-auto max-w-lg rounded-[var(--radius-card)] bg-white p-8 text-center shadow-[var(--shadow-card)]">
            <h1 className="text-xl font-extrabold">Page réservée</h1>
            <p className="mt-2 text-navy-600">Votre rôle dans l'équipe ne donne pas accès à cette page. Un administrateur peut le changer dans « Équipe ».</p>
            <Link href="/admin/commandes/" className="btn btn-navy mt-5">Voir les commandes</Link>
          </div>
        )}
      </div>
    </div>
  );
}

/** En-tête de page d'administration. */
export function AdminTitle({ title, children }: { title: string; children?: React.ReactNode }) {
  return <div className="mb-6 flex flex-wrap items-center justify-between gap-3"><h1 className="text-2xl font-extrabold sm:text-3xl">{title}</h1>{children}</div>;
}
/** Messages d'une page : ils restent collés en haut de l'écran, pour être vus même quand le bouton utilisé est loin plus bas. */
const NOTICE = "sticky top-3 z-20 mb-4 rounded-xl p-3 text-sm font-semibold shadow-[var(--shadow-card)]";
export function AdminError({ error }: { error: string | null }) {
  return error ? <p className={`${NOTICE} bg-coral-50 text-coral-800`} role="alert">{error}</p> : null;
}
export function AdminDone({ message }: { message: string | null }) {
  return message ? <p className={`${NOTICE} bg-leaf-50 text-leaf-600`} role="status">{message}</p> : null;
}
/** Fin d'une longue liste : combien de lignes sont affichées sur le total, et la suite à la demande. `what` : « commandes affichées ». */
export function AdminMore({ shown, total, what, onMore }: { shown: number; total: number; what: string; onMore: () => void }) {
  if (shown >= total) return null;
  return (
    <div className="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-sm text-navy-600">
      <p>{shown} {what} sur {total}.{shown >= MAX_ROWS ? " Précisez la recherche pour voir les autres." : ""}</p>
      {shown < MAX_ROWS && <button type="button" className="btn btn-outline btn-sm" onClick={onMore}>Afficher plus</button>}
    </div>
  );
}
