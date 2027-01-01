# AURA PET SHOP — animalerie en ligne (Tunisie)

Boutique e-commerce pour chats et chiens : livraison en Tunisie, retrait gratuit à la clinique vétérinaire AURA (Hammamet).
Site statique Next.js (hébergeable sur Hostinger) + Supabase (base, comptes, commandes).

## État au 31/12/2026

| Élément | État |
|---|---|
| Catalogue (546 fiches, 2 388 variantes) | Normalisé depuis les deux fichiers Excel : base 1 (369 fiches, dont 17 scindées croquettes / humide) et base 2 (138 fiches nouvelles, dont 1 scindée, et 356 variantes ajoutées à 105 fiches existantes), audité (`docs/audit-donnees.md`) |
| Photos | 2 257 photos (2 188 référencées dans la base, 69 retrouvées sur les pages du fournisseur), optimisées en 1 200 px ; celles de moins de 900 px sont agrandies (`tools/photos`). 32 variantes sans photo chez le fournisseur |
| Site | Accueil (dont « Acheter par besoin »), rayons + filtres, fiches produit, recherche, assistant « Trouver la bonne alimentation », panier (reprise depuis un e-mail ou un autre appareil), commande, suivi, compte client avec vérification de l'adresse, « Commander à nouveau », promotions, comparateur, avis vérifiés, alerte de retour en stock, infolettre à double confirmation, désabonnement en un clic, guides, pages d'information |
| Administration (`/admin/`) | Tableau de bord, commandes, articles à préparer, messages, produits et prix, nouveautés du fournisseur, codes promo, clients, avis, e-mails (scénarios, résultats), campagnes, recherches, journal, équipe (employé, gestionnaire, administrateur), réglages. Les changements de prix et de disponibilité sont visibles sur la boutique sans reconstruire le site |
| Base Supabase | **Appliquée au projet AURAVET23** : 28 migrations enregistrées, référentiels, 546 fiches, 2 388 variantes, fournisseurs, fonctions d'envoi d'e-mails et de relevé du stock. Sécurité (RLS) active sur toutes les tables |
| E-mails automatiques | En service depuis le 31/12 (`commandes@aura-petshop.com`) : vérification de l'adresse, suivi de commande, alerte de nouvelle commande, retour en stock. Les 7 scénarios d'offres sont construits, testés et éteints (`docs/strategie-emails.md`) |
| Stock | Disponibilités relevées chez le fournisseur, au rythme choisi dans les réglages (`docs/stock-fournisseur.md`). En pause au 31/12 |
| Tests | 102 parcours client, contrôle de tous les liens et boutons (24 contrôles sur 12 appareils), 13 900 éléments cliquables vérifiés sur 6 appareils, 702 assertions SQL, 42 vérifications d'e-mails, répétition générale sur une base locale (rayons construits 6, boutique et administration 22 étapes, pages d'administration 46, espace client 32) : tous au vert, en local et sur GitHub à chaque modification |
| Design | Fichier Figma : design system (couleurs, textes, 15 composants, photothèque), écrans accueil ordinateur et mobile, rayon, fiche produit, commande, vérification de l'adresse, assistant de choix (mobile et ordinateur), panier, infolettre, désabonnement, comparatif concurrents |
| Mise à jour | Tout passe par GitHub : contrôle qualité, puis, s'il réussit, base Supabase, site de test et version Hostinger (`docs/mise-en-route.md`) |
| Site de test | En ligne, non référencé : https://auravet23.github.io/Aurasite/ (branché sur la base) et https://auravet23.github.io/Aurasite/demo/ (démonstration, tout est simulé dans le navigateur) |
| Mise en ligne | **https://aura-petshop.com** depuis le 30/12/2026. Fermé aux moteurs de recherche jusqu'à la décision du propriétaire (variable `SITE_INDEXABLE`) |

**À faire de votre côté : `docs/mise-en-route.md`.**

## Démarrer

```bash
npm install
npm run catalog   # Excel -> data/catalog.json + index publics
npm run images    # photos originales -> WebP (public/media)
npm run twins     # repère les photos répétées d'une fiche -> data/image-twins.json (à relancer après tout ajout de photos)
npm run dev       # http://localhost:3000
```

Copiez `.env.example` en `.env.local` : le site se branche sur le projet Supabase (l'adresse et la clé « publishable » sont publiques par nature). Sans ces deux valeurs, il tourne en **mode démonstration** : commandes et comptes simulés dans le navigateur, rien n'est envoyé.

## Tester

```bash
NEXT_PUBLIC_SUPABASE_URL= NEXT_PUBLIC_SUPABASE_ANON_KEY= npm run build   # build en mode démonstration
python3 tests/serve.py 4173 &         # sert out/ (ajouter « /aurasite » pour simuler le sous-dossier du site de test)
npm run test:e2e                      # 102 parcours client complets (démonstration) ; MOTEUR=webkit (Safari, iPhone) ou MOTEUR=firefox : les mêmes ailleurs que dans Chrome
npm run test:cliquable                # tout ce qui a l'air cliquable l'est : rien de recouvert, aucun faux bouton, aucun bouton sans effet
npm run test:parcours                 # tous les liens, tous les boutons, 12 appareils, aucun texte hors de sa case, retour arrière (WORKERS=1 : un appareil à la fois)
POSTGREST=/chemin/postgrest npm run test:repetition   # vraie commande et toutes les pages d'administration sur une base locale (2 minutes, voir tests/repetition.sh)
npm run test:sql                      # 702 assertions : schéma, sécurité, commandes, e-mails, scénarios, fusion du catalogue, contact, annulation, équipe, revue de code (PostgreSQL 16 local)
npm run test:etat                     # disponibilités lues avant la construction, face à une fausse base
npm run test:emails                   # 42 vérifications des modèles d'e-mail (ajouter un dossier pour obtenir les aperçus HTML)
AURA_SLOW_MS=900 python3 tests/serve.py 4175 &   # même site sur une connexion lente : BASE=http://localhost:4175 npm run test:e2e

npm run build                         # build branché sur la vraie base (.env.local)
npm run test:supabase                 # 14 essais boutique avec la base du site (TEST_EMAIL, TEST_PASSWORD)
npm run test:admin                    # 22 étapes boutique + administration (CLIENT_EMAIL, CLIENT_PASSWORD, STAFF_EMAIL, STAFF_PASSWORD)
```

Les deux dernières suites écrivent dans la base du site essayé. Elles s'arrêtent avant tout envoi si le site ou sa base n'est pas sur votre machine (`tests/local-backend.mjs`) ; pour la vraie base, ajoutez `ESSAI_EN_LIGNE=oui` et des comptes d'essai (dont un employé pour `test:admin` : EMPLOYEE_EMAIL, EMPLOYEE_PASSWORD). `test:admin` remet à la fin, même après un échec, le prix, la disponibilité et les réglages qu'il a changés. Les commandes créées restent en base, à supprimer ensuite.

## Organisation

```
data/source/        fichier Excel d'origine (privé, non versionné : à déposer à la main)
data/private/       données fournisseurs (privé, non versionné)
data/catalog.json   catalogue public normalisé
scripts/            build_catalog.py, build_images.mjs, build_image_twins.py, build_seed.py, etat_du_moment.mjs (avant chaque build), apres_construction.mjs (après chaque build : précautions pour les iPhone), typographie.mjs, police_titre.py (lettres du grand titre)
src/app/            pages (Next.js App Router, export statique)
src/components/     interface (en-tête, cartes produit, panier, compte…)
src/lib/backend/    accès aux données : supabase.ts (réel) / local.ts (démonstration)
supabase/           migrations, seed, tests SQL, fonction d'envoi d'e-mails
.github/workflows/   contrôle qualité, puis base Supabase, site de test et version Hostinger ; à la main : état du site en ligne, autres navigateurs
docs/               audit des données, architecture, base de données, mise en route, stratégie e-mails, journal
tests/              tests de bout en bout
.claude/skills/     compétences de Claude Code : spec-kit (/speckit-…)
.specify/           modèles, scripts et règles de spec-kit
```

## Nouvelles fonctionnalités avec spec-kit

[spec-kit](https://github.com/github/spec-kit) 1.5.1 (GitHub, licence MIT) aide à décrire une fonctionnalité avant de la coder. À écrire dans la conversation avec Claude Code, dans cet ordre : `/speckit-specify` (ce qu'on veut), `/speckit-plan`, `/speckit-tasks`, `/speckit-implement`, `/speckit-converge` (ce qui manque encore). Facultatifs : `/speckit-clarify`, `/speckit-analyze`, `/speckit-checklist`. `/speckit-constitution` modifie les règles permanentes du projet, écrites dans [la constitution](.specify/memory/constitution.md).

Les descriptions sont enregistrées dans `specs/`, donc publiques comme le reste du dépôt : ni prix d'achat, ni condition fournisseur, ni donnée client.

Mise à jour : `uv tool install specify-cli --force --from git+https://github.com/github/spec-kit.git@vX.Y.Z`, puis `specify integration upgrade claude`.

Documentation : [architecture](docs/architecture.md) · [base de données](docs/base-de-donnees.md) · [audit des données](docs/audit-donnees.md) · [journal de travail](docs/journal.md)
