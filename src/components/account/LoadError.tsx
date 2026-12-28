"use client";

/** La base n'a pas répondu : on le dit, au lieu d'afficher une liste vide que le client prendrait pour la vérité
 *  (« Aucune commande pour le moment » alors qu'il vient de commander). */
export function LoadError({ onRetry, className = "mt-6" }: { onRetry: () => void; className?: string }) {
  return (
    <div className={`${className} rounded-[var(--radius-card)] bg-white p-6 shadow-[var(--shadow-card)]`} role="alert">
      <p className="font-display font-bold">Ces informations n'ont pas pu être chargées</p>
      <p className="mt-1 text-sm text-navy-600">Vérifiez votre connexion, puis réessayez. Rien n'est perdu : vos commandes et vos données sont conservées.</p>
      <button type="button" className="btn btn-navy btn-sm mt-4" onClick={onRetry}>Réessayer</button>
    </div>
  );
}
