# Ce qui attend une décision du propriétaire

Liste tenue à jour le 29/12, après la nuit de travail en autonomie. Rien de ce qui suit n'a été décidé à votre place.

## À faire par vous (personne d'autre ne le peut)

| # | Quoi | Pourquoi | Où |
|---|---|---|---|
| 1 | Donner l'adresse e-mail qui doit recevoir les commandes | L'e-mail « Nouvelle commande » existe mais ne part pas tant que l'adresse est vide | Administration, page E-mails |
| 2 | Saisir les deux accès Supabase dans GitHub (`SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD`) | Sans eux, la base et les fonctions ne se mettent pas à jour toutes seules : chaque changement est installé à la main | GitHub, Settings, Secrets and variables, Actions |
| 3 | Prévenir le fournisseur que la boutique consulte son site (90 articles toutes les 5 minutes) | C'est son site ; il peut préférer envoyer un fichier de stock | Par téléphone ou e-mail |

## À décider

| # | Question | Ce que cela débloque | Détail |
|---|---|---|---|
| 4 | Le classement des rayons « petit colis à 9 DT » ou « frais à confirmer » vous convient-il ? | Les frais de livraison affichés | `docs/livraison-classement.md` |
| 5 | Quel transporteur, quels tarifs au-dessus de 5 kg, quel délai annoncé, livraison offerte à partir de combien ? | Les deux tarifs provisoires (10,700 et 16,050 DT), le délai sur le site | Administration, page Réglages |
| 6 | Pour chaque fiche dont la photo et le nom se contredisent : le nom est-il juste, ou la photo ? | 39 formats bloqués à la vente | `docs/catalogue-a-trancher.md`, partie 1 |
| 7 | Les prix des lots et des sacs « + kg gratuits » sont-ils les bons ? | 11 lignes de prix incohérentes | `docs/catalogue-a-trancher.md`, partie 2 |
| 8 | Quel signe distinctif pour les 29 formats désignés par une référence ; quels mots étrangers traduire ? | Des boutons de choix lisibles | `docs/catalogue-a-trancher.md`, partie 3 |
| 10 | Photos restantes : environ 106 images d'accessoires demanderaient 32 000 points ElevenLabs, il en reste 12 099. Renouveler, en faire une partie, ou s'arrêter là ? | La qualité des photos d'accessoires Felican et Pawgether | — |
| 11 | Avez-vous les photos officielles des 4 emballages Royal Canin manquants ? (le site du fabricant refuse les lectures automatiques) | 4 photos d'emballage | — |

## Ajouté le 29/12 après-midi

| # | Question | Ce que cela débloque |
|---|---|---|
| 14 | Rayon poissons : à ouvrir plus tard (183 articles gardés « à trier ») ; « barre à lancer » à 110 DT : demander au fournisseur si c'est une barre ou un disque | Rien pour le moment |

## Ajouté le 30/12 (mise en ligne)

| # | Question | Ce que cela débloque |
|---|---|---|
| 15 | Fait le 30/12 : le domaine `aura-petshop.com` pointe de nouveau vers Hostinger (décision du propriétaire : la nouvelle boutique remplace l'ancienne). Reste à résilier l'abonnement de l'ancienne plateforme, s'il est payant. | Plus de double facturation |
| 16 | Fait le 30/12 : la nouvelle boutique est en ligne sur `https://aura-petshop.com` (WordPress effacé à la demande du propriétaire, sauvegarde prise juste avant). Reste à la parcourir et à dire ce qui doit changer. | L'ouverture aux clients |
| 17 | Fait le 31/12 : boîte `commandes@aura-petshop.com` créée et reliée, adresse de l'équipe enregistrée, « Send Email hook » branché. Deux commandes d'essai réelles ont été reçues par l'équipe et par le client. | Alertes de commande ; e-mails d'inscription et de mot de passe oublié |
| 18 | Dénomination, forme juridique, registre des entreprises, matricule fiscal, responsable de la publication | Des mentions légales complètes |
| 20 | Ouvrir le site public aux moteurs de recherche (variable `SITE_INDEXABLE`) : à décider une fois la boutique en place et vérifiée. | La présence dans Google |
| 21 | La base de données de l'ancien WordPress est conservée chez Hostinger (invisible du public, 26 Mo). La supprimer ? | Un compte Hostinger rangé |
| 22 | Supprimer les deux sites d'essai chez Hostinger (`test.aura-petshop.com` et l'adresse provisoire) ? Gardés pour l'instant à la demande du propriétaire : il reste des choses à vérifier. | Un compte Hostinger rangé |
| 23 | Fait le 31/12 : adresses de retour de connexion réglées dans Supabase. | Les liens de confirmation d'inscription et de mot de passe oublié |

## Ajouté le 31/12 (revue du code)

| # | Question | Ce que cela débloque |
|---|---|---|
| 24 | À quel rythme relire le stock du fournisseur ? Conseil : **une fois par jour** (2 400 lectures par jour au lieu de 57 600) ; les articles d'une commande sont relus tout de suite, quel que soit le rythme (sauf pendant une pause). Le relevé est en pause : le bouton et le choix du rythme sont dans Réglages. | Des disponibilités qui suivent de nouveau le fournisseur |
| 25 | Prévenir le fournisseur, ou lui demander un fichier de stock ? | Un relevé sans risque de blocage, ou plus de relevé du tout |
| 26 | Garder la recherche quotidienne des nouveaux articles (une centaine de lectures par jour) pendant que le relevé est en pause ? Elle est restée active ; son bouton est dans Nouveautés fournisseur. | — |

## Toujours ouvertes depuis le rapport d'analyse

Qui traite les commandes et sur quel téléphone ; colis refusés et remboursements ; vente en ligne des antiparasitaires ; droit d'utiliser les photos du fournisseur ; offre Supabase ; adresse du site ; identité légale à afficher ; protection contre les mots de passe compromis ; quel produit Virbac « Weight Loss » est réellement vendu.

## Ce qui tourne tout seul depuis cette nuit

- **Relevé du stock du fournisseur** : en pause depuis le 30/12 (décision de l'équipe, par prudence). Page Réglages, rubrique « Stock du fournisseur » : rythme et bouton d'activation.
- **Recherche quotidienne des nouveaux articles** : active. Page Nouveautés fournisseur.
- **Alerte de nouvelle commande** : pastille, titre de l'onglet et signal sonore dans l'administration.
