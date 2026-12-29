# Stock du fournisseur : relevé automatique

Demande du propriétaire (29/12) : que la disponibilité de nos produits suive toute seule le stock du fournisseur.

## Ce que fait le relevé

Le site de commande du fournisseur indique, pour chaque article, la quantité qu'il peut livrer : c'est le nombre qui bloque le bouton « + » de son panier. La boutique lit ce nombre comme le fait sa propre page, **sans compte, sans mot de passe et sans rien mettre dans un panier**.

| Chez le fournisseur | Sur la boutique | Commandable |
|---|---|---|
| Quantité supérieure à zéro | « En stock », quantité plafonnée à ce nombre | Oui |
| Zéro | « En rupture » | Non (le client peut demander à être prévenu) |

La boutique n'a pas de stock propre : le stock affiché au client est celui du fournisseur. Le client ne lit jamais « sur commande » ni le mot « fournisseur » (décision du propriétaire, 29/12/2026).

## Rythme

Toutes les 5 minutes, 90 articles sont relevés, avec une pause entre deux lectures (un passage dure un peu plus d'une minute). Les 2 218 articles suivis sont ainsi relus en 2 heures environ. Les 45 articles de l'autre fournisseur (sans site de commande) ne sont pas suivis.

Le nombre d'articles par passage se règle dans la base (`supplier_stock.batch_size`). Il était de 40 à la mise en service (un tour en 5 heures) ; le propriétaire a demandé d'accélérer le 29/12. Au-delà de 100 articles par passage, il faudrait aussi rapprocher les passages : c'est plus de visites sur le site du fournisseur.

## Règles de prudence

- **Ce que le relevé ne touche jamais** : un article que l'équipe a mis à la main « En stock (AURA) », et un article qu'elle a mis « Temporairement indisponible » ou « N'est plus commercialisé ». Pour bloquer un article quel que soit le stock du fournisseur : « Temporairement indisponible ».
- **Une lecture ratée ne change rien** : site en panne, page modifiée, réponse vide ou incohérente. Un article n'est jamais mis en rupture sur un doute.
- **Garde-fou** : si plus de 90 % d'un lot passe à zéro d'un coup, le lot est mis de côté et rien n'est changé. L'administration l'affiche.
- **Quantité** : le client ne peut pas commander plus que la quantité relevée. Le relevé a au plus quelques heures : la disponibilité reste confirmée par téléphone avant l'envoi.

## Dans l'administration

Page **Réglages**, rubrique « Stock du fournisseur » : articles suivis, disponibles, en rupture, date du dernier relevé, lectures en échec, lot mis de côté, et le bouton **Mettre le relevé en pause / Activer le relevé**.

La même rubrique liste le stock **article par article** : recherche par nom ou par référence AURA, filtre « En stock » / « En rupture », quantité et heure du dernier relevé, et un lien vers la fiche du fournisseur pour le chiffre de l'instant.

## Côté technique

- Fonction Edge `supabase/functions/sync-supplier-stock/` (`core.ts` : lecture ; `index.ts` : appel de la base). Aucun secret propre.
- Base : migration `20261229110000_stock_fournisseur.sql` (voir `docs/base-de-donnees.md`).
- Tests : `npm run test:stock` (faux site, pannes simulées) et `supabase/tests/95_stock_fournisseur.test.sql`.
- Ni le nom ni l'adresse du fournisseur ne figurent dans ce dépôt public : ils sont lus dans les tables privées.

## Vérification faite avec le propriétaire

La quantité lue est celle que le site renvoie à tout visiteur. Le propriétaire l'a comparée, sur six articles, à celle que montre son compte connecté : ce sont les mêmes.

## Reste à faire par le propriétaire

Prévenir le fournisseur que la boutique consulte son site à ce rythme. S'il préfère envoyer un fichier de stock, le relevé peut être remplacé par un import.
