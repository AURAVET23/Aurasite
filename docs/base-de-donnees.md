# Base de données Supabase

Fichiers : `supabase/migrations/` (28 fichiers, à appliquer dans l'ordre), `supabase/seed/` (référentiels + catalogue), `supabase/functions/send-emails/` (envoi des e-mails), `supabase/tests/` (validation locale).

## État du projet Supabase AURAVET23 (29/11/2026)

Tout est appliqué : 13 migrations, `000_reference.sql`, `001_catalogue.sql`, `002_fournisseurs.private.sql`, la fonction Edge `send-emails` et les extensions `pg_net` et `pg_cron` (relance des e-mails toutes les 10 minutes). Chaque fichier a été vérifié par empreinte MD5 avant exécution. Le contrôle de sécurité Supabase ne signale aucune erreur ; les avertissements restants concernent les fonctions volontairement publiques (devis, commande, suivi, infolettre).

La table `supabase_migrations.schema_migrations` n'existe pas sur ce projet : si vous utilisez un jour la CLI `supabase db push`, marquez d'abord ces 13 migrations comme appliquées (`supabase migration repair --status applied <version>`).

### Devenir administrateur de la boutique
Créez votre compte sur le site, confirmez l'e-mail, puis exécutez dans l'éditeur SQL de Supabase :

```sql
insert into public.staff (user_id, role)
select id, 'admin' from auth.users where email = 'votre-adresse@exemple.tn';
```

### Réglages à faire dans le tableau de bord Supabase (non accessibles par script)
- **Authentication → URL Configuration** : indiquer l'adresse du site (Site URL) et l'ajouter aux « Redirect URLs », sinon les liens de confirmation et de réinitialisation pointent vers `localhost`.
- **Authentication → Emails → SMTP** : le service d'e-mail intégré est limité à quelques messages par heure et réservé aux essais. Brancher une boîte d'envoi (par exemple une adresse Hostinger) avant l'ouverture.
- **Authentication → Emails → Templates** : coller les modèles français de `docs/emails-connexion/`.
- **Edge Functions → Secrets** : identifiants de la boîte d'envoi pour les e-mails de suivi de commande.

Le pas-à-pas complet est dans `docs/mise-en-route.md`.

### Fusion de la base 2 (appliquée au vrai projet le 03/12)
Le projet réel contient toujours 386 fiches et 1 175 variantes. Pour y faire entrer la base 2, dans cet ordre :
1. migration `20261203090000_species_oiseaux_rongeurs.sql` (espèces « oiseau » et « rongeur » acceptées sur les fiches) — poussée toute seule par GitHub si les secrets sont saisis, sinon à exécuter dans l'éditeur SQL ;
2. `seed/001_catalogue.sql` (525 fiches, 2 301 variantes, 55 rubriques, images) ;
3. `seed/002_fournisseurs.private.sql` (fichier privé, à transmettre hors du dépôt, comme la première fois) ;
4. seulement ensuite, la mise en ligne du site : un site publié avant le seed proposerait des articles que la base ne connaît pas encore (commande refusée).

État au 03/12 (session 13) : `pickup.location` vaut « Clinique vétérinaire AURA, avenue Assad Ibn El Fourat (route touristique, en face du Radisson Blu), Hammamet, 7j/7 de 9h à 20h ». `vet_range.mention` garde la mention obligatoire « Nutrition vétérinaire – sous l’accompagnement d’AURA Clinique Vétérinaire Hammamet. ». 68 fiches ont perdu l'étiquette ou la phrase qui présentait la clinique comme vendeur ; 9 fiches nomment le retrait « à la clinique vétérinaire AURA » (prix, stock et identifiants inchangés). La fonction `send-emails` est en version 6. L'historique (journal d'audit, e-mails déjà en file) n'a pas été réécrit.

État au 03/12 (session 12) : le compte du propriétaire est inscrit dans `staff` avec le rôle `admin` (c'est le seul). `contact.phone`, `contact.address` et `pickup.location` sont renseignés (téléphone de la plaque de la clinique, adresse recoupée dans trois annuaires publics). La fonction `send-emails` est en version 4, avec le modèle `staff_notice`. Restent vides : `contact.whatsapp`, `notifications.staff_email`, `site.url`.

État au 03/12 (session 11) : 18 migrations enregistrées. Les deux dernières (`20261204090000_contact_annulation`, `20261204100000_admin_equipe_recherches_journal`) ont été appliquées et contrôlées : 7 fonctions nouvelles présentes, table `contact_messages` fermée aux visiteurs (dépôt par fonction seulement), commande de test AP-261202-0001 intacte, extension temporaire supprimée. À faire côté propriétaire : aucun compte n'est encore inscrit dans la table `staff` (le premier administrateur se crée une fois son compte ouvert), l'adresse e-mail de l'équipe (`notifications.staff_email`) n'est pas réglée, et la protection contre les mots de passe compromis se coche dans le tableau de bord Supabase.

État au 03/12 (session 8, fin) : **les trois étapes sont appliquées au vrai projet.** 16 migrations enregistrées, 525 fiches, 2 301 variantes, 55 rubriques, 2 301 liens fournisseur. Contrôles : les 1 175 variantes déjà en service ont gardé identifiant, prix et disponibilité ; la base et le site ont les mêmes 2 301 SKU aux mêmes prix ; un devis serveur sur un article nouveau répond ; l'extension et la fonction temporaires utilisées pour le chargement sont supprimées.

Ce que le seed fait et ne fait pas sur une base déjà en service (vérifié en local sur une copie de l'état actuel, deux passages) :
les 1 175 variantes et les 386 fiches existantes gardent leur identifiant, leur adresse, leur libellé, leur code-barres, leur **prix**,
leur prix barré, leur disponibilité, leur stock et leur statut ; 139 fiches et 1 126 variantes sont créées (« sur commande ») ;
le texte « choix disponibles » de 106 fiches est complété. Un second passage ne modifie plus rien.

### Administration et e-mails (ajouts du 30/11)
| Élément | Rôle |
|---|---|
| `catalog_live()` | Prix, prix barrés et disponibilités relus par le site sans le reconstruire |
| `product_reviews(ref)` | Avis publiés d'un produit (auteur abrégé « Prénom N. ») |
| `admin_dashboard()`, `admin_customers()` | Tableau de bord et liste des clients, réservés à l'équipe |
| `set_setting(clé, valeur)` | Modification d'un réglage par un administrateur (valeur vide = JSON `null`) |
| `email_outbox` | File d'attente des e-mails de suivi : privée, lisible par l'équipe |
| `send_test_email()` | E-mail d'essai vers l'adresse de l'équipe |
| `email_claim()`, `email_mark()` | Réservées à la fonction Edge (clé secrète) |
| Réglages `notifications.staff_email`, `site.url` | Adresse de l'équipe et adresse du site, saisies dans l'administration |
| Réglages `emails.endpoint`, `emails.endpoint_key` | Adresse de la fonction d'envoi et clé publique du projet : déjà renseignés sur AURAVET23 |

Un e-mail est déposé quand une commande est reçue, confirmée, en attente de réapprovisionnement, prête à retirer,
expédiée, livrée ou annulée (si le client a donné une adresse), à chaque nouvelle commande pour l'équipe, et au retour
en stock pour les personnes qui l'ont demandé. Les commandes marquées « essai » n'en déclenchent pas. Un message non
envoyé dans les 12 heures est abandonné. Les identifiants de messagerie sont des secrets de la fonction Edge
(`MAIL_FROM`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`) : voir `mise-en-route.md`.

Pour redéployer la fonction après une modification : `supabase functions deploy send-emails --no-verify-jwt`
(la fonction vérifie elle-même la clé du projet ; elle ne prend aucun paramètre).

### Vérification de l'adresse, scénarios et campagnes (ajouts du 1er et du 2/12)
| Élément | Rôle |
|---|---|
| `email_outbox.category` | `transactional` (suivi, vérification) ou `marketing` (offres) : deux familles, deux services d'envoi |
| `email_contacts` | Une ligne par adresse : jeton de désabonnement, date du dernier e-mail d'offres (plafond de 72 h) |
| `email_campaigns` | Campagnes ponctuelles : brouillon, essai, envoi ; publics `all`, `chat`, `chien`, `clients`, `prospects` |
| `subscribe_newsletter()`, `confirm_newsletter()` | Infolettre à double confirmation |
| `unsubscribe_email()`, `resubscribe_email()` | Désabonnement en un clic par jeton, sans connexion |
| `run_email_automations()` | Passage horaire (9 h – 20 h, heure de Tunis) : bienvenue, panier, réassort, avis, baisse de prix, retour, anniversaire |
| `send_campaign_test()`, `send_campaign()`, `campaign_audience_count()` | Campagnes, réservées à l'équipe |
| `email_results(jours)` | Envoyés, échecs, destinataires ayant commandé dans les 7 jours, désabonnements — réservé à l'équipe |
| Réglages `emails.scenario.*`, `emails.*_days`, `emails.*_hours`, `emails.*_promo_code` | Interrupteurs, délais et codes offerts des scénarios (tous éteints au départ) |

La fonction Edge `send-emails` répond à trois appels : la file d'attente (toutes les 10 minutes), le hook
« Send Email » de Supabase Auth (signature vérifiée, secret `SEND_EMAIL_HOOK_SECRET`) et le lien de désabonnement
des messageries (`?desabonner=<jeton>`). Secrets : `MAIL_FROM`, `MAIL_REPLY_TO`, `CLOUDFLARE_ACCOUNT_ID`,
`CLOUDFLARE_API_TOKEN` (e-mails de service), `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` (offres, et tout le
reste si Cloudflare n'est pas branché). Détail des règles : `strategie-emails.md`.

Les migrations et la fonction sont désormais poussées par GitHub (`.github/workflows/base-supabase.yml`) dès que
les secrets `SUPABASE_ACCESS_TOKEN` et `SUPABASE_DB_PASSWORD` sont saisis. Les données fournisseurs (coûts) ne sont
pas dans le dépôt public : les tests créent leur propre ligne d'essai.

### Protections contre les abus (ajout du 29/12, appliqué au vrai projet)
Migration `20261229090000_protections.sql`. Rien n'y modifie une commande existante.
- **Numéro de commande** : `AP-AAMMJJ-XXXXXX`, six caractères tirés au hasard (alphabet sans 0, 1, I ni O), à la place du compteur. Les commandes antérieures gardent leur numéro.
- **Suivi « numéro + téléphone »** : dix essais manqués par heure, par téléphone et par connexion ; ensuite refus pendant une heure. Le lien de suivi et le compte client ne sont pas concernés.
- **Commandes de visiteurs** (déclencheur `orders_guard`) : pas d'adresse de site dans le prénom, le nom, la ville ou l'adresse ; 3 commandes par heure et par adresse e-mail ; 30 par heure et par connexion ; au-delà de 60 commandes par heure, la commande est gardée mais marquée `needs_review` (« À vérifier » dans l'administration) et n'envoie aucun e-mail automatique à la réception. L'équipe n'est pas limitée.
- **Alertes « retour en stock » des visiteurs** (déclencheur `stock_alerts_guard`) : pas de doublon, 20 alertes en attente par adresse ou numéro, 200 par article, 30 par heure et par connexion.
- **Contact** : 10 messages par heure et par connexion pour un visiteur ; 20 messages par jour pour un client connecté ; l'e-mail à l'équipe s'arrête au-delà de 10 messages en un quart d'heure (les messages restent dans l'administration).
- **Connexion du visiteur** : seule une empreinte (SHA-256) de l'adresse transmise par l'API est gardée, dans `private.rate_events`, vidée au bout d'un jour.
- **Réglages** : tous ces plafonds se changent dans `public.settings` (clés `orders.max_per_email_per_hour`, `orders.max_per_ip_per_hour`, `orders.review_above_per_hour`, `tracking.max_failures_per_hour`, `stock_alerts.*`, `contact.max_*`).

### Frais de livraison (ajout du 29/12, appliqué au vrai projet)
Migration `20261229100000_livraison.sql` et seed `003_classes_expedition.sql` (généré depuis `data/shipping-classes.json`).
- **Grille** (`shipping_rates`) : 9 DT jusqu'à 5 kg ; 10,700 DT de 5 à 20 kg et 16,050 DT de 20 à 50 kg (tarifs provisoires, repris du tarif public d'un transporteur tunisien) ; au-delà, frais à confirmer.
- **Classe d'expédition** : `categories.shipping_class` et, pour les exceptions, `products.shipping_class` (`standard`, `bulky` ou NULL). Un article SANS poids d'un rayon `standard` compte pour 0 g et ne bloque plus le calcul ; aucun poids n'est inventé, `weight_g` reste NULL. Sans classe, ou `bulky` : frais à confirmer, comme avant.
- **Poids de la commande** : `total_weight_g` n'est renseigné que si tous les articles sont pesés.
- **Livraison offerte** : seulement quand un tarif de la grille s'applique (règle identique dans la base, le panier et l'écran Réglages).
- Le classement est une proposition à valider par le propriétaire : `docs/livraison-classement.md`.

### Stock du fournisseur (ajout du 29/12)
Migration `20261229110000_stock_fournisseur.sql`, fonction Edge `sync-supplier-stock`. Mode d'emploi : `docs/stock-fournisseur.md`.
- **Colonnes** : `suppliers.stock_sync` (fournisseur suivi), `variant_suppliers.stock_seen_qty / stock_checked_at / stock_tried_at / stock_error / stock_fail_count` (privées), `product_variants.max_order_qty` (plafond par commande).
- **Relevé** : `pg_cron` réveille la fonction Edge toutes les 2 minutes ; elle demande un lot (`supplier_stock_claim`), lit les quantités sur le site du fournisseur, rend son compte rendu (`supplier_stock_report`). Ces deux fonctions sont réservées à `service_role`. Le rythme est imposé par la base (`supplier_stock.min_interval_seconds`).
- **Règle** : quantité > 0 → `supplier` (affiché « En stock ») avec plafond ; 0 → `out_of_stock` (« En rupture »). Seuls `on_order`, `supplier` et `out_of_stock` sont suivis : le stock AURA et les décisions de l'équipe (`unavailable`, `discontinued`) ne sont jamais modifiés.
- **Prudence** : une lecture en erreur ne change rien ; un passage où plus de 60 % des articles vus disponibles seraient lus à zéro d'un coup est mis de côté (`suspect`) ; journal dans `private.supplier_stock_runs`.
- **Panier** : `compute_cart` refuse une quantité supérieure au plafond (`insufficient_stock`) ; `catalog_live` publie le plafond en 5e position.
- **Alerte « prévenez-moi »** : elle part aussi quand une rupture prend fin (titre « De nouveau disponible » ; « De retour en stock » reste réservé au stock AURA).
- **Réglages** : `supplier_stock.enabled` (false par défaut), `batch_size`, `min_interval_seconds`, `max_off_share_percent`, `endpoint`.

### Base légère (ajout du 29/12)
Migration `20261229120000_base_legere_releve_une_heure.sql`.
- `private.audit_row()` ignore les colonnes de mesure du relevé (`stock_*`, `max_order_qty`) : elles ajoutaient près de 20 000 lignes par jour au journal.
- `private.housekeeping()`, chaque nuit à 3 h 17 (tâche `aura-menage`) : lignes de mesure restantes, journal de plus d'un an, passages du relevé de plus de 14 jours, historique `cron.job_run_details` de plus de 2 jours.
- Relevé : 80 articles par passage ; la tâche `aura-supplier-stock` se réveille toutes les 2 minutes et respecte `supplier_stock.min_interval_seconds`.

### Nouveaux articles du fournisseur (ajout du 29/12)
Migration `20261229130000_nouveautes_fournisseur.sql` ; la fonction Edge `sync-supplier-stock` appelée avec `?catalogue=1`.
- `supplier_candidates` (privée, lecture équipe seulement ; porte le prix d'achat) : articles du fournisseur absents de la boutique, état `new` / `wanted` / `ignored` / `added`.
- `supplier_catalog_claim` / `supplier_catalog_report` (réservées à `service_role`) : un parcours complet par jour, par tranches ; les articles déjà en boutique ou déjà proposés ne sont pas relus.
- `admin_decide_candidate` : oui ou non de l'équipe. Aucune fiche n'est créée automatiquement.
- Réglage `supplier_catalog.enabled` (false par défaut) ; tâche planifiée `aura-supplier-catalog`.

### Droits de l'équipe (ajout du 30/12)
Migration `20261230090000_roles_equipe.sql`. Trois fonctions disent qui est connecté : `is_staff()` (tout membre actif), `is_manager()` (gestionnaire ou administrateur), `is_admin()`.

| Rôle affiché | Valeur | Peut |
|---|---|---|
| Employé | `support` | commandes (état, frais de livraison, coordonnées, suivi), préparation, messages |
| Gestionnaire | `manager` | en plus : produits, prix, disponibilités, codes promo, avis, clients, tableau de bord, recherches ; ne supprime rien |
| Administrateur | `admin` | tout : aussi réglages, tarifs de livraison, prix d'achat, fournisseurs, e-mails, campagnes, journal, équipe |

Toute nouvelle table ou fonction de l'administration doit choisir l'un de ces trois niveaux ; `is_staff()` ouvre aux employés.

### Revue de code du 31/12 (quatre migrations)

**`20261231090000_commandes_fiables.sql`** — une seule commande par achat.
- `create_order` garde l'empreinte de la demande (`orders.request_hash`). La même clé (`idempotency_key`) renvoyée après une coupure rend la commande déjà enregistrée, avec `already_created` ; `changed` signale que le client avait corrigé quelque chose entre-temps. Deux envois simultanés de la même clé s'attendent.
- `expected_total_millimes` (facultatif) : le total vu par le client. S'il a changé, refus `total_changed` avec le nouveau montant, avant tout enregistrement.
- Un code « livraison offerte » accepté vaut pour tous les colis, volumineux compris ; `set_order_shipping` refuse d'ajouter des frais à une telle commande (`free_shipping_code`). Conseil : donner à ces codes un montant minimum d'achat.
- Commandes de test : administrateurs seulement (`set_order_test`, ou `is_test` dans `create_order`).

**`20261231091000_protections_formulaires.sql`**
- Infolettre : 10 demandes par heure et par connexion, 20 par heure et 60 par jour pour tout le site (`newsletter.max_*`). Seul le titulaire de l'adresse annule un désabonnement, en cliquant le lien reçu ou depuis son compte. La case « offres » du compte et l'infolettre disent toujours la même chose.
- Recherches : écrites par `log_search` seulement (120 par heure et par connexion, 600 pour le site), effacées après 90 jours.
- Tailles maximales sur profils, adresses, animaux et paniers ; au plus 30 adresses, 30 animaux, 500 favoris et 100 rappels par compte (`too_many_items`) ; 100 alertes de stock en attente, toujours vers l'adresse du compte.
- E-mails : six essais espacés de 10, 20, 30… minutes ; un envoi interrompu est repris 10 minutes plus tard (`private.email_ready`).
- Un avis garde le nom affiché au moment où il a été écrit ; l'alerte « de nouveau disponible » attend que la fiche soit publiée.

**`20261231092000_releve_doux.sql`** — voir `docs/stock-fournisseur.md`.

**`20261231093000_administration.sql`**
- `admin_dashboard` : jours à l'heure de Tunis, inscrits confirmés et toujours abonnés.
- `admin_customers(p_search, p_limit)` : recherche par mots, avec le nombre total (`total_count`).
- `campaign_audience_detail(p_audience)` : personnes joignables maintenant, et personnes déjà contactées il y a moins de 24 heures. `send_campaign` sans destinataire laisse la campagne en brouillon (`campaign_nobody`).

## Appliquer sur un autre projet Supabase

Dans l'éditeur SQL du projet, ou avec la CLI (`supabase db push`) :
1. toutes les migrations, dans l'ordre des noms ;
2. `seed/000_reference.sql` (24 gouvernorats, tarif de livraison, réglages) ;
3. `seed/001_catalogue.sql` (546 fiches, 2 388 variantes, images) ;
4. `seed/002_fournisseurs.private.sql` (fournisseurs et références : fichier privé, non versionné, généré par `scripts/build_seed.py`).
5. `seed/003_classes_expedition.sql` (classes d'expédition des rayons, généré depuis `data/shipping-classes.json` ; à rejouer après chaque changement de classement).

Les scripts sont idempotents : les relancer ne duplique rien. Ne jamais appliquer `tests/00_supabase_stub.sql` sur Supabase (il simule Supabase pour les tests locaux).

Pour régénérer le seed après une mise à jour de l'Excel : `npm run catalog && python3 scripts/build_seed.py`, puis `python3 scripts/check_stability.py` (compare au dernier commit : aucun SKU, libellé, code-barres, prix ni adresse déjà publiés ne doit avoir changé). `npm run catalog` s'arrête de lui-même, sans rien écrire, si un SKU ou une adresse déjà publiés change ou disparaît (`--force` pour passer outre, en connaissance de cause).

Le seed n'écrit le prix d'une variante qu'à sa création : rejoué, il ne touche ni aux prix ni aux disponibilités modifiés dans l'administration. Pour réaligner volontairement tous les prix sur l'Excel (nouveau tarif) : `python3 scripts/build_seed.py --realign-prices` — cette variante efface les prix saisis dans l'administration.

## Domaines

- **Catalogue** : `brands`, `categories`, `products`, `product_variants`, `product_images`, `product_relations`, `collections`, `banners`, `bundles`, `promo_codes`.
- **Privé (équipe uniquement)** : `suppliers`, `variant_suppliers`, `supplier_price_imports`, `supplier_price_changes`, `order_item_costs`, `audit_log`.
- **Clients** : `profiles`, `staff`, `addresses`, `pets`, `favorites`, `stock_alerts`, `reviews`, `notifications`, `push_subscriptions`, `newsletter_subscribers`, `carts`, `repeat_reminders`.
- **Commandes** : `governorates`, `shipping_rates`, `settings`, `orders`, `order_items`, `order_status_history`.
- **Fidélité et contenu** : `loyalty_transactions`, `articles`, `search_log`.

Montants en millimes (entiers). Téléphones stockés au format `+216XXXXXXXX`.

## Statuts

Disponibilité d'une variante : `in_stock` (stock AURA), `consignment`, `supplier`, `on_order`, puis non commandables : `unavailable`, `out_of_stock`, `discontinued`.

Commande : `new` → `pending_confirmation` → `confirmed` → `preparing` → (`awaiting_supplier`) → `ready_to_ship` → `shipped` → `delivered`, avec `refused`, `cancelled`, `returned`. Un retrait passe de `ready_to_ship` à `delivered` sans expédition.

## Sécurité (RLS active sur toutes les tables)

- Visiteur : lecture du catalogue publié, des gouvernorats, des tarifs, des réglages publics. Aucune lecture des commandes ni des données fournisseurs.
- Client connecté : ses propres profil, adresses, animaux, favoris, notifications, commandes (lecture seule).
- Création de commande uniquement par la fonction `create_order`. Avis réservés aux achats livrés, publiés après modération.
- Équipe : table `staff` (`admin`, `manager`, `support`). Pour créer le premier administrateur, insérer son `user_id` dans `staff` depuis l'éditeur SQL.

## Fonctions appelées par le site

| Fonction | Rôle |
|---|---|
| `quote_cart(p_items, p_delivery_method, p_governorate_id, p_promo_code)` | Devis : lignes au prix de la base, remise, livraison (ou « à confirmer »), total |
| `create_order(p_payload)` | Crée la commande. Clés : `items[{sku, quantity}]`, `first_name`, `last_name`, `phone`, `email`, `delivery_method`, `governorate_id`, `city`, `postal_code`, `address`, `notes`, `promo_code`, `idempotency_key`, `expected_total_millimes`. Renvoie `number`, `public_token`, totaux, `status`, `already_created`, `changed` |
| `get_order_tracking(p_number, p_token)` | Suivi par lien de confirmation |
| `get_order_tracking_by_phone(p_number, p_phone)` | Suivi par numéro de commande + téléphone |
| `set_order_status(p_order_id, p_status, p_note)` | Équipe : change le statut, historise, notifie le client |
| `search_products(p_query, p_limit)` | Recherche tolérante (texte, EAN, SKU) |

Erreurs métier : code SQL `P0001`, message en français, code dans `details` (`invalid_phone`, `missing_address`, `variant_not_found`, `invalid_quantity`, `promo_invalid`, `total_changed`, `too_many_orders`…).

## Valeurs laissées vides, à confirmer par AURA

Numéro WhatsApp (`contact.whatsapp`), adresse e-mail de l'équipe (`notifications.staff_email`), seuil de livraison offerte, tarifs au-delà de 5 kg, barème de fidélité (`loyalty.enabled = false`), coûts d'achat (`variant_suppliers.cost_millimes`).

## Validation

`bash supabase/tests/run_local.sh` : crée une base PostgreSQL 16 vide, applique migrations et seeds deux fois (idempotence), puis 686 assertions (13 fichiers) : comptages, fusion de la base 2 (adresses et SKU d'origine, numérotation, doublons, nouvelles espèces, rejeu du seed sans écraser prix ni disponibilité), accès anonyme, isolation entre clients, devis et frais de livraison, création et rejets de commande, double envoi, transitions de statut, avis, codes promo, limite anti-abus, recherche, alerte de retour en stock.

Non validé en local : tout ce qui dépend du vrai Supabase (Auth, e-mails, Storage, Realtime). À tester dès que le projet est accessible.
