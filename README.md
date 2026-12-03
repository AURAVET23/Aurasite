# AURA PET SHOP — animalerie en ligne (Tunisie)

Boutique e-commerce pour chats et chiens, associée à AURA Clinique Vétérinaire Hammamet.
Site statique Next.js (hébergeable sur Hostinger) + Supabase (base, comptes, commandes).

## État au 29/11/2026

| Élément | État |
|---|---|
| Catalogue (525 fiches, 2 301 variantes) | Normalisé depuis les deux fichiers Excel : base 1 (369 fiches, dont 17 scindées croquettes / humide) et base 2 (138 fiches nouvelles, dont 1 scindée, et 356 variantes ajoutées à 105 fiches existantes), audité (`docs/audit-donnees.md`) |
| Photos | 2 257 photos (2 188 référencées dans la base, 69 retrouvées sur les pages du fournisseur), optimisées en 1 200 px ; celles de moins de 900 px sont agrandies (`tools/photos`). 32 variantes sans photo chez le fournisseur |
| Site | Accueil (dont « Acheter par besoin »), rayons + filtres, fiches produit, recherche, assistant « Trouver la bonne alimentation », panier (reprise depuis un e-mail ou un autre appareil), commande, suivi, compte client avec vérification de l'adresse, « Commander à nouveau », promotions, comparateur, avis vérifiés, alerte de retour en stock, infolettre à double confirmation, désabonnement en un clic, guides, pages d'information |
| Administration (`/admin/`) | Tableau de bord, commandes, produits et prix, codes promo, clients, avis, e-mails (scénarios, résultats), campagnes, réglages. Les changements de prix et de disponibilité sont visibles sur la boutique sans reconstruire le site |
| Base Supabase | **Appliquée au projet AURAVET23** : 15 migrations enregistrées, référentiels, 386 fiches, 1 175 variantes, fournisseurs, fonction d'envoi d'e-mails. **Reste à appliquer** pour la base 2 : la migration `20261203090000` puis les seeds `001` et `002` (voir `docs/base-de-donnees.md`). En attendant, le site de test branché sur la base affiche les 139 fiches nouvelles comme indisponibles ; la démonstration les vend normalement. Sécurité (RLS) active sur toutes les tables |
| E-mails automatiques | Vérification de l'adresse, suivi de commande, retour en stock, 7 scénarios d'offres (tous éteints) et campagnes : construits et testés ; l'envoi attend le domaine et les identifiants (`docs/mise-en-route.md`, `docs/strategie-emails.md`) |
| Tests | 51 parcours client, contrôle de tous les liens et boutons sur 10 appareils (22 contrôles), 12 600 éléments cliquables vérifiés sur 6 appareils, 261 assertions SQL, 40 vérifications d'e-mails : tous au vert, en local et sur GitHub à chaque modification. 14 essais boutique et 15 étapes d'administration sur la vraie base (avant les ajouts de la session 5) |
| Design | Fichier Figma : design system (couleurs, textes, 15 composants, photothèque), écrans accueil ordinateur et mobile, rayon, fiche produit, commande, vérification de l'adresse, assistant de choix (mobile et ordinateur), panier, infolettre, désabonnement, comparatif concurrents |
| Mise à jour | Tout passe par GitHub : contrôle qualité, base Supabase, site de test, puis Hostinger à la demande (`docs/mise-en-route.md`). Secrets à saisir une fois par le propriétaire |
| Site de test | En ligne, non référencé : https://auravet23.github.io/Aurasite/ (branché sur la base) et https://auravet23.github.io/Aurasite/demo/ (démonstration, tout est simulé dans le navigateur) |
| Mise en ligne | Aucune. Workflow Hostinger manuel, à lancer après validation. Le site bloque l'indexation tant qu'il n'est pas validé |

**À faire de votre côté : `docs/mise-en-route.md`.**

## Démarrer

```bash
npm install
npm run catalog   # Excel -> data/catalog.json + index publics
npm run images    # photos originales -> WebP (public/media)
npm run dev       # http://localhost:3000
```

Copiez `.env.example` en `.env.local` : le site se branche sur le projet Supabase (l'adresse et la clé « publishable » sont publiques par nature). Sans ces deux valeurs, il tourne en **mode démonstration** : commandes et comptes simulés dans le navigateur, rien n'est envoyé.

## Tester

```bash
NEXT_PUBLIC_SUPABASE_URL= NEXT_PUBLIC_SUPABASE_ANON_KEY= npm run build   # build en mode démonstration
python3 tests/serve.py 4173 &         # sert out/ (ajouter « /aurasite » pour simuler le sous-dossier du site de test)
npm run test:e2e                      # 51 parcours client complets (démonstration)
npm run test:cliquable                # tout ce qui a l'air cliquable l'est : rien de recouvert, aucun faux bouton, aucun bouton sans effet
npm run test:parcours                 # tous les liens, tous les boutons, 10 appareils, retour arrière (5 minutes)
npm run test:sql                      # 261 assertions : schéma, sécurité, commandes, e-mails, scénarios, fusion du catalogue (PostgreSQL 16 local)
npm run test:emails                   # 40 vérifications des modèles d'e-mail (ajouter un dossier pour obtenir les aperçus HTML)
AURA_SLOW_MS=900 python3 tests/serve.py 4175 &   # même site sur une connexion lente : BASE=http://localhost:4175 npm run test:e2e

npm run build                         # build branché sur la vraie base (.env.local)
npm run test:supabase                 # 14 essais boutique sur la vraie base (TEST_EMAIL, TEST_PASSWORD)
npm run test:admin                    # 15 étapes boutique + administration (CLIENT_EMAIL, CLIENT_PASSWORD, STAFF_EMAIL, STAFF_PASSWORD)
```

Les deux dernières suites écrivent dans la vraie base : elles demandent des comptes d'essai et laissent des commandes à supprimer ensuite.

## Organisation

```
data/source/        fichier Excel d'origine (privé, non versionné : à déposer à la main)
data/private/       données fournisseurs (privé, non versionné)
data/catalog.json   catalogue public normalisé
scripts/            build_catalog.py, build_images.mjs, build_seed.py
src/app/            pages (Next.js App Router, export statique)
src/components/     interface (en-tête, cartes produit, panier, compte…)
src/lib/backend/    accès aux données : supabase.ts (réel) / local.ts (démonstration)
supabase/           migrations, seed, tests SQL, fonction d'envoi d'e-mails
.github/workflows/   contrôle qualité, base Supabase, site de test (automatiques), mise en ligne Hostinger (à la demande)
docs/               audit des données, architecture, base de données, mise en route, stratégie e-mails, journal
tests/              tests de bout en bout
```

Documentation : [architecture](docs/architecture.md) · [base de données](docs/base-de-donnees.md) · [audit des données](docs/audit-donnees.md) · [journal de travail](docs/journal.md)
