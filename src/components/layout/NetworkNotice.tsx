"use client";
import { RefreshCw } from "lucide-react";
import { useHydrated } from "@/lib/hooks";
import { useNet } from "@/lib/net";

/** Annonce un chargement impossible (réseau coupé ou trop lent) et propose de réessayer.
 *  Elle figure aussi, cachée, dans la page telle qu'elle arrive : si les scripts manquent encore après dix secondes, elle
 *  apparaît d'elle-même (« .late », globals.css). Sinon le client appuierait sur des boutons muets sans savoir pourquoi. */
export function NetworkNotice() {
  const failed = useNet((s) => s.failed), ready = useHydrated();
  if (ready && !failed) return null;
  return (
    <div className={`${ready ? "" : "late "}fixed inset-x-3 bottom-20 z-[70] mx-auto flex max-w-md items-center gap-3 rounded-2xl bg-navy-900 p-3 pl-4 text-sm text-white shadow-[var(--shadow-pop)] lg:bottom-6`} role="alert">
      <p className="flex-1">{ready ? "Connexion instable : une partie de la page n'a pas pu être chargée." : "Connexion instable : la page n'est pas complète, des boutons peuvent ne pas répondre."}</p>
      {/* Un simple lien vers la page elle-même : il la recharge, avec ou sans les scripts. */}
      <a href="" className="btn btn-primary btn-sm shrink-0"><RefreshCw size={15} aria-hidden /> Réessayer</a>
    </div>
  );
}
