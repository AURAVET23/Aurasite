"use client";
import Link from "@/components/ui/Link";

/** Page affichée quand une erreur inattendue empêche une page de s'afficher : en français, avec de quoi repartir.
 *  Le bouton recharge vraiment la page : `reset` rejouait le même affichage, sans redemander le fichier qui a manqué. */
export default function ErrorPage() {
  return (
    <div className="container-page flex flex-col items-center py-16 text-center">
      <h1 className="text-3xl font-extrabold">Cette page n'a pas pu s'afficher</h1>
      <p className="mt-2 max-w-md text-navy-700">Un problème est survenu de notre côté. Votre panier est conservé. Rechargez la page ; si le problème continue, repartez de l'accueil.</p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>Recharger la page</button>
        <Link href="/" className="btn btn-outline">Retour à l'accueil</Link>
      </div>
    </div>
  );
}
