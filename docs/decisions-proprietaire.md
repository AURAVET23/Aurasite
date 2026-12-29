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
| 9 | Faut-il ouvrir un second projet Supabase pour la répétition générale ? | Essayer une vraie commande de bout en bout sans toucher à la base de production | Supabase (offre gratuite : deux projets) |
| 10 | Photos restantes : environ 106 images d'accessoires demanderaient 32 000 points ElevenLabs, il en reste 12 099. Renouveler, en faire une partie, ou s'arrêter là ? | La qualité des photos d'accessoires Felican et Pawgether | — |
| 11 | Avez-vous les photos officielles des 4 emballages Royal Canin manquants ? (le site du fabricant refuse les lectures automatiques) | 4 photos d'emballage | — |

## Ajouté le 29/12 après-midi

| # | Question | Ce que cela débloque |
|---|---|---|
| 12 | Corriger le journal des modifications, que le relevé du stock remplit inutilement (environ 20 Mo par jour) ? La correction est prête. | La place dans la base ; elle est aussi nécessaire avant de passer à un tour par heure |
| 13 | Passer le relevé à un tour par heure (80 articles toutes les 2 minutes) ? | Un stock plus frais, au prix de 2,5 fois plus de visites chez le fournisseur |
| 14 | Nouveaux articles du fournisseur : les ajouter tous seuls, ou vous les proposer pour un oui ou un non ? Et faut-il un rayon poissons ? | 350 articles absents de la boutique (liste envoyée) |
| 15 | Le second prix lisible sur la page du fournisseur est-il votre prix d'achat ? | Connaître la marge de chaque article, en privé |
| 16 | Relier GitHub à Supabase depuis le tableau de bord Supabase (Project Settings, Integrations, GitHub) | Les mises à jour de la base et des fonctions sans intervention |

## Toujours ouvertes depuis le rapport d'analyse

Qui traite les commandes et sur quel téléphone ; colis refusés et remboursements ; vente en ligne des antiparasitaires ; droit d'utiliser les photos du fournisseur ; offre Supabase ; adresse du site ; identité légale à afficher ; protection contre les mots de passe compromis ; quel produit Virbac « Weight Loss » est réellement vendu.

## Ce qui tourne tout seul depuis cette nuit

- **Relevé du stock du fournisseur** : actif. Suivi dans l'administration, page Réglages, rubrique « Stock du fournisseur » (bouton de mise en pause au même endroit).
- **Alerte de nouvelle commande** : pastille, titre de l'onglet et signal sonore dans l'administration.
