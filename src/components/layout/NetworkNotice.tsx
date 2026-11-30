"use client";
import { RefreshCw } from "lucide-react";
import { useNet } from "@/lib/net";

/** Annonce un chargement impossible (réseau coupé ou trop lent) et propose de réessayer. */
export function NetworkNotice() {
  const failed = useNet((s) => s.failed);
  if (!failed) return null;
  return (
    <div className="fixed inset-x-3 bottom-20 z-[70] mx-auto flex max-w-md items-center gap-3 rounded-2xl bg-navy-900 p-3 pl-4 text-sm text-white shadow-[var(--shadow-pop)] lg:bottom-6" role="alert">
      <p className="flex-1">Connexion instable : une partie de la page n'a pas pu être chargée.</p>
      <button type="button" className="btn btn-primary btn-sm shrink-0" onClick={() => window.location.reload()}><RefreshCw size={15} aria-hidden /> Réessayer</button>
    </div>
  );
}
