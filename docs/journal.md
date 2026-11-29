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

## 29/11/2026 — Session 2

### Réalisé et vérifié
- Prix : affichage strictement identique à la base, plus aucun arrondi.
- Photos : 734 photos de variantes récupérées à la source et contrôlées contre le Drive (1 104 sur 1 111).
- Regroupement produit / variantes vérifié : 17 fiches croquettes + humide scindées, choix à deux niveaux couleur puis taille sur 9 fiches (voir `audit-donnees.md`).
- Gamme vétérinaire : confirmation « recommandé par un vétérinaire » obligatoire avant l'ajout au panier.
- Dépôt GitHub `AURAVET23/aurasite` alimenté. Le dépôt étant public, le fichier Excel, `data/private/` et le seed fournisseurs ne sont pas versionnés.
- Figma : design system (variables de couleur, styles de texte, composants), page d'accueil 1440 px en calques éditables, comparatif concurrents.
- Concurrent animalzone.tn étudié (page d'accueil) : livraison offerte dès 99 TND, points de fidélité, favoris, blog, page promotions, application mobile.
- 30 tests de bout en bout et 85 assertions SQL réussis.

### Reste à faire
- Supabase : le projet reste inaccessible depuis le connecteur ; rien n'est appliqué à distance.
- Administration, e-mails et notifications push, pages Figma des autres écrans (rayon, fiche produit, commande, mobile).
- 4 produits sans aucune photo ; 27 fiches à séparer à la main ; seuil de livraison offerte et barème de fidélité à décider.

## 29/11/2026 — Session 3 : branchement de Supabase

### Réalisé et vérifié
- Accès au projet `kejuzvithfgkvuhxguon` obtenu. Base appliquée : 10 migrations, 24 gouvernorats, tarif de livraison, réglages, 386 fiches, 1 175 variantes, 2 227 images, 2 fournisseurs et 1 175 liens variante-fournisseur. Empreinte MD5 de chaque fichier vérifiée avant exécution.
- Les données fournisseurs ont transité directement de l'environnement de travail vers la base (dépôt temporaire protégé par un jeton à usage unique, supprimé ensuite). Elles ne sont ni sur GitHub ni ailleurs.
- Outils temporaires d'installation supprimés (fonctions, table, extension `http`).
- Site branché sur la vraie base (`.env.local`). 14 essais réussis : fiche produit relue dans la base, commande invitée (livraison et retrait), suivi, rejet d'un téléphone invalide par la base, infolettre, connexion, animaux, adresses, commande rattachée au compte, favoris retrouvés sur un second appareil, profil, déconnexion.
- Circuit équipe vérifié en base : un client ne peut pas changer un statut ; l'équipe le peut ; historique et notifications créés.
- Données d'essai supprimées (commandes, compte de test, infolettre) ; numérotation des commandes remise à 0001.
- Corrections issues de ces essais : inscription à l'infolettre par la fonction prévue, synchronisation des favoris à chaque ouverture du site, page « nouveau mot de passe » après un lien de réinitialisation.

### Non vérifié
- L'inscription réelle avec e-mail de confirmation et le lien de réinitialisation : ils demandent une vraie boîte de réception et les réglages d'adresse du site dans Supabase.

### À faire par AURA dans Supabase
Voir `base-de-donnees.md` : adresse du site, envoi d'e-mails (SMTP), modèles d'e-mails en français, création du premier administrateur.
