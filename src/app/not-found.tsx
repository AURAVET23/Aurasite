import Link from "next/link";
import { Mascot } from "@/components/ui/Mascot";

export default function NotFound() {
  return (
    <div className="container-page flex flex-col items-center py-16 text-center">
      <Mascot kind="duo" className="h-36 w-auto" />
      <h1 className="mt-6 text-3xl font-extrabold">Cette page n'existe pas</h1>
      <p className="mt-2 max-w-md text-navy-700">Le lien est peut-être ancien ou mal recopié. Repartez d'un rayon ou utilisez la recherche en haut de page.</p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Link href="/chat/" className="btn btn-primary">Rayon chat</Link>
        <Link href="/chien/" className="btn btn-navy">Rayon chien</Link>
        <Link href="/" className="btn btn-outline">Accueil</Link>
      </div>
    </div>
  );
}
