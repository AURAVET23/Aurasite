import { isDemo } from "@/lib/config";

/** Visible uniquement tant que Supabase n'est pas relié : rappelle que commandes et comptes sont simulés. */
export function DemoBanner() {
  if (!isDemo) return null;
  return (
    <p id="version-de-test" className="bg-amber-50 px-4 py-1.5 text-center text-xs font-semibold text-amber-600">
      Version de test — les commandes et les comptes sont simulés sur cet appareil, rien n'est envoyé.
    </p>
  );
}
