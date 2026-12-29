# Constitution d'AURA PET SHOP

Règles permanentes de la boutique en ligne AURA PET SHOP. Elles viennent des consignes du propriétaire et
s'appliquent à toute nouvelle fonctionnalité, tout texte, toute image et toute publication.
« DOIT » et « NE DOIT PAS » marquent une obligation, sans exception tacite.

## Core Principles

### I. La clinique à sa juste place

- Le retrait DOIT s'écrire « à la clinique vétérinaire AURA », jamais « à Hammamet ».
- La mention « Nutrition vétérinaire – sous l’accompagnement d’AURA Clinique Vétérinaire Hammamet. » est
  obligatoire et DOIT être reprise mot pour mot (`site.vetMention`) partout où la gamme vétérinaire est
  présentée : rayon, fiches, assistant de choix, conditions de vente, blocs de l'accueil.
- Tout rayon, toute fiche et tout guide vétérinaire ou de santé DOIT proposer le conseil de la clinique (composant
  `VetAdvice`). L'accueil porte seulement la mention.
- Le lien « La clinique » DOIT rester dans le menu et le pied de page. L'accueil NE DOIT PAS contenir de rubrique
  ni de photo de la clinique.

Pourquoi : la clinique cautionne la gamme vétérinaire, mais la boutique reste une boutique.

### II. Aucune donnée inventée

- Prix, codes-barres, stocks, poids, avis, statistiques, promotions et caractéristiques DOIVENT venir d'une source
  réelle. Une information absente reste absente, ou s'affiche « à confirmer » ; elle NE DOIT PAS être devinée.
- Le site NE DOIT PAS afficher de faux avis, de faux compteur ni de faux « best-seller ».
- Dans un guide, une image créée pour illustrer DOIT être légendée « Photo d'illustration ».

Pourquoi : un client qui trouve une information fausse ne revient pas, et la clinique y engage son nom.

### III. Prix exacts, disponibilité honnête

- Le prix affiché DOIT être celui de la base, au millime près, sans arrondi.
- Prix, remises et frais de livraison d'une commande DOIVENT être recalculés par la base, jamais repris du navigateur.
- La boutique n'a pas de stock propre : le stock affiché est celui du fournisseur, relevé automatiquement. Un article
  qu'il a DOIT s'afficher « En stock », un article qu'il n'a plus « En rupture » (décision du propriétaire, 29/12/2026).
- La boutique NE DOIT PAS parler au client de fournisseur ni de vente « sur commande ». Un article dont le stock n'est
  relevé nulle part NE DOIT PAS s'afficher « En stock » : il s'affiche « Disponible ».
- Des frais de livraison inconnus DOIVENT s'afficher « à confirmer ».

### IV. Rien de confidentiel dans le dépôt

Le dépôt GitHub est public : tout ce qui y entre est visible de tous, y compris les descriptions de `specs/`.

- Aucun mot de passe ni clé secrète NE DOIT figurer dans les fichiers du projet ni être demandé dans une conversation.
- Prix d'achat, conditions et références fournisseurs, données de clients NE DOIVENT PAS être publiés, ni dans le
  dépôt, ni sur le site.
- Les règles d'accès de la base (RLS) DOIVENT protéger toute table exposée.

### V. L'accord du propriétaire d'abord

Ces actions exigent un accord explicite, donné pour l'occasion :

- mettre le site en ligne sur Hostinger, ou le rendre visible des moteurs de recherche ;
- acheter, s'abonner, lancer une publicité payante, réserver un nom de domaine ;
- supprimer des données réelles.

Le site, le domaine, le DNS et la base d'AURA Clinique Vétérinaire NE DOIVENT JAMAIS être touchés, non plus que les
projets Supabase étrangers à la boutique.

### VI. Des photos justes

- Une photo où une personne est reconnaissable NE DOIT PAS être publiée. Les photos refusées sont inscrites dans
  `data/clinique.json` (`exclues`) et NE DOIVENT PAS être utilisées.
- Les photos réelles de la clinique DOIVENT rester sur la page `/clinique/`.
- Une photo produit trop petite peut être recréée par IA à partir de son original (décision du propriétaire, 28/12/2026),
  à trois conditions : c'est un accessoire sans texte ; l'image recréée est comparée à l'original avant publication ; elle
  est inscrite dans `data/photos-recreees.json`. Un emballage qui porte du texte NE DOIT PAS être recréé par IA, car les
  petits textes seraient inventés : sa photo vient du fabricant.
- Une fiche produit NE DOIT PAS répéter la même photo : une vignette par couleur ou par emballage. Après tout ajout de
  photos, `npm run twins` DOIT être relancé.

### VII. Vérifié avant d'être annoncé

- Aucun changement NE DOIT être publié sur l'adresse de test sans contrôle des types et sans les essais qui le
  concernent. Tout nouveau comportement visible DOIT avoir son essai.
- Chaque page DOIT fonctionner sur téléphone comme sur ordinateur, sans débordement, et chaque élément qui a l'air
  cliquable DOIT l'être.
- Un compte rendu DOIT dire ce qui a échoué et ce qui n'a pas été vérifié.

## Contraintes du site

- **Langue** : tout texte vu par le client DOIT être en français simple, sans terme technique.
- **Friandises** : pas de prix au kilo. Les croquettes, pâtées et litières le gardent.
- **« Notre sélection »** : composée à la main, besoin par besoin (`src/lib/home.ts`), jamais tirée au hasard.
- **Technique** : site statique Next.js et base Supabase, sans serveur à payer. Changer ce choix demande une
  modification de cette constitution.
- **Adresse de test** : elle DOIT rester fermée aux moteurs de recherche (`NEXT_PUBLIC_NOINDEX`).

## Déroulement du travail

1. Une fonctionnalité nouvelle passe par spec-kit : `specify`, `plan`, `tasks`, `implement`, `converge`. Une petite
   modification (texte, photo, correction) se fait directement, avec les mêmes règles.
2. Avant publication : `npm run typecheck`, `npm run build`, puis les essais concernés (`test:e2e`, `test:emails`,
   `test:sql`, `test:cliquable`, `test:parcours`). GitHub les relance tous à chaque envoi.
3. Chaque session de travail DOIT être notée dans `docs/journal.md` : ce qui change, ce qui est vérifié, ce qui ne
   l'est pas, ce qui reste au propriétaire.
4. Une modification de la base DOIT passer par une migration dans `supabase/migrations/`.

## Governance

- Cette constitution prime sur les habitudes et sur les plans. Le contrôle « Constitution Check » de chaque plan DOIT
  vérifier les sept principes ; un écart DOIT être soumis au propriétaire avant d'être codé.
- Seul le propriétaire change un principe. Une consigne plus récente de sa part l'emporte : elle s'applique tout de
  suite, et la constitution est mise à jour dans la même session, avec une ligne au journal.
- Numérotation : premier chiffre pour un principe supprimé ou changé de sens, deuxième pour un ajout, troisième pour
  une précision de rédaction.

**Version**: 2.0.0 | **Ratified**: 2026-12-28 | **Last Amended**: 2026-12-29
