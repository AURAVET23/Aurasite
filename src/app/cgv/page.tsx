import type { Metadata } from "next";
import { InfoPage } from "@/components/ui/InfoPage";
import { site } from "@/lib/config";

export const metadata: Metadata = { title: "Conditions générales de vente", alternates: { canonical: "/cgv/" } };

export default function Page() {
  return (
    <InfoPage title="Conditions générales de vente">
      <h2>1. Vendeur</h2>
      <p>Le site {site.name} est une boutique en ligne d'alimentation et d'accessoires pour chats et chiens{site.legal.name ? `, exploitée par ${site.legal.name}` : ""}{site.legal.rne ? `, immatriculée au Registre national des entreprises sous le numéro ${site.legal.rne}` : ""}{site.legal.taxId ? `, matricule fiscal ${site.legal.taxId}` : ""}{site.legal.address ? `, dont le siège est situé ${site.legal.address}` : ""}.</p>
      <h2>2. Produits et prix</h2>
      <p>Les produits proposés sont ceux décrits sur le site au jour de la commande. Les prix sont indiqués en dinars tunisiens, toutes taxes comprises, hors frais de livraison. Les frais de livraison sont indiqués ou confirmés avant la validation définitive de la commande.</p>
      <h2>3. Disponibilité</h2>
      <p>Chaque fiche indique si l'article est en stock ou en rupture. Cette information est mise à jour plusieurs fois par jour ; la disponibilité et le délai vous sont confirmés par téléphone avant que la commande ne soit définitive. Si un article se révèle indisponible, la ligne correspondante est annulée sans frais.</p>
      <h2>4. Commande</h2>
      <p>La commande est enregistrée lorsque vous validez le formulaire. Elle devient définitive après la confirmation téléphonique par notre équipe (articles, adresse, délai, frais de livraison).</p>
      <h2>5. Paiement</h2>
      <p>Le paiement s'effectue en espèces à la livraison, ou sur place lors du retrait à la clinique vétérinaire AURA.</p>
      <h2>6. Livraison et retrait</h2>
      <p>La livraison est assurée en Tunisie à l'adresse indiquée. Le retrait est gratuit à la clinique vétérinaire AURA, à Hammamet. Les risques sont transférés à la remise du colis.</p>
      <h2>7. Retours et échanges</h2>
      <p>Les conditions d'échange sont détaillées sur la page « Retours et échanges ».</p>
      <h2>8. Nutrition vétérinaire</h2>
      <p>{site.vetMention} Les aliments de cette gamme s'utilisent sur recommandation d'un vétérinaire ; les informations du site ne remplacent pas une consultation.</p>
      <h2>9. Données personnelles</h2>
      <p>Les données collectées servent à traiter les commandes. Voir la politique de confidentialité.</p>
      <h2>10. Litiges</h2>
      <p>Les présentes conditions sont soumises au droit tunisien. En cas de différend, une solution amiable est recherchée avant toute action.</p>
    </InfoPage>
  );
}
