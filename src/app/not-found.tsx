import Link from "@/components/ui/Link";
import { PorteLien } from "@/components/home/Porte";

/** Page inconnue : les deux portes de l'accueil, pour repartir d'un rayon. */
export default function NotFound() {
  return (
    <div className="container-page flex flex-col items-center pb-10 pt-10 text-center">
      <h1 className="text-3xl font-extrabold sm:text-4xl">Cette page n'existe pas</h1>
      <p className="mt-2 max-w-md text-navy-700">Le lien est peut-être ancien ou mal recopié. Repartez d'un rayon ou utilisez la recherche en haut de page.</p>
      <div className="portes mt-20 w-full max-w-md text-left [--porte-h:15rem]">
        <PorteLien animal="chat" label="Le rayon chat" sizes="220px" />
        <PorteLien animal="chien" label="Le rayon chien" sizes="220px" />
      </div>
      <Link href="/" className="btn btn-outline mt-6">Retour à l'accueil</Link>
    </div>
  );
}
