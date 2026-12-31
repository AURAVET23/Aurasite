# Architecture technique

## Choix retenu : site statique Next.js + Supabase

| Critère | WordPress + WooCommerce | Shopify | **Next.js statique + Supabase** |
|---|---|---|---|
| Coût récurrent | Extensions payantes fréquentes | Abonnement + commissions | Aucun au démarrage (Hostinger existant, Supabase gratuit) |
| Performance mobile | Dépend du thème et des extensions | Bonne | Très bonne : pages HTML pré-générées |
| Sécurité | Surface d'attaque large (PHP, extensions) | Gérée | Pas de serveur applicatif ; données protégées par RLS |
| Design sur mesure | Limité par le thème | Limité par le thème | Total |
| Variantes, disponibilités « sur commande » | Extensions | Partiel | Modèle de données dédié |
| Risque pour le site de la clinique (même hébergement) | Partage PHP/MySQL | Aucun | Aucun : fichiers statiques dans un dossier séparé |
| Maintenance | Mises à jour constantes | Faible | Faible, mais demande un développeur pour les évolutions |

Le site de la clinique n'est jamais touché : AURA PET SHOP est un dossier de fichiers statiques indépendant, sur un sous-domaine ou un domaine propre.

## Fonctionnement

- **Build** : `next build` génère `out/` (HTML, CSS, JS, images). 546 fiches produit, 55 rubriques, 32 pages marque, guides, pages d'information.
- **Navigateurs** : essayé de bout en bout dans Safari 15.4 (iPhone 6s et suivants), Chrome 102 et Firefox 99, tous de 2022, et dans les versions actuelles. Le site est traduit pour eux à la construction (`browserslist`, `package.json`). Plus ancien, un navigateur ignore les styles rangés en couches (`@layer`) : la page s'affiche sans mise en forme. `scripts/apres_construction.mjs` passe après chaque build : il refuse un script illisible en iOS 15 et retire les annonces anticipées de fichiers, qui laissaient un iPhone sans boutons après une coupure de réseau. Il s'arrête s'il ne reconnaît plus ces annonces (après une mise à jour de Next.js, par exemple).
- **Catalogue** : lu dans `data/catalog.json` au build. Juste avant, `scripts/etat_du_moment.mjs` note les disponibilités de la base (lecture publique) : chaque rayon est construit avec ses articles en rupture déjà en fin de liste, et rien ne bouge sous les yeux du client à l'ouverture. Si la base ne répond pas, la construction continue sans elles. Sur chaque fiche, le navigateur relit prix et disponibilités dans Supabase : un changement fait dans l'administration est visible sans reconstruire le site.
- **Recherche** : index chargé à la demande (`/data/cards.json`), tolérant aux fautes, EAN et SKU reconnus. Aucun serveur de recherche à payer.
- **Panier, favoris, produits consultés** : stockés sur l'appareil ; les favoris sont synchronisés avec le compte.
- **Commande** : fonction SQL `create_order`. Les prix, frais de livraison et remises sont recalculés côté base : un prix modifié dans le navigateur est ignoré.
- **Comptes** : Supabase Auth (e-mail + mot de passe). La commande sans compte reste possible.
- **Défilement** : [Lenis](https://github.com/darkroomengineering/lenis) adoucit la molette et le pavé tactile, sur ordinateur seulement ; il est chargé une fois la page affichée. Au doigt, le défilement du téléphone est gardé tel quel ; en « animations réduites », rien n'est chargé. Tout passe par `src/lib/smooth-scroll.ts` : les animations liées au défilement (décor de l'accueil, bandeaux) y suivent la même horloge, et les volets (panier, menu, filtres) y immobilisent la page.
- **Changement de page** : une page n'est préparée que lorsqu'on s'apprête à l'ouvrir (souris arrêtée, doigt posé, focus) ; un filet corail en haut de l'écran montre l'attente sur un réseau lent (`src/components/ui/Link.tsx`, à utiliser pour tout lien interne).

## Règles métier codées

- Disponibilité : la boutique n'a pas de stock propre. Le stock du fournisseur est relevé automatiquement ; le client voit « En stock » ou « En rupture », jamais « sur commande » ni le mot « fournisseur » (décision du propriétaire, 29/12/2026).
- Livraison : 9 DT jusqu'à 5 kg ; au-delà, ou si un poids est inconnu, frais « à confirmer » (jamais devinés). Retrait à Hammamet gratuit.
- Nutrition vétérinaire : formulation imposée, à l'identique.
- Aucun faux avis, faux compteur, faux « best-seller » : les sélections s'appellent « Notre sélection ».
- Environnement de test : `robots.txt` et balise `noindex` bloquent Google tant que `NEXT_PUBLIC_NOINDEX` n'est pas `false`.

## Design system

Couleurs relevées sur le logo et les visuels de marque : corail `#E8705F` (actions d'achat), bleu nuit `#0F2A4D` (texte, confiance), crème `#FFF9F3`, pêche `#F9E4DA`, brume `#E8EDF5`. Titres en Manrope, textes et prix en Inter. Motif signature : l'« aura », disque pêche et croissant corail repris du logo. Jetons dans `src/app/globals.css`.

Le bouton principal est corail avec un texte bleu nuit (contraste 4,7:1) : le blanc sur ce corail ne passe pas le seuil d'accessibilité.

## Déploiement sur Hostinger (quand le site sera validé)

1. Créer un sous-domaine ou un domaine dédié, dossier distinct de celui de la clinique.
2. `npm run build`, puis envoyer le contenu de `out/` dans ce dossier (le fichier `.htaccess` fourni gère cache, sécurité et page 404).
3. Renseigner les variables de `.env.example` avant le build. Passer `NEXT_PUBLIC_NOINDEX=false` uniquement le jour du lancement.
