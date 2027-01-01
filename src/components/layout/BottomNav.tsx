"use client";
import Link from "@/components/ui/Link";
import { usePathname } from "next/navigation";
import { Heart, Home, LayoutGrid, ShoppingBag, User } from "lucide-react";
import { useCart } from "@/store/cart";
import { useHydrated } from "@/lib/hooks";

/** Navigation basse sur mobile : les 5 destinations les plus utilisées, au pouce. */
export function BottomNav() {
  const pathname = usePathname();
  const hydrated = useHydrated();
  const count = useCart((s) => s.lines.reduce((n, l) => n + l.qty, 0));
  if (pathname.startsWith("/commande")) return null; // tunnel de commande sans distraction
  if (pathname.startsWith("/p/")) return null; // fiche produit : la barre d'achat prend cette place, une seule barre en bas
  const item = "flex flex-1 flex-col items-center justify-center gap-0.5 text-[0.6875rem] font-semibold";
  const on = (p: string) => (p === "/" ? pathname === "/" : pathname.startsWith(p)) ? "text-coral-700" : "text-navy-700";
  return (
    <nav aria-label="Navigation rapide" className="fixed inset-x-0 bottom-0 z-30 flex h-[calc(4rem+env(safe-area-inset-bottom))] border-t border-line bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
      <Link href="/" className={`${item} ${on("/")}`}><Home size={22} aria-hidden /> Accueil</Link>
      <button type="button" className={`${item} text-navy-700`} onClick={() => window.dispatchEvent(new Event("aura:open-menu"))}><LayoutGrid size={22} aria-hidden /> Rayons</button>
      <Link href="/favoris/" className={`${item} ${on("/favoris")}`}><Heart size={22} aria-hidden /> Favoris</Link>
      <Link href="/compte/" className={`${item} ${on("/compte")}`}><User size={22} aria-hidden /> Compte</Link>
      <Link href="/panier/" className={`${item} ${on("/panier")}`}>
        <span className="relative" data-cart-target>
          <ShoppingBag size={22} aria-hidden />
          {hydrated && count > 0 && <span key={count} className="animate-pop absolute -right-2.5 -top-1.5 grid h-[1.125rem] min-w-[1.125rem] place-items-center rounded-full bg-coral-500 px-1 text-[0.6875rem] font-extrabold text-navy-950">{count}</span>}
        </span>
        Panier
      </Link>
    </nav>
  );
}
