# Ce qui attend une décision du propriétaire

Liste à jour au 31/12/2026. Rien de ce qui suit n'a été décidé à votre place. Les réglages eux-mêmes sont expliqués dans `docs/mise-en-route.md`.

## Avant d'annoncer la boutique

| # | Question | Ce que cela débloque |
|---|---|---|
| 18 | Dénomination, forme juridique, registre des entreprises, matricule fiscal, responsable de la publication | Des mentions légales complètes |
| 5 | Quel transporteur, quels tarifs au-dessus de 5 kg (10,700 et 16,050 DT sont provisoires), quel délai annoncé, livraison offerte à partir de combien ? | Des frais et un délai sûrs. Administration, page Réglages |
| 4 | Le classement des rayons « petit colis à 9 DT » ou « frais à confirmer » vous convient-il ? (`docs/livraison-classement.md`) | Les frais de livraison affichés |
| 20 | Ouvrir le site aux moteurs de recherche (variable `SITE_INDEXABLE`), une fois la boutique parcourue et vérifiée | La présence dans Google |

## Stock du fournisseur

| # | Question | Ce que cela débloque |
|---|---|---|
| 24 | À quel rythme relire le stock ? Conseil : **une fois par jour** (2 400 lectures par jour au lieu de 57 600) ; les articles d'une commande sont relus tout de suite, quel que soit le rythme (sauf pendant une pause). Le relevé est en pause : le bouton et le choix du rythme sont dans Réglages | Des disponibilités qui suivent de nouveau le fournisseur |
| 25 | Prévenir le fournisseur, ou lui demander un fichier de stock ? | Un relevé sans risque de blocage, ou plus de relevé du tout |
| 26 | Garder la recherche quotidienne des nouveaux articles (une centaine de lectures par jour) pendant que le relevé est en pause ? Elle est restée active ; son bouton est dans Nouveautés fournisseur | — |
| 14 | Rayon poissons : à ouvrir plus tard (183 articles gardés « à trier »). « Barre à lancer » à 110 DT : demander au fournisseur si c'est une barre ou un disque | Rien pour le moment |

## Catalogue et photos

| # | Question | Ce que cela débloque | Détail |
|---|---|---|---|
| 6 | Pour chaque fiche dont la photo et le nom se contredisent : le nom est-il juste, ou la photo ? | 39 formats bloqués à la vente | `docs/catalogue-a-trancher.md`, partie 1 |
| 7 | Les prix des lots et des sacs « + kg gratuits » sont-ils les bons ? | 11 lignes de prix incohérentes | `docs/catalogue-a-trancher.md`, partie 2 |
| 8 | Quel signe distinctif pour les 29 formats désignés par une référence ; quels mots étrangers traduire ? | Des boutons de choix lisibles | `docs/catalogue-a-trancher.md`, partie 3 |
| 10 | Photos restantes : environ 106 images d'accessoires demanderaient 32 000 points ElevenLabs, il en reste 12 099. Renouveler, en faire une partie, ou s'arrêter là ? | La qualité des photos d'accessoires Felican et Pawgether | — |
| 11 | Avez-vous les photos officielles des 4 emballages Royal Canin manquants ? (le site du fabricant refuse les lectures automatiques) | 4 photos d'emballage | — |

## Rangement

| # | Question |
|---|---|
| 15 | Résilier l'abonnement de l'ancienne plateforme de vente, s'il est payant |
| 21 | La base de données de l'ancien WordPress est conservée chez Hostinger (invisible du public, 26 Mo). La supprimer ? |
| 22 | Supprimer les deux sites d'essai chez Hostinger (`test.aura-petshop.com` et l'adresse provisoire) ? Gardés pour l'instant à votre demande |
| 2 | Donner à GitHub les deux accès Supabase (`SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD`) ? Facultatif : sans eux, chaque changement de la base est installé à la main avant la publication |

## Toujours ouvertes depuis le rapport d'analyse

Qui traite les commandes et sur quel téléphone ; colis refusés et remboursements ; vente en ligne des antiparasitaires ; droit d'utiliser les photos du fournisseur ; offre Supabase ; protection contre les mots de passe compromis ; quel produit Virbac « Weight Loss » est réellement vendu.

## Fait

30/12 : domaine `aura-petshop.com` relié, nouvelle boutique en ligne à la place de l'ancienne (WordPress effacé à votre demande, sauvegarde prise juste avant). 31/12 : boîte `commandes@aura-petshop.com`, adresse de l'équipe, « Send Email hook » et adresses de retour de connexion réglés ; deux commandes d'essai réelles reçues par l'équipe et par le client.

## Ce qui tourne tout seul

- **Relevé du stock du fournisseur** : en pause depuis le 30/12 (décision de l'équipe, par prudence). Page Réglages, rubrique « Stock du fournisseur » : rythme et bouton d'activation.
- **Recherche quotidienne des nouveaux articles** : active. Page Nouveautés fournisseur.
- **Alerte de nouvelle commande** : pastille, titre de l'onglet et signal sonore dans l'administration.
