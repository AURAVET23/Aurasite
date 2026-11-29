# AURA PET SHOP — animalerie en ligne (Tunisie)

Boutique e-commerce pour chats et chiens, associée à AURA Clinique Vétérinaire Hammamet.
Site statique Next.js (hébergeable sur Hostinger) + Supabase (base, comptes, commandes).

## État au 29/11/2026

| Élément | État |
|---|---|
| Catalogue (386 fiches, 1 175 variantes) | Normalisé depuis le fichier Excel (369 fiches, dont 17 scindées croquettes / humide), audité (`docs/audit-donnees.md`) |
| Photos | 1 104 photos sur 1 111 optimisées ; 57 variantes sans photo chez le fournisseur |
| Site | Accueil, rayons + filtres, fiches produit, recherche, panier, commande, suivi, compte client, guides, pages d'information |
| Base Supabase | Migrations, sécurité (RLS), fonctions, import : validés en local (85 assertions). **Pas encore appliqués au projet distant** |
| Tests | 30 tests de bout en bout (Playwright) + 85 assertions SQL, tous au vert en local |
| Design | Fichier Figma : design system, page d'accueil en calques éditables, comparatif concurrents |
| Déploiement | Aucun. Le site n'est pas en ligne et bloque l'indexation tant qu'il n'est pas validé |

## Démarrer

```bash
npm install
npm run catalog   # Excel -> data/catalog.json + index publics
npm run images    # photos originales -> WebP (public/media)
npm run dev       # http://localhost:3000
```

Sans clés Supabase (`.env.local`, voir `.env.example`), le site tourne en **mode démonstration** : commandes et comptes sont simulés dans le navigateur, rien n'est envoyé.

## Tester

```bash
npm run build && python3 tests/serve.py 4173 &
npm run test:e2e                      # parcours client complet
bash supabase/tests/run_local.sh      # schéma + sécurité + commandes (PostgreSQL 16 local)
```

## Organisation

```
data/source/        fichier Excel d'origine (privé, non versionné : à déposer à la main)
data/private/       données fournisseurs (privé, non versionné)
data/catalog.json   catalogue public normalisé
scripts/            build_catalog.py, build_images.mjs, build_seed.py
src/app/            pages (Next.js App Router, export statique)
src/components/     interface (en-tête, cartes produit, panier, compte…)
src/lib/backend/    accès aux données : supabase.ts (réel) / local.ts (démonstration)
supabase/           migrations, seed, tests SQL
docs/               audit des données, architecture, base de données, journal
tests/              tests de bout en bout
```

Documentation : [architecture](docs/architecture.md) · [base de données](docs/base-de-donnees.md) · [audit des données](docs/audit-donnees.md) · [journal de travail](docs/journal.md)
