import type { Metadata } from "next";
import Link from "next/link";
import { InfoPage } from "@/components/ui/InfoPage";

export const metadata: Metadata = { title: "Retours et échanges", description: "Conditions de retour et d'échange des produits achetés chez AURA PET SHOP.", alternates: { canonical: "/retours/" } };

export default function Page() {
  return (
    <InfoPage title="Retours et échanges" intro="Un article ne convient pas ou est arrivé abîmé ? Voici comment procéder." draft>
      <h2>Article abîmé ou erreur de notre part</h2>
      <p>Signalez-le dès la réception, si possible devant le livreur, puis <Link href="/contact/">contactez-nous</Link> avec votre numéro de commande et une photo. Nous remplaçons l'article ou annulons la ligne concernée, sans frais pour vous.</p>
      <h2>Vous changez d'avis</h2>
      <p>Vous pouvez demander le retour d'un article non ouvert, dans son emballage d'origine, dans le délai de rétractation prévu par la réglementation tunisienne sur le commerce électronique (dix jours ouvrables à compter de la réception). Les frais de retour sont à votre charge.</p>
      <h2>Articles non repris</h2>
      <ul>
        <li>Aliments, friandises et litières dont l'emballage a été ouvert.</li>
        <li>Produits d'hygiène et de soins descellés.</li>
        <li>Aliments de la gamme vétérinaire, une fois remis.</li>
      </ul>
      <h2>Remboursement</h2>
      <p>Après vérification de l'article retourné, nous vous proposons un échange, un avoir ou un remboursement selon le mode convenu avec vous.</p>
    </InfoPage>
  );
}
