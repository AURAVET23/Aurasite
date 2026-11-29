# AURA PET SHOP — animalerie en ligne (Tunisie)

Boutique e-commerce pour chats et chiens, associée à AURA Clinique Vétérinaire Hammamet.
Site statique Next.js (hébergeable sur Hostinger) + Supabase (base, comptes, commandes).

## État au 29/11/2026

| Élément | État |
|---|---|
| Catalogue (386 fiches, 1 175 variantes) | Normalisé depuis le fichier Excel (369 fiches, dont 17 scindées croquettes / humide), audité (`docs/audit-donnees.md`) |
| Photos | 1 104 photos sur 1 111 optimisées ; 57 variantes sans photo chez le fournisseur |
| Site | Accueil, rayons + filtres, fiches produit, recherche, panier, commande, suivi, compte client, promotions, comparateur, avis vérifiés, alerte de retour en stock, guides, pages d'information |
| Administration (`/admin/`) | Tableau de bord, commandes, produits et prix, codes promo, clients, avis, e-mails, réglages. Les changements de prix et de disponibilité sont visibles sur la boutique sans reconstruire le site |
| Base Supabase | **Appliquée au projet AURAVET23** : 13 migrations, référentiels, 386 fiches, 1 175 variantes, fournisseurs, fonction d'envoi d'e-mails. Sécurité (RLS) active sur toutes les tables |
| E-mails automatiques | Suivi de commande et retour en stock : préparés et testés ; l'envoi attend les identifiants de la boîte de la boutique |
| Tests | 35 tests en mode démonstration, 14 essais boutique et 15 étapes d'administration sur la vraie base, 153 assertions SQL, 14 modèles d'e-mail : tous au vert |
| Design | Fichier Figma : design system (couleurs, textes, 15 composants, photothèque), écrans accueil ordinateur et mobile, rayon, fiche produit, commande, comparatif concurrents |
| Site de test | Construit automatiquement par GitHub à chaque modification ; publication sur GitHub Pages à activer une fois (`docs/mise-en-route.md`) |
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
npm run test:e2e                      # 35 tests : parcours client complet (démonstration)
npm run test:sql                      # 153 assertions : schéma, sécurité, commandes, e-mails (PostgreSQL 16 local)
npm run test:emails                   # 14 modèles d'e-mail (ajouter un dossier pour obtenir les aperçus HTML)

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
.github/workflows/   site de test (automatique) et mise en ligne Hostinger (manuelle)
docs/               audit des données, architecture, base de données, journal
tests/              tests de bout en bout
```

Documentation : [architecture](docs/architecture.md) · [base de données](docs/base-de-donnees.md) · [audit des données](docs/audit-donnees.md) · [journal de travail](docs/journal.md)
