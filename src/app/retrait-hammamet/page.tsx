import type { Metadata } from "next";
import { InfoPage } from "@/components/ui/InfoPage";
import { site } from "@/lib/config";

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
        {site.address && <li>Adresse : {site.address}.</li>}
      </ul>
    </InfoPage>
  );
}
