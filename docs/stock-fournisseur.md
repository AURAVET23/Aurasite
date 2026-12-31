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

Un passage lit 80 articles, un par un, avec une pause entre deux lectures (un peu plus d'une minute). Le temps laissé entre deux passages se choisit dans l'administration, page **Réglages** :

| Relire tous les articles | Délai entre deux passages | Lectures par jour chez le fournisseur |
|---|---|---|
| Toutes les heures | 2 minutes | 57 600 |
| Toutes les 6 heures | 12 minutes | 9 600 |
| Toutes les 12 heures | 24 minutes | 4 800 |
| **Une fois par jour** (réglage actuel) | 48 minutes | 2 400 |
| Une fois par semaine | 5 heures 36 | 340 |

**Une fois par jour suffit.** Le 30/12, au rythme d'une heure, 40 640 lectures ont trouvé 6 changements en tout. Et quand une vraie commande arrive, ses articles sont relus dans les deux minutes, quel que soit le rythme (sauf pendant une pause) : l'équipe appelle le client avec le stock du moment. Une commande de plusieurs articles ne demande qu'un seul petit passage ; si le site du fournisseur ne répond pas, la boutique attend une demi-heure avant de réessayer.

Le relevé ne se cache pas et ne cherche pas à contourner une limite : si le fournisseur demande de ralentir ou d'arrêter, on ralentit ou on arrête.

Les 45 articles de l'autre fournisseur (sans site de commande) ne sont pas suivis. Réglages dans la base : `supplier_stock.min_interval_seconds` (le rythme), `supplier_stock.batch_size` (la taille d'un passage) ; la tâche planifiée `aura-supplier-stock` se réveille toutes les 2 minutes et ne fait rien tant que ce n'est pas l'heure.

Historique : un tour en 5 heures à la mise en service, puis 2 heures, puis 1 heure le 29/12 à la demande du propriétaire. Mis en pause par l'équipe le 30/12, par prudence envers le site du fournisseur. Rythme ramené à une fois par jour le 31/12, puis relevé remis en marche le soir même à la demande du propriétaire.

## Une base qui reste légère

La boutique utilise l'offre gratuite de Supabase (500 Mo). Le relevé n'écrit donc rien qui s'accumule :

- ses mesures (heure de lecture, quantité) remplacent la valeur précédente et n'entrent pas dans le journal des modifications ;
- seuls les vrais changements de disponibilité sont journalisés ;
- un ménage tourne chaque nuit (`private.housekeeping`) : historique des tâches planifiées de plus de 2 jours, passages du relevé de plus de 14 jours, journal de plus d'un an.

## Règles de prudence

- **Ce que le relevé ne touche jamais** : un article que l'équipe a mis à la main « En stock (AURA) », et un article qu'elle a mis « Temporairement indisponible » ou « N'est plus commercialisé ». Pour bloquer un article quel que soit le stock du fournisseur : « Temporairement indisponible ».
- **Une lecture ratée ne change rien** : site en panne, page modifiée, réponse vide ou incohérente. Un article n'est jamais mis en rupture sur un doute.
- **Une fiche abîmée ou supprimée** chez le fournisseur ne bloque plus un passage : elle est notée en échec, les autres articles sont lus.
- **Garde-fou** : si plus de 60 % des articles d'un passage qui étaient disponibles sont lus à zéro d'un coup (et qu'il y en a au moins 10), le passage est mis de côté et rien n'est changé. L'administration l'affiche.
- **Quantité** : le client ne peut pas commander plus que la quantité relevée. Entre deux relevés, elle peut avoir changé : la disponibilité reste confirmée par téléphone avant l'envoi.

## Nouveaux articles du fournisseur

Une fois par jour, la boutique parcourt aussi le catalogue du fournisseur, du plus récent au plus ancien, et range les articles qu'elle n'a pas dans une liste privée. **Rien n'entre dans la boutique sans l'accord du propriétaire** : son catalogue contient aussi des présentoirs de magasin et des lots pour revendeurs.

- Administration, page **Nouveautés fournisseur** : photo, nom, code-barres, prix public, prix d'achat, marge, quantité chez lui. Boutons « Je le veux » et « Écarter » ; une recherche (« présentoir ») permet d'écarter tout un groupe d'un coup.
- Un article retenu n'apparaît pas tout de suite sur le site : sa fiche (rayon, photo, description) est créée à la mise à jour suivante du catalogue.
- Le **prix d'achat** reste dans une table privée, lisible par l'équipe seulement. Il n'est jamais publié.
- Le parcours avance par tranches de 6 pages toutes les 10 minutes ; il lit au plus 25 fiches nouvelles par tranche.

## Dans l'administration

Page **Réglages**, rubrique « Stock du fournisseur » : articles suivis, disponibles, en rupture, date du dernier relevé, nombre de lectures depuis 24 heures, lectures en échec, passage mis de côté, le choix du **rythme** (avec le nombre de lectures par jour qu'il représente) et le bouton **Mettre le relevé en pause / Activer le relevé**.

La pause arrête le relevé du stock, pas la recherche quotidienne des nouveaux articles (une centaine de lectures) : celle-ci a son propre bouton, page **Nouveautés fournisseur**.

La même rubrique liste le stock **article par article** : recherche par nom ou par référence AURA, filtre « En stock » / « En rupture », quantité et heure du dernier relevé, et un lien vers la fiche du fournisseur pour le chiffre de l'instant.

## Côté technique

- Fonction Edge `supabase/functions/sync-supplier-stock/` (`core.ts` : lecture ; `index.ts` : appel de la base). Aucun secret propre.
- Base : migrations `20261229110000_stock_fournisseur.sql` et `20261231092000_releve_doux.sql` (voir `docs/base-de-donnees.md`).
- La réponse de la fonction, ouverte avec la clé publique du projet, ne donne que des nombres ; le détail d'une erreur reste dans la base.
- Tests : `npm run test:stock` (faux site, pannes simulées) et `supabase/tests/95_stock_fournisseur.test.sql`.
- Ni le nom ni l'adresse du fournisseur ne figurent dans ce dépôt public : ils sont lus dans les tables privées.

## Vérification faite avec le propriétaire

La quantité lue est celle que le site renvoie à tout visiteur. Le propriétaire l'a comparée, sur six articles, à celle que montre son compte connecté : ce sont les mêmes.

## Essai du 31/12

Relevé activé avec l'accord du propriétaire, un seul passage, puis remis en pause : 80 articles lus sur 80 en 70 secondes, aucune erreur, aucun changement de quantité depuis la veille.

## Reste à faire par le propriétaire

1. Choisir le rythme et réactiver le relevé (page Réglages). Tant qu'il est en pause, les disponibilités affichées sont celles du dernier relevé.
2. Prévenir le fournisseur que la boutique consulte son site, et à quel rythme. S'il préfère envoyer un fichier de stock, le relevé peut être remplacé par un import.
