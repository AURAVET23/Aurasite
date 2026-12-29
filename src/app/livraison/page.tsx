import type { Metadata } from "next";
import Link from "next/link";
import { InfoPage } from "@/components/ui/InfoPage";

export const metadata: Metadata = { title: "Livraison en Tunisie et paiement à la livraison", description: "Livraison à domicile partout en Tunisie, paiement à la livraison, retrait gratuit à la clinique vétérinaire AURA. Tarifs et fonctionnement.", alternates: { canonical: "/livraison/" } };

export default function Page() {
  return (
    <InfoPage title="Livraison" intro="Nous livrons à domicile partout en Tunisie. Vous payez en espèces à la réception.">
      <h2>Tarifs</h2>
      <ul>
        <li>Colis jusqu'à 5 kg : 9 DT.</li>
        <li>Colis de 5 à 20 kg : 10,700 DT.</li>
        <li>Colis de 20 à 50 kg : 16,050 DT.</li>
        <li>Articles volumineux (arbres à chat, cages, couchages, bacs à litière, litières) et colis de plus de 50 kg : les frais dépendent de la taille du colis. Nous vous les confirmons par téléphone avant tout envoi.</li>
        <li>Retrait à la clinique vétérinaire AURA : gratuit.</li>
      </ul>
      <p>Le montant de la livraison est toujours affiché ou annoncé avant la validation définitive. Rien n'est expédié sans votre accord.</p>
      <h2>Comment se passe une commande</h2>
      <ul>
        <li>Vous validez votre panier sur le site, sans créer de compte si vous le souhaitez.</li>
        <li>Nous vous appelons pour confirmer la commande, l'adresse et la disponibilité des articles.</li>
        <li>Nous préparons le colis et le remettons au transporteur.</li>
        <li>Vous réglez en espèces au livreur, à la réception.</li>
      </ul>
      <h2>Délais</h2>
      <p>Une grande partie du catalogue est proposée sur commande auprès de nos fournisseurs. Le délai dépend donc de la disponibilité de chaque article : nous vous l'indiquons lors de l'appel de confirmation, avant que vous ne vous engagiez.</p>
      <h2>À la réception</h2>
      <p>Vérifiez l'état du colis devant le livreur. En cas de problème, consultez notre page <Link href="/retours/">Retours et échanges</Link> ou <Link href="/contact/">contactez-nous</Link>.</p>
    </InfoPage>
  );
}
