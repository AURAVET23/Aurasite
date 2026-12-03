import type { Metadata } from "next";
import { InfoPage } from "@/components/ui/InfoPage";
import { Clock, MapPin, Navigation, Phone } from "lucide-react";
import { site, telHref } from "@/lib/config";

export const metadata: Metadata = { title: "Retrait gratuit à Hammamet", description: `Commandez en ligne et retirez gratuitement votre commande à ${site.clinic}.`, alternates: { canonical: "/retrait-hammamet/" } };

export default function Page() {
  return (
    <InfoPage title="Retrait à Hammamet" intro={`Commandez en ligne, puis récupérez votre commande à ${site.clinic}. C'est gratuit, quel que soit le poids.`}>
      <h2>En trois étapes</h2>
      <ul>
        <li>Au moment de commander, choisissez « Retrait à Hammamet ».</li>
        <li>Nous vous appelons pour confirmer, puis une seconde fois dès que la commande est prête.</li>
        <li>Vous passez à la clinique avec votre numéro de commande et vous réglez sur place.</li>
      </ul>
      <h2>Bon à savoir</h2>
      <ul>
        <li>Le retrait évite les frais de livraison sur les articles lourds : sacs de 10 à 20 kg, litières, arbres à chat.</li>
        <li>Les aliments de la gamme vétérinaire sont remis à la clinique, sous l'accompagnement de l'équipe vétérinaire.</li>
      </ul>
      <h2>Où et quand</h2>
      <div className="not-prose mt-4 rounded-[var(--radius-card)] bg-white p-6 shadow-[var(--shadow-card)]">
        <p className="font-display text-lg font-bold text-navy-900">{site.clinic}</p>
        <ul className="mt-3 space-y-2.5 text-navy-700">
          {site.address && <li className="flex items-start gap-2.5"><MapPin size={18} aria-hidden className="mt-0.5 shrink-0 text-coral-600" /> <span>{site.address.charAt(0).toUpperCase() + site.address.slice(1)}{site.landmark ? `, ${site.landmark}` : ""}.</span></li>}
          <li className="flex items-start gap-2.5"><Clock size={18} aria-hidden className="mt-0.5 shrink-0 text-coral-600" /> <span>Ouvert {site.hours}.</span></li>
          {site.phone && <li className="flex items-start gap-2.5"><Phone size={18} aria-hidden className="mt-0.5 shrink-0 text-coral-600" /> <a href={telHref(site.phone)} className="font-semibold text-navy-900 underline decoration-coral-500 decoration-2 underline-offset-4">{site.phone}</a></li>}
        </ul>
        <a href={site.mapsUrl} target="_blank" rel="noopener" className="btn btn-navy btn-sm mt-5"><Navigation size={15} aria-hidden /> Itinéraire sur Google Maps</a>
      </div>
    </InfoPage>
  );
}
