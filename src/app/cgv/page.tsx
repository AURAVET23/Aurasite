import type { Metadata } from "next";
import { InfoPage } from "@/components/ui/InfoPage";
import { site } from "@/lib/config";

export const metadata: Metadata = { title: "Conditions générales de vente", alternates: { canonical: "/cgv/" } };
const TODO = "[à compléter]";

export default function Page() {
  return (
    <InfoPage title="Conditions générales de vente" draft>
      <h2>1. Vendeur</h2>
      <p>Le site AURA PET SHOP est exploité par {TODO} (raison sociale), immatriculée au Registre national des entreprises sous le numéro {TODO}, matricule fiscal {TODO}, dont le siège est situé {TODO}.</p>
      <h2>2. Produits et prix</h2>
      <p>Les produits proposés sont ceux décrits sur le site au jour de la commande. Les prix sont indiqués en dinars tunisiens, toutes taxes comprises, hors frais de livraison. Les frais de livraison sont indiqués ou confirmés avant la validation définitive de la commande.</p>
      <h2>3. Disponibilité</h2>
      <p>Chaque fiche indique le statut de l'article. Un article « disponible sur commande » est commandé auprès du fournisseur après votre commande : sa disponibilité et son délai vous sont confirmés par téléphone. Si un article se révèle indisponible, la ligne correspondante est annulée sans frais.</p>
      <h2>4. Commande</h2>
      <p>La commande est enregistrée lorsque vous validez le formulaire. Elle devient définitive après la confirmation téléphonique par notre équipe (articles, adresse, délai, frais de livraison).</p>
      <h2>5. Paiement</h2>
      <p>Le paiement s'effectue en espèces à la livraison, ou sur place lors du retrait à {site.clinic}.</p>
      <h2>6. Livraison et retrait</h2>
      <p>La livraison est assurée en Tunisie à l'adresse indiquée. Le retrait est gratuit à {site.clinic}. Les risques sont transférés à la remise du colis.</p>
      <h2>7. Rétractation et retours</h2>
      <p>Les conditions sont détaillées sur la page « Retours et échanges ». Elles s'appliquent dans le respect de la loi n° 2000-83 relative aux échanges et au commerce électroniques.</p>
      <h2>8. Nutrition vétérinaire</h2>
      <p>{site.vetMention} Ces aliments s'utilisent sur recommandation d'un vétérinaire ; les informations du site ne remplacent pas une consultation.</p>
      <h2>9. Données personnelles</h2>
      <p>Les données collectées servent à traiter les commandes. Voir la politique de confidentialité.</p>
      <h2>10. Litiges</h2>
      <p>Les présentes conditions sont soumises au droit tunisien. En cas de différend, une solution amiable est recherchée avant toute action.</p>
    </InfoPage>
  );
}
