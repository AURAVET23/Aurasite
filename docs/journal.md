# Journal de travail

## 29/11/2026 — Session 1

### Réalisé et vérifié
- Lecture du cahier des charges (38 sections).
- Audit de la base Excel : structure saine, anomalies listées dans `audit-donnees.md`.
- Inventaire du Drive : les 1 107 photos référencées existent. 369 photos principales téléchargées, contrôlées à l'octet près, converties en WebP.
- Charte alignée sur le logo réel (corail `#E8705F`, pas l'orange `#F47A38` du cahier des charges) et sur les visuels « guides » existants ; mascottes extraites de ces visuels.
- Site : accueil, 43 rubriques avec filtres et tri, 369 fiches produit (variantes, prix au kilo, données structurées), 32 pages marque, nutrition vétérinaire, recherche tolérante, panier, commande, confirmation, suivi, compte client (commandes, animaux, adresses, notifications, profil), 5 guides, pages d'information, sitemap, robots, 404, manifeste d'application.
- Base : 9 migrations, RLS, fonctions, seed ; 85 assertions réussies sur PostgreSQL 16 local.
- 27 tests de bout en bout réussis (ordinateur et mobile).

### Décisions prises (réversibles)
- Architecture : Next.js statique + Supabase plutôt que WooCommerce (voir `architecture.md`).
- Prix affichés arrondis aux 5 millimes (écart ≤ 0,002 DT), prix source conservé.
- Frais de livraison « à confirmer » au-delà de 5 kg ou si le poids est inconnu.
- Gamme vétérinaire commandable en ligne, validée par la clinique avant préparation.
- Pas de pages Promotions, Nouveautés, Packs ni AURA Club tant qu'il n'y a pas de contenu réel.

### Problèmes rencontrés
- Projet Supabase `kejuzvithfgkvuhxguon` inaccessible depuis le connecteur (autre organisation).
- Dépôt GitHub `AURAVET23/Aurasite` : lecture possible, envoi refusé (application Claude non installée sur le compte) ; dépôt public alors que le projet contient des données fournisseurs.
- animalzone.tn, Unsplash et Pexels bloqués par le réseau de l'environnement : benchmark du concurrent non réalisé.
- Le téléchargement des photos via le connecteur Drive est coûteux : 741 photos de variantes restent à transférer.
- Travail en arrière-plan sur la base interrompu par une limite d'usage ; tests SQL terminés à la main.

### Non fait
- Maquettes Figma.
- Administration (commandes, produits, promotions, import fournisseurs).
- Application des migrations au vrai projet Supabase et test réel des comptes et des commandes.
- E-mails transactionnels, notifications push, relance de panier abandonné, rappels de renouvellement (tables prêtes, envois non branchés).
- Mesure d'audience (événements GA4 émis, aucun outil branché), mesure Lighthouse.
- Vérification de l'abonnement Hostinger.

### Informations à fournir par AURA
Téléphone, WhatsApp, e-mail, adresse de la clinique ; raison sociale, RNE, matricule fiscal ; tarifs de livraison au-delà de 5 kg ; validation des textes légaux et des guides santé par la clinique ; photos d'animaux ou accord pour en générer.
