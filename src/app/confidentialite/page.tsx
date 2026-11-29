import type { Metadata } from "next";
import { InfoPage } from "@/components/ui/InfoPage";

export const metadata: Metadata = { title: "Politique de confidentialité", alternates: { canonical: "/confidentialite/" } };

export default function Page() {
  return (
    <InfoPage title="Politique de confidentialité" intro="Quelles données nous collectons, pourquoi, et comment les faire modifier ou supprimer." draft>
      <h2>Données collectées</h2>
      <ul>
        <li>Pour une commande : nom, prénom, téléphone, adresse de livraison, e-mail si vous le fournissez, contenu de la commande.</li>
        <li>Pour un compte : e-mail, mot de passe chiffré, adresses enregistrées, favoris, historique de commandes.</li>
        <li>Profil de votre animal, si vous le créez : nom, espèce, race, âge, poids, particularités. Ces informations sont facultatives.</li>
      </ul>
      <h2>Utilisation</h2>
      <ul>
        <li>Traiter et livrer vos commandes, vous appeler pour les confirmer, assurer le service après-vente.</li>
        <li>Vous envoyer des conseils et des offres uniquement si vous l'avez accepté. Vous pouvez retirer cet accord à tout moment depuis votre profil ou le lien de désinscription.</li>
      </ul>
      <h2>Partage</h2>
      <p>Vos coordonnées de livraison sont transmises au transporteur chargé de votre colis. Nous ne vendons ni ne louons vos données.</p>
      <h2>Conservation et sécurité</h2>
      <p>Les données sont hébergées sur une infrastructure sécurisée, avec un accès limité à l'équipe de la boutique. Les mots de passe ne sont jamais stockés en clair.</p>
      <h2>Vos droits</h2>
      <p>Conformément à la loi organique n° 2004-63 relative à la protection des données à caractère personnel, vous pouvez demander l'accès à vos données, leur rectification ou leur suppression en nous contactant.</p>
      <h2>Mesure d'audience</h2>
      <p>Des outils de mesure d'audience peuvent être activés avec votre accord pour améliorer le site. Aucun n'est déposé sans votre consentement.</p>
    </InfoPage>
  );
}
