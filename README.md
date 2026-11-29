# AURA PET SHOP — animalerie en ligne (Tunisie)

Boutique e-commerce pour chats et chiens, associée à AURA Clinique Vétérinaire Hammamet.
Site statique Next.js (hébergeable sur Hostinger) + Supabase (base, comptes, commandes).

## État au 29/11/2026

| Élément | État |
|---|---|
| Catalogue (386 fiches, 1 175 variantes) | Normalisé depuis le fichier Excel (369 fiches, dont 17 scindées croquettes / humide), audité (`docs/audit-donnees.md`) |
| Photos | 1 104 photos sur 1 111 optimisées ; 57 variantes sans photo chez le fournisseur |
| Site | Accueil, rayons + filtres, fiches produit, recherche, panier, commande, suivi, compte client, guides, pages d'information |
| Base Supabase | **Appliquée au projet AURAVET23** : 10 migrations, référentiels, 386 fiches, 1 175 variantes, fournisseurs. Sécurité (RLS) active sur toutes les tables |
| Tests | 31 tests en mode démonstration, 14 essais sur la vraie base, 85 assertions SQL : tous au vert |
| Design | Fichier Figma : design system, page d'accueil en calques éditables, comparatif concurrents |
| Déploiement | Aucun. Le site n'est pas en ligne et bloque l'indexation tant qu'il n'est pas validé |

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
npm run build && python3 tests/serve.py 4173 &
NEXT_PUBLIC_SUPABASE_URL= NEXT_PUBLIC_SUPABASE_ANON_KEY= npm run build   # build en mode démonstration
npm run test:e2e                      # parcours client complet (démonstration)
npm run test:supabase                 # essais sur la vraie base : crée des commandes « TEST AUTOMATIQUE » à supprimer ensuite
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
