import Link from "@/components/ui/Link";
import { SitePhoto } from "@/components/ui/SitePhoto";

export default function NotFound() {
  return (
    <div className="container-page flex flex-col items-center py-16 text-center">
      <div className="flex items-end gap-3" aria-hidden>
        <div className="arch h-40 w-28 bg-peach"><SitePhoto name="chat-portrait" sizes="112px" className="object-[50%_62%]" /></div>
        <div className="arch h-32 w-24 bg-mist"><SitePhoto name="chien-portrait" sizes="96px" className="object-[50%_58%]" /></div>
      </div>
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
