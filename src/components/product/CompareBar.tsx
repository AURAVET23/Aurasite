"use client";
import Link from "@/components/ui/Link";
import { usePathname } from "next/navigation";
import { Scale, X } from "lucide-react";
import { usePrefs } from "@/store/prefs";
import { useHydrated } from "@/lib/hooks";

/** Barre du comparateur : visible dès qu'un produit est sélectionné. */
export function CompareBar() {
  const hydrated = useHydrated();
  const pathname = usePathname();
  const compare = usePrefs((s) => s.compare);
  const clear = usePrefs((s) => s.clearCompare);
  if (!hydrated || compare.length === 0 || pathname.startsWith("/comparer") || pathname.startsWith("/commande") || pathname.startsWith("/admin")) return null;
  return (
    <div className="fixed inset-x-0 bottom-20 z-30 flex justify-center px-4 lg:bottom-6" role="region" aria-label="Comparateur">
      <div className="flex items-center gap-3 rounded-full bg-navy-900 py-2 pl-5 pr-2 text-sm font-semibold text-white shadow-[var(--shadow-pop)]">
        <Scale size={18} aria-hidden />
        <span>{compare.length} produit{compare.length > 1 ? "s" : ""} à comparer</span>
        {compare.length >= 2 ? <Link href="/comparer/" className="btn btn-primary btn-sm">Comparer</Link> : <span className="text-navy-200">Ajoutez-en un autre</span>}
        <button type="button" onClick={clear} aria-label="Vider le comparateur" className="tap relative grid h-8 w-8 place-items-center rounded-full hover:bg-white/15"><X size={16} aria-hidden /></button>
      </div>
    </div>
  );
}
