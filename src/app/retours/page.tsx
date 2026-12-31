import type { Metadata } from "next";
import Link from "@/components/ui/Link";
import { InfoPage } from "@/components/ui/InfoPage";

export const metadata: Metadata = { title: "Retours et échanges", description: "Conditions d'échange des produits achetés chez AURA PET SHOP.", alternates: { canonical: "/retours/" } };

export default function Page() {
  return (
    <InfoPage title="Retours et échanges" intro="Un article ne convient pas ou est arrivé abîmé ? Voici comment procéder.">
      <h2>Article abîmé ou erreur de notre part</h2>
      <p>Signalez-le dès la réception, si possible devant le livreur, puis <Link href="/contact/">contactez-nous</Link> avec votre numéro de commande et une photo. Nous remplaçons l'article ou annulons la ligne concernée, sans frais pour vous.</p>
      <h2>L'article ne convient pas</h2>
      <p>Vous pouvez demander l'échange d'un article non ouvert, dans son emballage d'origine, dans les dix jours ouvrables qui suivent sa réception. Les frais de retour sont à votre charge.</p>
      <h2>Articles non échangés</h2>
      <ul>
        <li>Aliments, friandises et litières dont l'emballage a été ouvert.</li>
        <li>Produits d'hygiène et de soins descellés.</li>
        <li>Aliments de la gamme vétérinaire, une fois remis.</li>
      </ul>
      <h2>Comment se passe l'échange</h2>
      <p>Après vérification de l'article retourné, nous l'échangeons contre un autre article de la boutique : le même dans un autre format, ou un produit différent. Nous convenons des détails avec vous par téléphone.</p>
    </InfoPage>
  );
}
