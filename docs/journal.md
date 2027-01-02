# Journal de travail

## 29/11/2026 — Session 1

### Réalisé et vérifié
- Lecture du cahier des charges (38 sections).
- Audit de la base Excel : structure saine, anomalies listées dans `audit-donnees.md`.
- Inventaire du Drive : les 1 107 photos référencées existent. 369 photos principales téléchargées, contrôlées à l'octet près, converties en WebP.
- Charte alignée sur le logo réel (corail `#E8705F`, pas l'orange `#F47A38` du cahier des charges) et sur les visuels « guides » existants ; mascottes extraites de ces visuels.
- Site : accueil, 43 rubriques avec filtres et tri, 369 fiches produit (variantes, prix au kilo, données structurées), 32 pages marque, nutrition vétérinaire, recherche tolérante, panier, commande, confirmation, suivi, compte client (commandes, animaux, adresses, notifications, profil), 5 guides, pages d'information, sitemap, robots, 404, manifeste d'application.
- Base : 9 migrations, RLS, fonctions, seed ; 85 assertions réussies sur PostgreSQL 16 local.
- 27 tests de bout en bout réussis (ordinateur et mobile).

### Décisions prises (réversibles)
- Architecture : Next.js statique + Supabase plutôt que WooCommerce (voir `architecture.md`).
- Prix affichés arrondis aux 5 millimes (écart ≤ 0,002 DT), prix source conservé.
- Frais de livraison « à confirmer » au-delà de 5 kg ou si le poids est inconnu.
- Gamme vétérinaire commandable en ligne, validée par la clinique avant préparation.
- Pas de pages Promotions, Nouveautés, Packs ni AURA Club tant qu'il n'y a pas de contenu réel.

### Problèmes rencontrés
- Projet Supabase `kejuzvithfgkvuhxguon` inaccessible depuis le connecteur (autre organisation).
- Dépôt GitHub `AURAVET23/Aurasite` : lecture possible, envoi refusé (application Claude non installée sur le compte) ; dépôt public alors que le projet contient des données fournisseurs.
- animalzone.tn, Unsplash et Pexels bloqués par le réseau de l'environnement : benchmark du concurrent non réalisé.
- Le téléchargement des photos via le connecteur Drive est coûteux : 741 photos de variantes restent à transférer.
- Travail en arrière-plan sur la base interrompu par une limite d'usage ; tests SQL terminés à la main.

### Non fait
- Maquettes Figma.
- Administration (commandes, produits, promotions, import fournisseurs).
- Application des migrations au vrai projet Supabase et test réel des comptes et des commandes.
- E-mails transactionnels, notifications push, relance de panier abandonné, rappels de renouvellement (tables prêtes, envois non branchés).
- Mesure d'audience (événements GA4 émis, aucun outil branché), mesure Lighthouse.
- Vérification de l'abonnement Hostinger.

### Informations à fournir par AURA
Téléphone, WhatsApp, e-mail, adresse de la clinique ; raison sociale, RNE, matricule fiscal ; tarifs de livraison au-delà de 5 kg ; validation des textes légaux et des guides santé par la clinique ; photos d'animaux ou accord pour en générer.

## 29/11/2026 — Session 2

### Réalisé et vérifié
- Prix : affichage strictement identique à la base, plus aucun arrondi.
- Photos : 734 photos de variantes récupérées à la source et contrôlées contre le Drive (1 104 sur 1 111).
- Regroupement produit / variantes vérifié : 17 fiches croquettes + humide scindées, choix à deux niveaux couleur puis taille sur 9 fiches (voir `audit-donnees.md`).
- Gamme vétérinaire : confirmation « recommandé par un vétérinaire » obligatoire avant l'ajout au panier.
- Dépôt GitHub `AURAVET23/aurasite` alimenté. Le dépôt étant public, le fichier Excel, `data/private/` et le seed fournisseurs ne sont pas versionnés.
- Figma : design system (variables de couleur, styles de texte, composants), page d'accueil 1440 px en calques éditables, comparatif concurrents.
- Concurrent animalzone.tn étudié (page d'accueil) : livraison offerte dès 99 TND, points de fidélité, favoris, blog, page promotions, application mobile.
- 30 tests de bout en bout et 85 assertions SQL réussis.

### Reste à faire
- Supabase : le projet reste inaccessible depuis le connecteur ; rien n'est appliqué à distance.
- Administration, e-mails et notifications push, pages Figma des autres écrans (rayon, fiche produit, commande, mobile).
- 4 produits sans aucune photo ; 27 fiches à séparer à la main ; seuil de livraison offerte et barème de fidélité à décider.

## 29/11/2026 — Session 3 : branchement de Supabase

### Réalisé et vérifié
- Accès au projet `kejuzvithfgkvuhxguon` obtenu. Base appliquée : 10 migrations, 24 gouvernorats, tarif de livraison, réglages, 386 fiches, 1 175 variantes, 2 227 images, 2 fournisseurs et 1 175 liens variante-fournisseur. Empreinte MD5 de chaque fichier vérifiée avant exécution.
- Les données fournisseurs ont transité directement de l'environnement de travail vers la base (dépôt temporaire protégé par un jeton à usage unique, supprimé ensuite). Elles ne sont ni sur GitHub ni ailleurs.
- Outils temporaires d'installation supprimés (fonctions, table, extension `http`).
- Site branché sur la vraie base (`.env.local`). 14 essais réussis : fiche produit relue dans la base, commande invitée (livraison et retrait), suivi, rejet d'un téléphone invalide par la base, infolettre, connexion, animaux, adresses, commande rattachée au compte, favoris retrouvés sur un second appareil, profil, déconnexion.
- Circuit équipe vérifié en base : un client ne peut pas changer un statut ; l'équipe le peut ; historique et notifications créés.
- Données d'essai supprimées (commandes, compte de test, infolettre) ; numérotation des commandes remise à 0001.
- Corrections issues de ces essais : inscription à l'infolettre par la fonction prévue, synchronisation des favoris à chaque ouverture du site, page « nouveau mot de passe » après un lien de réinitialisation.

### Non vérifié
- L'inscription réelle avec e-mail de confirmation et le lien de réinitialisation : ils demandent une vraie boîte de réception et les réglages d'adresse du site dans Supabase.

### À faire par AURA dans Supabase
Voir `base-de-donnees.md` : adresse du site, envoi d'e-mails (SMTP), modèles d'e-mails en français, création du premier administrateur.

## 29/11/2026 — Session 4 : administration, e-mails, site de test

### Réalisé et vérifié
- **Administration** (`/admin/`, réservée à l'équipe) : tableau de bord, commandes (statuts, frais de livraison, suivi, commande d'essai), produits et prix (prix barré, disponibilité, stock), codes promo, clients, modération des avis, e-mails, réglages (seuil de livraison offerte, tarifs, alertes de stock).
- **Boutique** : prix et disponibilités relus dans la base sans reconstruire le site, page Promotions, total du panier calculé par la base, codes promo, avis de clients ayant reçu le produit, comparateur, « prévenez-moi » en cas de rupture.
- **E-mails automatiques** : file d'attente en base, déclencheurs sur les commandes et le retour en stock, fonction Edge `send-emails` déployée, 10 modèles en français. Chaîne vérifiée sur le vrai projet jusqu'à la fonction ; sans identifiants de messagerie, les messages sont marqués « Non envoyé ».
- **Site de test** : le site fonctionne dans un sous-dossier ; GitHub le construit à chaque modification (construction vérifiée sur GitHub). Workflow de mise en ligne Hostinger, manuel avec confirmation.
- **Figma** : quatre nouveaux écrans en calques éditables — rayon « Croquettes pour chat », fiche produit « Royal Canin Sterilised », commande, accueil mobile — construits avec de vrais produits, prix et photos du catalogue. Le design system s'enrichit de onze composants (en-tête et pied de page du site, champ, puce de choix, case de filtre, option de remise, ligne de récapitulatif, en-tête mobile, navigation basse, carte produit mobile) et d'une photothèque de 18 photos produits. La page d'accueil utilise désormais les composants en-tête et pied de page.
- Tests : 35 en démonstration (aussi rejoués dans un sous-dossier), 14 essais boutique et 15 étapes d'administration sur la vraie base, 153 assertions SQL, 14 modèles d'e-mail.
- Base réelle remise à neuf après les essais : 386 fiches, 1 175 variantes, aucun compte, aucune commande, numérotation à 0001. Les comptes d'essai ont été créés puis supprimés sans que leurs mots de passe soient écrits dans le projet ou la conversation.

### Erreurs trouvées et corrigées en chemin
- Vider le seuil de livraison offerte échouait (valeur SQL vide refusée) : nouvelle fonction `set_setting`.
- Les notifications « retour en stock » et « commande » pointaient vers des pages inexistantes : liens corrigés.
- Mon scénario d'essai laissait le produit de test en promotion : il remet désormais tout en état lui-même.
- Les alertes de stock des visiteurs (sans compte) n'étaient jamais servies : elles reçoivent maintenant un e-mail.
- Deux poids mal lus dans le fichier produits : « Sterilized 7+ 1,5 kg » et « Mini Adult 8+ 2 kg » (le « 7+ » et le « 8+ » désignent l'âge de l'animal, pas un sac bonus). Le prix au kilo affiché et le calcul des frais de livraison étaient faux pour ces deux articles ; corrigé dans le catalogue, le seed et la base réelle, avec un garde-fou dans le script.

### Non vérifié
- L'envoi réel d'un e-mail (il faut les identifiants de la boîte de la boutique) : à valider avec le bouton « Envoyer un e-mail d'essai » de l'administration.
- La publication du site de test : GitHub Pages doit être activé une fois par le propriétaire du dépôt.
- L'inscription réelle avec e-mail de confirmation (dépend des deux points précédents).

### Reste à faire
- Par AURA : les sept étapes de `mise-en-route.md`.
- Programme de fidélité, packs, 27 fiches hétérogènes à séparer à la main, 4 produits sans photo.

## 29/11/2026 — Session 5 : avant le dépôt chez Hostinger

Demande : mises à jour par GitHub (relié à Supabase, puis envoi chez Hostinger), vérification par e-mail avec
Cloudflare, stratégie et scénarios d'e-mails, essais de tous les boutons et parcours sur tous les appareils,
améliorations commerciales, écrans Figma des nouvelles pages.

### Réalisé et vérifié
- **Chaîne de mise à jour** : quatre chaînes GitHub — contrôle qualité, base Supabase, site de test, mise en ligne Hostinger (à la demande, après les deux premières). Les quatre sont vertes sur GitHub ; le contrôle qualité complet y tourne en 11 minutes.
- **Vérification de l'adresse** : inscription en deux temps (lien ou code à 6 chiffres, renvoi du code, lien expiré géré). La fonction d'envoi reçoit le hook « Send Email » de Supabase, vérifie sa signature et envoie par Cloudflare.
- **E-mails clients** : deux familles séparées (service / offres), accord explicite, double confirmation de l'infolettre, désabonnement en un clic, plafond de 72 h, pas d'envoi la nuit. Sept scénarios automatiques éteints par défaut, campagnes avec essai préalable et cinq publics, tableau de résultats sans pixel de suivi. Règles détaillées dans `strategie-emails.md`.
- **Boutique** : assistant « Trouver la bonne alimentation », « Acheter par besoin », suggestions pour l'animal enregistré, « Commander à nouveau », panier repris depuis un e-mail ou un autre appareil, jauge de livraison offerte (si un seuil est réglé), commande par WhatsApp (si un numéro est réglé), bouton d'ajout toujours accessible sur mobile.
- **Essais** : 43 parcours client ; contrôle de 486 pages et 1 487 fichiers liés, 405 boutons pressés, 34 pages sur 10 appareils (iPhone, iPad, Android, tablette, ordinateur), bouton « retour » ; 224 assertions SQL ; 40 vérifications d'e-mails. Nouveau mode « connexion lente » du serveur d'essai.
- **Vraie base** : 15 migrations installées avec contrôle d'empreinte et enregistrées dans l'historique ; fonction d'envoi redéployée (version 3) ; réponses vérifiées (clé absente, signature invalide, lien de désabonnement invalide).
- **Figma** : page « Nouvelles pages — mobile et ordinateur » — vérification de l'adresse, assistant (question, résultats, version ordinateur), panier et sa variante avec jauge, infolettre, désabonnement.

### Erreurs trouvées et corrigées en chemin
- Les essais de la base supposaient la présence des coûts fournisseurs, absents du dépôt public : ils échouaient sur GitHub. Ils créent maintenant leur propre ligne d'essai et vérifient qu'un client n'en lit aucune.
- Le tiroir du panier était vide une fraction de seconde sur une connexion lente (détail des lignes chargé après l'ouverture) : lignes fantômes pendant le chargement, et essais qui attendent l'affichage.
- L'assistant classait « Persan Adult » avant « Sterilised » pour un chat stérilisé : la réponse explicite du client pèse désormais plus que le simple « adulte ».
- Cibles tactiles trop petites (fil d'Ariane, liens de section) et champ de l'infolettre écrasé à 20 px sur mobile.
- Deux barres d'ajout au panier superposées sur mobile : une seule, qui se masque quand le bouton principal est visible.
- La stratégie e-mails décrivait des publics de campagne et un tableau de résultats qui n'existaient pas encore : construits et testés avant publication du document.

### Non vérifié
- **L'envoi réel d'un e-mail** : aucun identifiant de messagerie, pas de domaine pour la boutique. L'appel à Cloudflare suit sa documentation ; le connecteur Cloudflare n'a pas pu se connecter depuis cet environnement.
- **Le hook « Send Email »** : à activer dans le tableau de bord Supabase (étape 4c de `mise-en-route.md`).
- **Un vrai Safari** : les appareils Apple sont simulés par Chromium (tailles, tactile, agent), pas par le moteur de Safari.
- Les pages Campagnes et Résultats de l'administration n'ont pas été rejouées sur la vraie base avec un compte d'équipe (leurs règles le sont en base locale).

### Reste à faire
- Par AURA : `mise-en-route.md` (secrets GitHub et Supabase, domaine, Cloudflare, hook, compte administrateur).
- Décisions en attente : seuil de livraison offerte, tarifs au-delà de 5 kg, numéro WhatsApp, mentions légales, règles de fidélité.
- Idées non construites, faute de règles ou de moyens décidés : fidélité et parrainage, abonnement de réassort, lots, notifications sur le téléphone.

### Complément : site de test en ligne
- Le site de test est publié par la branche `gh-pages` (GitHub Pages s'est activé à son arrivée) : la version branchée sur la base à la racine, la démonstration dans `demo/`. La chaîne « Site de test » construit et pousse les deux à chaque modification.
- Vérifié avant l'envoi, sur une copie servie comme le fait GitHub : 43 parcours sur la démonstration dans son sous-dossier ; contrôle de la version réelle sur ordinateur et iPhone (prix relus dans la base, devis, assistant, administration fermée, aucune erreur).
- Non vérifié : l'ouverture de l'adresse publique elle-même (hôte non accessible depuis l'environnement de travail). GitHub indique un déploiement réussi.
- Constat sur le vrai projet : l'adresse de retour des e-mails est encore `localhost:3000` et aucune messagerie n'est branchée ; la création de compte n'y est donc pas utilisable avant les étapes 3 et 4 de `mise-en-route.md` (ou la création du compte depuis le tableau de bord Supabase, étape 5).

## 30/11/2026 — Session 6 : premiers essais du propriétaire sur le site en ligne

Demande : vérifier que tous les produits et photos du Drive sont sur le site, corriger « Choisir » qui ne marchait pas,
chercher et corriger les défauts.

### Produits et photos
- Fichier Excel du Drive (version du 29/11, inchangée) : 369 fiches et 1 175 formats, tous sur le site et dans la base (386 pages après séparation croquettes / pâtées). Aucune ligne absente.
- 7 photos Virbac présentes dans le Drive manquaient sur le site (9 formats concernés) : téléchargées depuis le Drive et intégrées. Plus aucune photo référencée ne manque.
- 57 formats n'ont de photo ni dans le Drive ni chez le fournisseur (l'Excel les liste lui-même en « Photo manquante »). 32 produits concernés affichent la photo d'un autre format ; 7 produits n'ont aucune photo. Les pages officielles des 7 ont été identifiées, mais les photos n'ont pas pu être téléchargées : l'environnement de travail ne peut pas joindre les sites des fabricants.

### Défauts corrigés
- **« Choisir » ne faisait rien** : sur les cartes, c'était une étiquette décorative posée au-dessus du lien. C'est un vrai bouton qui ouvre la liste des formats ; un appui ajoute au panier. Même liste depuis la barre du bas de la fiche sur téléphone.
- Revue indépendante du code, 15 défauts trouvés et corrigés : défilement bloqué après un appui sur l'icône panier depuis le panier ou la commande ; code promo refusé impossible à retirer ; panier écrasé entre deux onglets ; prix masqué par le bouton sur les petits écrans (introduit par le premier correctif) ; commande enregistrée présentée comme un échec si le réseau coupe juste après ; écran gris sans fin quand un fichier de données ne charge pas ; article disparu du catalogue compté dans le panier sans pouvoir être retiré ; « panier vide » affiché un instant après la confirmation ; couleur × taille où choisir la couleur choisissait aussi la taille ; menu des rayons refermé par le clic qui suit le survol ; zoom automatique d'iOS sur la recherche et le tri ; prix au kilo, filtre et tri par prix restés sur les anciens prix après un changement ; « afficher plus » perdu au retour d'une fiche ; photo agrandie et filtres sans fermeture au clavier ; adresse e-mail jamais contrôlée à l'inscription.
- Trouvés par le nouveau détecteur : bouton « Chercher » sans effet quand le champ est vide ; flèches de carrousel affichées alors qu'il n'y a rien à faire défiler.

### Ce qui a changé dans les essais
- `test:cliquable` : chaque lien, bouton et champ reçoit le clic en son centre ; aucun élément décoratif déguisé en bouton ; aucun champ sous 16 px sur écran tactile ; le prix d'une carte n'est jamais recouvert ; chaque sorte de bouton pressée doit produire un effet. Six appareils, dont un téléphone de 360 px.
- 51 scénarios de parcours (8 nouveaux pour les défauts ci-dessus).
- Mes essais précédents cliquaient sur le titre des cartes, jamais sur « Choisir » : c'est pour cela qu'ils étaient verts.

### Non corrigé
- Vignettes de l'accueil et prix au kilo du comparateur : encore calculés à la construction du site ; ils se mettent à jour à la reconstruction suivante.
- Les numéros de format (SKU) dépendent de la position dans le fichier Excel : retirer un format du milieu d'une fiche décalerait les suivants. À traiter avant la première mise à jour du catalogue.

## 03/12/2026 — Session 7 : fusion de la seconde base produits

Demande : intégrer la base 2 (243 fiches, 1 127 variantes, ses photos) sans rien changer à ce qui est en ligne.

### Réalisé et vérifié
- **Catalogue** : 525 fiches et 2 301 variantes (386 et 1 175 avant) ; 55 rubriques (43), 33 marques, 59 fiches vétérinaires (55). 138 fiches nouvelles (`AURA-N…`), 356 variantes ajoutées à 105 fiches existantes, numérotées à la suite.
- **Rien d'existant n'a bougé** : `scripts/check_stability.py` compare au dernier commit — fiche, libellé, code-barres et prix identiques pour 1 175 SKU sur 1 175, adresse identique pour 386 fiches sur 386, aucun doublon de SKU, d'adresse ni de code-barres.
- **Garde-fou** : `npm run catalog` refuse désormais d'écrire si un SKU ou une adresse déjà publiés change ou disparaît (point laissé ouvert en session 6).
- **Photos** : 1 082 photos récupérées chez le fournisseur, toutes contrôlées (vraie image, pas le pictogramme vide), converties en WebP. `scripts/fetch_photos.py` travaille par lots, reprend sans retélécharger et refuse les images vides.
- **Base** : migration `20261203090000` (espèces « oiseau » et « rongeur »), seeds régénérés. 261 assertions SQL (37 nouvelles), migrations et seeds rejoués deux fois. Mise à niveau simulée en local sur une copie de l'état actuel de la vraie base : identifiants, prix, disponibilités, stocks et statuts existants conservés.
- **Seed et prix** : le seed réécrivait le prix des variantes existantes à chaque rejeu (d'où l'avertissement du workflow GitHub). Il n'écrit plus le prix qu'à la création d'une variante ; `--realign-prices` pour un changement de tarif voulu.
- **Site** : rayon « Oiseaux & rongeurs » dans le menu (rayons de premier niveau lus dans le catalogue), 51 parcours sur 51 réussis sur le site de démonstration reconstruit (525 fiches).

### Anomalies de la base 2
Voir `audit-donnees.md`, « Base 2 » : 1 doublon écarté, 4 codes-barres invalides, 47 manquants, 44 variantes sans photo, 2 photos renommées, 1 libellé en double, 6 « Format unique » à renommer, 19 libellés contenant une référence d'article.

### Non fait, non vérifié
- **Rien n'est appliqué à la vraie base** : migration et seeds à passer avant de publier le site (`base-de-donnees.md`).
- La fiche produit et le comparateur écrivent encore « Chien » pour un produit oiseau ou rongeur (9 fiches) : `src/app/p/[slug]/page.tsx` et `src/app/comparer/Compare.tsx` étaient hors du périmètre de cette session ; `speciesLabel()` est prêt dans `src/lib/types.ts`.
- Le filtre « Animal » des listes ne propose que Chat et Chien.
- Seuls le contrôle de types, les tests SQL et `test:e2e` ont été lancés ; `test:parcours` et `test:cliquable` ne l'ont pas été.
- Photo partagée à tort entre `AURA-0327-01` et `AURA-0340-01` (défaut de la base 1, non corrigé).


## 03/12/2026 — Session 8 : photos, clinique, finitions de la refonte

Demande du propriétaire : photos manquantes ou de mauvaise qualité, produits absents, vraies images de la clinique (photos défilantes ou vidéo), site plus soigné.

### Réalisé et vérifié
- **Photos manquantes** : 69 photos retrouvées une à une sur les pages produit du fournisseur (`data/photos_complement.json`), chacune contrôlée à l'œil avant d'être rattachée. Il reste 32 variantes sans photo (101 avant) et 5 fiches sans aucune photo (8 avant).
- **Erreur corrigée en cours de route** : le premier rattachement n'avait aucun effet (la base indique « aura-photo-a-venir.png » pour une photo absente, et le script ne regardait le complément que si la case était vide). Repéré en vérifiant le catalogue généré, et non le message du script.
- **Qualité des photos** : `tools/photos/ameliorer.py` agrandit les photos de moins de 900 px (waifu2x, sur le processeur) et contrôle chaque résultat : l'image agrandie, réduite à sa taille d'origine, doit redonner l'original, sinon l'agrandissement classique est gardé. Les photos du site sortent maintenant en 1 200 px (560 px pour les vignettes), contre 900 et 420.
- **Clinique** : le texte vient du dossier de présentation rédigé par la clinique (Drive, mars 2026) ; les horaires et le téléphone sont ceux de sa plaque. 10 photos réelles (sur 29 dans le Drive), sans visage reconnaissable, en diaporama sur l'accueil et sur `/clinique/` ; un film de 24 s monté à partir de ces photos (`tools/clinique/film.py`), muet, qui démarre quand il entre à l'écran.
- **Menu** : plus de retour à la ligne ni de débordement entre 1 024 et 1 440 px (le rayon « Oiseaux & rongeurs » l'avait fait déborder).
- **Cartes produit** : cadre teinté, la photo se fond dans le cadre au lieu de poser un carré blanc.
- **Oiseaux et rongeurs** : filtre « Animal », fiche produit et comparateur affichent la bonne espèce.
- « Les rayons les plus consultés » devient « Les grands rayons de la boutique » : aucune mesure de consultation n'existe.

### Limites
- L'agrandissement nettoie les contours ; il n'invente pas de détail. Un petit texte illisible sur la photo d'origine le reste. Le fournisseur ne donne qu'une photo par produit, souvent en 300 px.
- 32 variantes sans photo : 29 pages du fournisseur n'en ont pas, 3 variantes n'ont pas de page. Les sites des fabricants ne sont pas joignables depuis l'environnement de travail.
- Trois photos de la clinique montrent un visage reconnaissable (les plus réussies du lot) : non publiées, à ajouter avec l'accord des personnes (`data/clinique.json`).
- La vidéo de la clinique présente dans le Drive n'est pas reprise : filigrane d'un service tiers sur toute la durée, incrustations Instagram. La seconde vidéo (26 Mo) dépasse la taille que le connecteur Drive laisse télécharger.

### Contrôles
- 528 photos agrandies sans erreur ; la seule signalée par le contrôle de fidélité (médaillons Record) a été regardée : correcte.
- 51 parcours sur 51, 22 contrôles sur 10 appareils, 13 027 liens, boutons et champs sur 6 appareils, 261 assertions SQL, 40 vérifications d'e-mails : au vert en local et sur GitHub.
- Poids : `public/media/p` passe de 79 à 139 Mo (1 200 px au lieu de 900).

### Non fait
- Vraie base : non mise à jour pendant la session (connecteur relié à un autre compte), puis **appliquée le même jour** une fois le connecteur rebranché par le propriétaire : migration `20261203090000`, seeds `001` et `002`. 525 fiches et 2 301 variantes en base, identiques au site ; les 1 175 variantes existantes inchangées ; devis serveur vérifié sur un article nouveau. Le dossier Drive « Base aura app V2 » contient le fichier déjà intégré en session 7 (même fichier, non modifié depuis le 30/11) : rien de plus à importer.
- Envoi réel d'e-mails, vrai Safari, ouverture du site publié depuis l'environnement de travail : toujours non vérifiables d'ici.

## 03/12/2026 — Session 9 : contrôle de la base 2 et essais sur tous les appareils

### Vérifié
- **Base 2 (dossier Drive « Base aura app V2 »)** : comparaison ligne par ligne du fichier Excel avec le site et la vraie base. 1 126 variantes sur 1 127 présentes aux mêmes prix ; la seule écartée est un doublon de code-barres déjà en vente (`AURA-0141-02`). 44 variantes sans photo dans le fichier, dont 24 complétées depuis les pages du fournisseur. Les 2 254 photos référencées ont leurs deux fichiers.
- **Version branchée sur la vraie base**, 8 appareils simulés (ordinateur, iPhone, Android, iPad) : pages principales, fiche d'un article nouveau, ajout au panier, prix relu dans la base, formulaire de commande, recherche. Deux commandes d'essai réelles (livraison et retrait) et le suivi : réussis, puis supprimés de la base avec l'inscription d'essai à l'infolettre.

### Corrigé
- **Petits téléphones (320 px)** : la page d'un rayon et la page commande débordaient de 11 à 16 px (défilement horizontal). Causes : grille des sous-rayons trop serrée, et `fieldset` qui refuse de rétrécir. Un appareil de 320 px rejoint les essais automatiques (11 appareils).

### Résultats
51 parcours sur 51, 23 contrôles sur 11 appareils, 13 027 liens, boutons et champs sur 6 appareils.

### Non vérifié
- Les essais simulent les appareils dans Chromium : ni vrai Safari, ni Firefox. Les essais de compte client sur la vraie base demandent un compte d'essai (non fourni) ; ils passent sur la démonstration.

## 03/12/2026 — Session 10 : chasse aux défauts sur téléphone

Demande : vérifier les défauts de la version téléphone. Méthode : audit automatique de 25 pages sur trois tailles (320, 360 et 390 px), puis examen à l'œil d'une soixantaine d'écrans et d'états ouverts (menu, recherche, filtres, « Choisir », fiche, panier, commande, compte, clinique, assistant), en portrait et en paysage.

### Corrigé
- **Menu des rayons coupé** (le plus gênant) : ouvert depuis « Rayons » ou l'icône ☰, le menu ne faisait que 164 px de haut — on ne voyait que « Chat » et « Chien », le reste se faisait défiler dans une fente. Cause : le flou d'arrière-plan de l'en-tête enferme tout élément « fixed » qu'il contient. Le menu est maintenant rendu hors de l'en-tête et occupe tout l'écran.
- **Pastilles sous le cœur** : sur les cartes à deux par ligne, « Gamme vétérinaire », la remise et « Indisponible » passaient sous le bouton des favoris. Sur une carte étroite, les pastilles se placent en bas de la photo et le libellé devient « Vétérinaire ».
- **Fiche produit, 320 à 400 px** : le bouton « Ajouter au panier » débordait et recouvrait la quantité et le cœur. Il passe sur sa propre ligne, en pleine largeur.
- **Recherche** : la croix d'effacement se glissait sous le bouton « Chercher » ; le texte tapé aussi. Sur un petit écran, le texte d'invite est coupé proprement.
- **Fil d'Ariane** : le nom du produit revenait à la ligne avec un chevron orphelin. Sur téléphone, la page en cours (reprise par le titre juste dessous) n'y figure plus.
- **En-tête** : la barre d'annonce défile avec la page au lieu de rester collée ; l'en-tête collant rend 36 px à l'écran. En paysage (moins de 480 px de haut), il ne colle plus du tout.
- **Zones tactiles** : bouton « Chercher », filtres, tri, puces des sous-rayons, corbeille du panier, « J'ai un code promo », « Modifier mon panier », « Mot de passe oublié ? », liens du fil d'Ariane, case de l'infolettre, cœur des cartes : 40 à 44 px au lieu de 24 à 36.
- **Divers** : pastille du nombre d'articles accrochée à l'icône panier (elle dérivait en paysage), bouton « Passer la commande » du tiroir qui débordait à 320 px, onglets « J'ai un compte / Créer un compte » serrés à 320 px, suggestions de recherche qui passaient sous le contenu en paysage.

### Contrôles ajoutés
- Le menu des rayons et le volet des filtres doivent couvrir toute la hauteur de l'écran.
- Aucune pastille sous le bouton des favoris ; sur la fiche, le bouton d'achat ne déborde pas et ne chevauche rien.

### Constaté sans défaut
Aucun défilement horizontal, aucun champ sous 16 px (pas de zoom automatique sur iPhone), aucune image cassée, aucun texte sous 11 px, rien de masqué par les barres fixes, claviers adaptés (téléphone, e-mail, code postal), aucune erreur JavaScript.

### Non vérifié
- Essais dans Chromium en simulation de téléphone : ni vrai Safari sur iPhone, ni vrai Chrome sur Android. Le comportement de la barre d'adresse qui se replie et de la zone du bas des iPhone sans bouton ne se simule pas ; la barre du bas réserve désormais cette zone si le navigateur la communique.

### Résultats
52 parcours sur 52, 23 contrôles sur 11 appareils, 13 027 liens, boutons et champs sur 6 appareils : au vert sur la version corrigée.

## 03/12/2026 — Session 11 : fonctions manquantes et animations

Demande : vérifier ce qui manque aux fonctionnalités du site et le compléter, sans rien ajouter d'inutile ; ajouter des animations si possible.

### Inventaire
Le site couvre déjà le parcours complet d'une boutique (catalogue, recherche, filtres, fiche, panier, commande sans compte, suivi, compte, favoris, comparateur, avis, alertes de retour en stock, infolettre, guides, administration). Quatre vrais manques ont été retenus, tous liés à l'usage quotidien :

1. **Écrire à la boutique.** La page « Nous contacter » n'affichait que des boutons WhatsApp, téléphone et e-mail… qui n'apparaissent que si ces coordonnées sont renseignées. Tant qu'elles ne le sont pas, un client n'avait aucun moyen d'écrire.
2. **Annuler une commande.** Un client qui s'était trompé devait téléphoner. Il ne pouvait rien faire lui-même, même une minute après avoir commandé.
3. **Bon de livraison.** L'équipe n'avait aucun document à glisser dans le colis ou à remettre au livreur.
4. **Partager un produit.** Aucun moyen simple d'envoyer une fiche à un proche (usage courant sur téléphone, via WhatsApp).

### Ajouté
- **Formulaire de contact** (`/contact/`) : nom, téléphone ou e-mail pour la réponse, sujet, numéro de commande si le message concerne une commande, message. Coordonnées pré-remplies pour un client connecté. Le message arrive dans l'administration ; l'équipe reçoit un e-mail d'alerte si son adresse est réglée. Garde-fous : champ piège contre les robots, trois messages au plus par expéditeur en dix minutes, plafond global par heure.
- **Administration › Messages** (`/admin/messages/`) : listes « À traiter », « Répondus », « Archivés » ; boutons pour appeler, écrire sur WhatsApp ou par e-mail ; note interne ; pastille du nombre de messages en attente dans le menu.
- **Annulation par le client** : bouton « Annuler cette commande » sur le suivi de commande et dans « Mes commandes », avec confirmation (« Oui, annuler / Non, la garder »). Possible uniquement tant que l'équipe n'a pas confirmé la commande (états « reçue » et « en attente de confirmation ») ; au-delà, le bouton n'existe plus et le client contacte la boutique. Le client est reconnu par son compte, le lien de suivi ou le téléphone de la commande. L'annulation est inscrite à l'historique, libère le code promo, envoie l'e-mail d'annulation au client et prévient l'équipe.
- **Bon de livraison imprimable** : bouton « Bon de livraison » dans le détail d'une commande (administration). Une page A4 : boutique, numéro et date, client, téléphone, adresse ou retrait, message du client, articles avec références, total à encaisser.
- **« Partager ce produit »** sur la fiche : feuille de partage du téléphone quand elle existe, sinon copie du lien (« Lien copié »).
- Au passage : « 1 produits » corrigé en « 1 produit » (rayons, marques, descriptions pour les moteurs de recherche).

### Volontairement non ajouté
Programme de fidélité et livraison offerte (les règles restent à fixer par AURA), paiement en ligne, abonnement, autres langues, discussion en direct, suppression de compte en libre-service (se demande désormais par le formulaire de contact), export comptable. Rien de tout cela n'est nécessaire pour ouvrir.

### Animations
- **Ajout au panier** : la vignette du produit s'envole et rejoint sa ligne dans le panier.
- **Changement de page** : fondu court (pas au premier affichage, pour ne pas retarder l'apparition de la page).
- **Grilles de produits, guides, marques, questions fréquentes** : les éléments entrent l'un après l'autre.
- **Questions fréquentes, filtres, menus dépliants** : la réponse se déroule au lieu d'apparaître d'un coup (navigateurs récents ; ouverture immédiate ailleurs).
- **Confirmation de commande** : le cercle puis la coche se dessinent.
- **Pastille du panier** (barre du bas sur téléphone) : elle rebondit quand le nombre change. Fiche produit : les rangées « Pour compléter votre commande » et « Dans le même rayon » apparaissent au défilement.
- Toutes sont coupées pour les visiteurs qui ont demandé « réduire les animations » à leur appareil.

### Administration : quatre pages qui manquaient
Demande en cours de session : créer les pages manquantes de l'espace admin. Quatre écrans s'appuient sur des données déjà enregistrées mais restées invisibles :
- **À préparer** (`/admin/preparation/`) : tous les articles des commandes confirmées et pas encore expédiées, regroupés par fournisseur (quantité totale, référence fournisseur, stock AURA, commandes concernées), ou présentés commande par commande pour faire les colis. Liste imprimable. Les commandes de test n'y figurent pas.
- **Équipe** (`/admin/equipe/`) : qui a accès à l'administration. Un administrateur ajoute une personne par l'adresse e-mail de son compte, change son rôle, suspend ou retire son accès — sans passer par du SQL. Il reste toujours au moins un administrateur actif.
- **Recherches** (`/admin/recherches/`) : ce que les visiteurs tapent dans la recherche, sur 7, 30 ou 90 jours, et surtout les recherches **sans résultat** (produits demandés que la boutique ne propose pas). Aucun nom de client n'est enregistré.
- **Journal** (`/admin/journal/`) : les 150 dernières modifications (prix, stock, commandes, codes promo, tarifs, réglages, accès), avec l'auteur et la valeur avant → après.

Non créé, et pourquoi : une page « créer un produit ». Les fiches du site sont fabriquées à partir du fichier catalogue au moment de la publication ; un produit saisi dans l'administration n'aurait pas de page. Les prix, le stock, la disponibilité et la mise en vente se règlent déjà dans « Produits et prix ».

### Base de données
Migration `20261204100000_admin_equipe_recherches_journal.sql` : fonctions de lecture réservées à l'équipe (`admin_staff_list`, `admin_search_insights`, `admin_audit_log`) et gestion des accès réservée aux administrateurs (`admin_staff_save`, `admin_staff_remove`). Aucune table nouvelle.

Migration `20261204090000_contact_annulation.sql` : table privée `contact_messages` (lecture et classement réservés à l'équipe, dépôt par fonction uniquement), fonctions `send_contact_message` et `cancel_my_order`, nouvel e-mail d'équipe `staff_notice` (message reçu, commande annulée par le client).

### Espace client : les rubriques qui manquaient
Le compte avait six rubriques (tableau de bord, commandes, animaux, adresses, notifications, profil). Quatre s'y ajoutent, toutes branchées sur des données que la base enregistrait déjà — aucune migration n'a été nécessaire.
- **Mes favoris** (`/compte/favoris/`) : la liste du cœur, dans le compte. `/favoris/` reste ouverte aux visiteurs sans compte.
- **Mes avis** (`/compte/avis/`) : les articles livrés à noter, puis les avis déposés avec leur état (en attente de validation, publié, non publié).
- **Mes alertes** (`/compte/alertes/`) : les demandes « Me prévenir » en attente, celles déjà honorées avec un lien vers le produit, et le retrait d'une demande.
- **Sécurité** (`/compte/securite/`) : changement de mot de passe avec vérification du mot de passe actuel, envoi du lien « mot de passe oublié », déconnexion de tous les appareils, demande de suppression du compte (transmise à l'équipe dans Messages ; jamais d'effacement en un clic).
- Tableau de bord : rappel « N articles à évaluer » et, sur téléphone, la liste « Tout mon compte » qui montre les neuf rubriques d'un coup. Dans le menu, la rubrique ouverte est amenée à l'écran. Sur ordinateur, un lien d'aide vers le formulaire de contact.
- Non ajouté : programme de fidélité (règles à décider), changement d'adresse e-mail en libre-service (le lien de confirmation ne peut pas être essayé ici ; l'équipe le fait sur demande), factures à télécharger (la boutique n'émet pas de facture depuis le site).

### Défaut trouvé au passage : pages trop larges sur téléphone
- **Tout l'espace client débordait sur téléphone** (page large de 1 143 px sur un écran de 390 px, donc affichée dézoomée) : la colonne du menu prenait la largeur du menu entier. Défaut présent depuis la création du compte. Corrigé (`min-w-0` sur la colonne).
- **Pourquoi les contrôles ne l'avaient pas vu** : ils comparaient la largeur du contenu à `window.innerWidth`, qui grandit avec le contenu sur un téléphone émulé. La référence est maintenant la largeur de l'écran (`screen.width`) dans `tests/parcours.mjs` et `tests/e2e.mjs`.
- Avec la bonne mesure, repassage de 45 pages sur 4 tailles d'écran et des 525 fiches produit à 320 px : la galerie d'une fiche à 4 vignettes débordait de 8 px, trois fiches débordaient par leur tableau de caractéristiques (valeurs longues sans espace), un bouton de la page Sécurité dépassait à 320 px. Tout est corrigé.

### Guides : tout ce qu'on voit existe
Demande : les illustrations des guides « sentent l'image fabriquée » ; partir de la réalité, d'une bonne idée, et la servir.
- **Constat.** Les cinq guides s'illustraient avec des planches dessinées (mascottes, pictogrammes) venues de la base produits. Le texte tenait en quelques puces.
- **Règle retenue.** Une image de guide est soit une photo prise à AURA Clinique Vétérinaire, soit la photo d'un produit du catalogue, soit un schéma tracé à partir de données réelles. Aucun dessin, aucune image générée. Les cinq planches dessinées sont retirées du site et `scripts/build_images.mjs` ne les publie plus.
- **Une idée par guide.**
  - Litière : trois sacs du rayon, un par famille (agglomérante, absorbante, papier recyclé). Le catalogue n'a pas de litière « végétale » autre que le papier recyclé : la troisième famille est renommée en conséquence.
  - Collier et harnais : la photo du chien à l'accueil de la clinique, avec un repère tracé là où repose son collier ; puis l'échelle des tailles du harnais Julius-K9 IDC, lue dans les variantes du catalogue (une plage mal saisie, « 71-965cm », est écartée), avec un exemple à 60 cm.
  - Transition alimentaire : le calendrier des sept jours en barres (part de l'ancien et du nouvel aliment), avec deux sacs du rayon en exemple (Mini Puppy vers Mini Adult).
  - Hygiène dentaire : les deux pékinois de la salle de consultation ; les produits rangés par habitude (brosser, faire mâcher, s'il refuse la brosse).
  - Nutrition vétérinaire : l'échographie en cours et le laboratoire de la clinique ; quatre aliments du rayon en exemple.
- **Écriture.** Chaque guide a un chapeau, un encadré « L'essentiel » en trois points, des sections courtes, des étapes numérotées seulement quand l'ordre compte, des remarques « À savoir », un temps de lecture calculé. Les affirmations sur un produit reprennent sa fiche (matière, format, parfum) ; rien n'est inventé. Les trois guides santé gardent le drapeau « à relire par la clinique » et se terminent par un rappel : parlez-en à votre vétérinaire, avec la mention imposée.
- **Mise en page.** Liste des guides : un guide à la une, les autres en lignes. Page guide : titre et image côte à côte, sommaire fixe sur ordinateur, planches de produits cliquables, photos de la clinique légendées, « À lire ensuite ». Ponctuation française insécable (pas de « ? » seul en début de ligne).
- **Couvertures** (accueil, rayons, fiches produit, partage) : composées par `tools/guides/couvertures.py` à partir des mêmes photos, en trois tailles.
- Fichiers : `src/lib/guides.ts`, `src/components/guides/GuideParts.tsx`, `src/app/guides/`, `tools/guides/couvertures.py`.
- **À savoir, hors guides** : les quatre photos d'ambiance de l'accueil (`public/media/site/`) n'avaient pas d'origine documentée. Remplacées en session 12.

### Résultats
- Types : sans erreur. Base : 332 assertions dans 7 fichiers, 0 échec. E-mails : 41 contrôles.
- Envoi « espace client » : 59 parcours sur 59, tous les éléments cliquables sans défaut, 23 contrôles sur 23 sur 11 appareils.
- Guides : un parcours de plus (60), qui vérifie que chaque image est chargée et vient de la clinique, du catalogue ou des couvertures, que chaque produit montré mène à sa fiche, le calendrier, l'échelle des tailles et la mention imposée. Pages relues en captures sur ordinateur et téléphone, et mesurées à 320, 768 et 1 024 px. Sur la version finale : 60 parcours sur 60, 13 509 éléments cliquables sans défaut sur 27 pages et 6 appareils, 23 contrôles sur 23 sur 11 appareils.
- Accueil : les quatre cartes « guides » ont maintenant la même hauteur.
- Pages d'administration (Messages, À préparer, Équipe, Recherches, Journal, bon de livraison) : relues sur ordinateur et téléphone avec une base simulée (réponses fabriquées pour l'essai, jamais enregistrées).

### Non vérifié
- Les pages d'administration et les nouvelles rubriques du compte avec une vraie session sur la vraie base (elles ne l'ont été qu'en démonstration, avec une base simulée, et par les tests SQL des règles d'accès).
- L'envoi réel des e-mails (message à l'équipe, lien de mot de passe), Safari sur iPhone et Chrome sur Android réels.

## 03/12/2026 — Session 12 : coordonnées, accès du propriétaire, images d'ambiance réelles

Demande : « fais le reste (contact : prends-le de Google Maps) ».

### Coordonnées
- **Google Maps n'est pas joignable depuis l'environnement de travail** (hôte refusé par le réseau). Les coordonnées viennent donc de la recherche web, recoupées entre sources :
  - adresse : avenue Assad Ibn El Fourat, route touristique, 8050 Hammamet, en face du Radisson Blu (animalia.tn, ween.tn, SafePet Tunisie) ;
  - téléphone : 28 741 717 (plaque de la clinique, confirmé par SafePet Tunisie) ;
  - horaires : 7j/7, de 9h à 20h (plaque, confirmés par animalia.tn).
- Un second numéro (92 004 766) n'apparaît que dans un seul annuaire : non publié. Aucune source ne dit lequel des deux a WhatsApp : le bouton WhatsApp reste donc masqué.
- **Sur le site** : téléphone cliquable (indicatif +216), adresse, repère, horaires et bouton « Itinéraire » sur Contact, Retrait à Hammamet, La clinique et le pied de page. Le bouton ouvre la fiche Google Maps de la clinique par son nom : c'est la fiche à jour qui s'affiche, quoi qu'en disent les annuaires.
- **Mentions légales et CGV** : l'adresse du retrait n'est plus présentée comme « siège social » ; le siège a sa propre variable (`LEGAL_ADDRESS`), vide tant qu'il n'est pas donné.
- **Base** : `contact.phone`, `contact.address`, `pickup.location` renseignés (l'e-mail « commande prête » donne maintenant l'adresse et les horaires). Seed aligné.
- Données structurées (schema.org) : adresse, téléphone, horaires et lien de carte de la clinique.

### Accès du propriétaire
- Son compte existait déjà (créé le 29/11, adresse confirmée) : il a reçu le rôle `admin`. Un second compte client existe ; il n'a reçu aucun droit (à ajouter depuis Administration › Équipe si c'est un membre de l'équipe).
- Fonction `send-emails` republiée (version 4) : le modèle « information à l'équipe » est en service.

### Images d'ambiance : même règle que les guides
- Les quatre images (chat et chien « de studio ») sans origine connue sont retirées.
- Chiens : deux photos prises à la clinique (le chien de l'accueil devant le mur orange ; deux pékinois).
- Chats : la clinique n'a fourni aucune photo de chat. Plutôt qu'une image d'origine inconnue, deux arbres à chat du catalogue (Felican Big Heart, Felican Grey Line), détourés et posés sur une couleur de la charte.
- `tools/site/ambiance.py` refait les quatre images à partir des originaux ; `src/components/ui/SitePhoto.tsx` les décrit.
- **Photo refusée** : le propriétaire a demandé de ne pas utiliser `clinique-27` (une personne reconnaissable). Elle n'était pas publiée ; elle est inscrite dans `data/clinique.json` (`exclues`) et les deux scripts d'images s'arrêtent si on la leur donne.

### Résultats
- Types : sans erreur. 61 parcours sur 61 (un nouveau : coordonnées, itinéraire, mentions légales, images d'ambiance). Base : 332 assertions, 0 échec. E-mails : 41 contrôles. 23 contrôles sur 23 sur 11 appareils après correction.
- Pages relues en captures sur ordinateur et téléphone : accueil, rayons chat et chien, contact, retrait, clinique, page introuvable. Aucun débordement.
- **Défaut trouvé par les contrôles, corrigé avant publication** : dans le pied de page, le numéro de téléphone faisait 20 px de haut, sous les 24 px requis pour être touché sans erreur (9 appareils sur 11 en échec). Zone portée à 32 px ; même réglage pour les liens WhatsApp et e-mail, qui auraient eu le même défaut le jour où ils seront renseignés.

### Non vérifié
- La fiche Google Maps elle-même (non joignable d'ici) : l'adresse et le téléphone sont à relire une fois sur la fiche.
- Le bouton « Itinéraire » n'a pas été ouvert jusqu'à Google Maps (même raison) ; son adresse suit le format documenté par Google.

### Reste côté propriétaire
- Dire quel numéro a WhatsApp ; donner l'adresse e-mail qui reçoit les commandes ; une ou deux vraies photos de chat pour l'accueil.
- Protection contre les mots de passe compromis (tableau de bord Supabase) ; relecture des guides santé par la clinique ; identité légale ; seuil de livraison offerte ; tarifs au-delà de 5 kg.

## 03-04/12/2026 — Session 13 : la clinique à sa juste place, photos, accueil, sélection, vignettes

Demande de départ du propriétaire : retirer de la boutique tout ce qui concerne la clinique, sauf la page clinique ; ne plus utiliser de photos réelles du Drive hors de cette page ; remettre les premières photos de l'accueil ; refaire les images de « Bien choisir, bien utiliser » en photos d'illustration ; remplacer « sans compte, et vous payez à la réception » ; les bandes défilantes paraissent fixes.

**Précisions données en cours de session, qui priment sur le premier jet** :
1. la mention « Nutrition vétérinaire – sous l’accompagnement d’AURA Clinique Vétérinaire Hammamet. » est **obligatoire** : elle reste ;
2. pour tout ce qui est vétérinaire, dire que le conseil de la clinique est disponible ;
3. le retrait ne s'appelle pas « à Hammamet » mais « **à la clinique vétérinaire AURA** » ;
4. pas de prix au kilo sur les friandises ;
5. « Notre sélection » doit être réfléchie, pas tirée au hasard ;
6. le lien « **La clinique** » du menu **reste** : la page de la clinique revient dans le menu, mais pas sur l'accueil ;
7. sous la grande photo d'une fiche, **la même photo ne doit pas se répéter** : une vignette par couleur (laisse Felican : bleu 1,5 cm et bleu 2 cm, c'est la même photo), une par emballage (Royal Canin Sterilised : deux photos, pas cinq) — à vérifier sur tous les produits ;
8. sur l'accueil, dans les blocs « Nutrition vétérinaire », le texte « Des aliments formulés… » est remplacé par : « Les aliments Royal Canin Veterinary et Virbac Veterinary HPM s'utilisent sur recommandation de votre vétérinaire. » suivi de la mention obligatoire.

### Ce que la boutique dit de la clinique, au final
La page de la clinique reste accessible par le lien « La clinique » du menu (ordinateur et téléphone) et du pied de page. Dans le contenu de la boutique, la clinique n'a ni rubrique ni photo ; elle y est citée de trois façons seulement :
- **le lieu du retrait** : « Retrait gratuit à la clinique vétérinaire AURA » partout où le retrait est nommé (bandeau du haut, accueil, fiche, panier, commande, confirmation, pied de page, pages Livraison, Retrait, Contact, FAQ, CGV, e-mails, bon de livraison, 9 fiches produit). L'adresse, le repère, les horaires et le téléphone ne changent pas ; le bouton « Itinéraire » ouvre de nouveau la fiche Google Maps de la clinique ;
- **la mention obligatoire** de la gamme vétérinaire, mot pour mot, là où la gamme est vendue : rayon Nutrition vétérinaire, fiches de la gamme, assistant de choix, conditions de vente, réglage `vet_range.mention` ;
- **le conseil de la clinique** (« L'équipe d'AURA Clinique Vétérinaire Hammamet est disponible pour vous conseiller au 28 741 717 », avec un lien vers la page clinique) : rayon Nutrition vétérinaire, fiches de la gamme, guides santé. Composant `VetAdvice`.

Sur l'accueil : la clinique apparaît comme lieu du retrait et dans la mention obligatoire, placée dans les deux blocs « Nutrition vétérinaire » (la tuile des rayons et la bande de la gamme), à la suite de « Les aliments Royal Canin Veterinary et Virbac Veterinary HPM s'utilisent sur recommandation de votre vétérinaire. » (précision 8). Ni conseil, ni rubrique, ni photo.

### Retiré
- Accueil : pastille « La boutique associée à AURA Clinique Vétérinaire Hammamet », section « Derrière la boutique » et sa galerie.
- Le lien « La clinique » du menu et du pied de page avait été retiré au premier jet : il est **remis** (précision 6).
- Fiches : l'étiquette « Vendu par Aura Clinique Vétérinaire » et les phrases « disponible à la clinique… » de 68 fiches (`scripts/build_catalog.py` les retire et s'arrête s'il en reste ; ni prix, ni stock, ni identifiant ne changent).
- Guides : photos de la clinique et encadré « demandez à la clinique ».
- Page clinique : la photo des deux pékinois (chien blanc et chien noir), retirée de la page et du film (7 photos, 21 s). Le reste de la page est inchangé ; ses textes viennent de `src/lib/clinic.ts` seul.

### Photos
- **Accueil, rayons, page introuvable** : les quatre premières photos (chat et chien) sont remises, d'après le commit 2ddfa950. Les quatre images tirées des photos de la clinique et `tools/site/ambiance.py` sont supprimés.
- **Guides** : cinq photos d'illustration nouvelles (litière, collier et harnais, transition alimentaire, hygiène dentaire, nutrition vétérinaire), créées avec l'outil d'images de Figma, originaux dans `design/photos/guides/`. Chacune est légendée « Photo d'illustration ».
- Le calendrier de transition alimentaire (dessiné, sans photo) passe en première section de son guide.

### Accueil
- Note manuscrite : « Commandez en quelques clics, on s'occupe du reste » (« 2 clics » aurait été inexact : il faut choisir, donner une adresse et confirmer).
- **Bandes défilantes** : elles défilaient, sauf quand l'appareil demande de réduire les animations (réglage d'accessibilité ou économie d'énergie) : elles étaient alors figées, et c'est très probablement ce que le propriétaire a vu. Elles défilent maintenant dans les deux cas, plus lentement quand les animations sont réduites, et se mettent en pause au survol, au toucher ou au clavier.
- **« Notre sélection »** : elle sortait d'un tirage automatique (une fiche par rayon, dans l'ordre du catalogue), d'où des produits de niche : croquettes Berger Allemand, aliment diététique, mangeoire pour oiseaux, cage, chatière. Elle est maintenant composée à la main, besoin par besoin, dans `src/lib/home.ts` : le repas du chat, le repas du chien, la litière, le harnais, une friandise pour chacun, l'arbre à chat, la laisse, une pâtée à petit prix, le shampooing. Règles écrites dans le code : des produits pour le plus grand nombre (ni race, ni diététique, ni dressage), une fiche par besoin, les marques de référence, des prix d'entrée à côté des produits phares. Ce n'est pas un palmarès : aucune donnée de vente n'est supposée. Les rangées « Pour votre chat » et « Pour votre chien » suivent la même méthode (le parcours de l'animal : manger, litière ou sortie, jouer, dormir), sans redite avec la sélection. Une fiche qui disparaît est remplacée par le classement du rayon.
- **Tri « Notre sélection » des rayons** : les aliments réservés à une race passent après ceux qui conviennent à tous.

### Friandises
- Plus de prix au kilo sur les friandises (cartes du rayon, fiche, comparateur). `scripts/build_catalog.py` le retire pour les rubriques « friandises » (chat et chien, 24 fiches) ; croquettes, pâtées, litières et gamme vétérinaire le gardent. Rien ne change en base : le prix au kilo n'y est pas stocké.

### Vignettes des fiches : plus de photo répétée
- **Cause** : le catalogue donne un fichier photo par format. « Bleu 1,5 cm », « Bleu 2 cm » et « Bleu 2,5 cm », ou « 2 kg », « 4 kg » et « 10 kg », pointent vers la même image enregistrée sous plusieurs noms : la fiche montrait une vignette par fichier.
- **Correction, sur tout le catalogue** : `scripts/build_image_twins.py` compare les photos de chaque fiche et écrit `data/image-twins.json`. La fiche n'affiche plus qu'une vignette par image réellement différente : (1) les fichiers identiques ou quasi identiques sont fusionnés (469 photos) ; (2) les formats d'une même couleur ou d'un même modèle qui ne diffèrent que par une mesure — largeur, longueur, poids, taille — partagent une vignette (100 photos), à condition que la teinte soit bien la même et, sans couleur déclarée, que les deux photos montrent le même emballage (une boîte et un sac, deux décors différents restent deux vignettes).
- **Résultat** : 2 105 vignettes → 1 536 ; 164 fiches allégées. Laisse Felican Premium Uni : 18 → 6 (une par couleur). Royal Canin Sterilised : 5 → 2. Harnais Julius-K9 IDC : 27 → 8 (une par couleur).
- Choisir un format affiche toujours la bonne photo, et la vignette de sa couleur est mise en évidence. Aucun fichier supprimé, rien ne change en base ni dans les prix.
- Contrôle à l'œil sur planches : regroupements ajoutés et paires encore proches. Deux réglages d'abord trop larges ont été resserrés après relecture (ils cachaient une boîte derrière un sac, un panier bleu marine derrière un bleu clair, la friandise au bœuf derrière celle au poulet).
- **Limite assumée** : des saveurs ou modèles différents dont les emballages se ressemblent beaucoup (pâtée poulet / lapin, sauce / gelée) gardent chacun leur vignette : ce sont des photos différentes.
- **À relancer après tout ajout de photos** : `npm run twins`.

### Base réelle
- Fiches : étiquettes, blocs de description et descriptions courtes des 68 fiches mis à jour ; 9 fiches disent « retrait à la clinique vétérinaire AURA ».
- Réglages : `pickup.location` vaut « Clinique vétérinaire AURA, avenue Assad Ibn El Fourat (route touristique, en face du Radisson Blu), Hammamet, 7j/7 de 9h à 20h » ; `vet_range.mention` garde la mention obligatoire.
- Fonction `send-emails` republiée deux fois (version 6) : l'e-mail de bienvenue n'a plus la phrase « associée à la clinique » ; les e-mails nomment le retrait « à la clinique vétérinaire AURA ».
- Laissé tel quel : l'historique (journal d'audit, e-mails déjà mis en file pour la commande de test AP-261202-0001, annulée par le propriétaire le 03/12).

### Résultats
- Types : sans erreur. 65 parcours sur 65, dont quatre nouveaux : « Boutique et clinique » (la clinique n'est citée que pour le retrait, la mention obligatoire et le conseil vétérinaire ; aucune photo d'elle hors de sa page ; mention et conseil présents là où ils sont attendus, absents de l'accueil), « Bandeaux défilants » (mouvement mesuré, y compris en animations réduites), « Friandises : pas de prix au kilo » et « Notre sélection est composée par besoin » (besoins couverts, autant pour le chat que pour le chien, aucun produit de niche, pas de redite entre les trois rangées).
- Base : 332 assertions, 0 échec. E-mails : 41 contrôles. Liens et boutons sur tous les appareils : relancés par le contrôle automatique de GitHub à chaque publication.
- Captures relues sur ordinateur et téléphone : accueil, sélection, rayons, friandises, rayon et fiche de la gamme vétérinaire, guides, contact, retrait, page introuvable, clinique, pied de page.
- **Défauts trouvés à la relecture, corrigés** : la note manuscrite se coupait mal sur téléphone ; « Julius-K9 » se coupait en deux lignes ; l'e-mail de bienvenue invitait à « répondre à cet e-mail » alors qu'aucune adresse de réponse n'est réglée (phrase retirée) ; le bloc « conseil de la clinique » empêchait la construction du site (un fichier réservé au serveur importé côté navigateur).

- **04/12, après remise du lien « La clinique » et tri des vignettes** : types sans erreur ; 66 parcours sur 66, dont un nouveau, « Fiche produit : une vignette par photo réellement différente » (laisse : six vignettes, une par couleur ; Royal Canin Sterilised : deux ; choisir un format garde la bonne photo et la bonne vignette active ; sur tout le catalogue, aucune vignette répétée). Le parcours « Boutique et clinique » vérifie maintenant que le lien « La clinique » est présent dans le menu et le pied de page de chaque page, et absent du contenu de l'accueil. E-mails : 41 contrôles. Menu relu de 1 024 à 1 440 px de large et sur téléphone : rien ne déborde.
- **04/12, après le changement du texte « Nutrition vétérinaire » de l'accueil** : 66 parcours sur 66 (le parcours « Accueil » vérifie que les deux blocs portent la nouvelle phrase et la mention obligatoire, et que « Des aliments formulés » a disparu). Liens et boutons de la version précédente : 23 contrôles de parcours, 13 827 éléments sur 6 appareils, aucun défaut. Blocs relus en captures sur ordinateur et téléphone.

### Non vérifié
- Le bouton « Itinéraire » jusqu'à Google Maps (hôte non joignable d'ici).
- Les bandes défilantes sur le téléphone du propriétaire : à regarder sur l'adresse de test.

### À savoir
- Deux fiches Royal Canin (Medium Adult, Maxi Adult) ont pour photo principale un sac « Sterilised » : la photo ne correspond pas exactement au nom. Elles ne sont pas dans les rangées de l'accueil ; à corriger quand une photo du bon sac sera fournie.

### Reste côté propriétaire
- Inchangé : numéro WhatsApp, adresse e-mail qui reçoit les commandes, protection contre les mots de passe compromis, identité légale, seuil de livraison offerte, tarifs au-delà de 5 kg.

## 28/12/2026 — Session 14 : copie sur Drive, spec-kit

- **Copie de sécurité** du site (version d18fab6e, 4 801 fichiers) dans le Drive du propriétaire, dossier « AURA PET SHOP – sauvegarde du site » : 26 archives et une notice. Elle ne se met pas à jour seule ; la référence reste ce dépôt.
- **spec-kit 1.5.1** ajouté à la demande du propriétaire, depuis l'étiquette officielle `v1.5.1` de github/spec-kit : 9 compétences dans `.claude/skills/`, modèles et scripts dans `.specify/`. Fichiers relus avant l'ajout : aucun accès réseau, aucun déclencheur automatique. Scripts essayés dans une copie. Site reconstruit avec et sans : 670 pages, même feuille de style.
- **Constitution 1.0.0** (`.specify/memory/constitution.md`) : sept principes tirés des consignes du propriétaire (clinique et mention obligatoire, aucune donnée inventée, prix exacts et « sur commande », rien de confidentiel dans le dépôt, accord du propriétaire, photos, vérifications). Chaque plan spec-kit est contrôlé contre ces règles.
- **Écart trouvé en l'écrivant, non corrigé** : les rayons `/chat/alimentation-veterinaire/` et `/chien/alimentation-veterinaire/` n'affichent ni la mention obligatoire ni le conseil de la clinique ; l'assistant « Trouver la bonne alimentation » affiche la mention, pas le conseil.

## 28/12/2026 — Session 15 : analyse complète du projet, puis corrections lot par lot

Demande du propriétaire : avant de compléter le site, une analyse de A à Z par une équipe de spécialistes, des décisions prises après discussion, puis des corrections « phase par phase, sans commettre de fautes » ; lui contrôle.

### Analyse (aucune modification du site)
- Neuf spécialistes en lecture seule : développeur, sécurité et base, UX/UI, parcours client, e-commerçant, commercial, marketing, données du catalogue, Figma ; plus une mesure de vitesse. 220 constats, environ 35 problèmes distincts.
- Contre-expertise : 39 constats rejoués par un critique (29 confirmés, 9 exagérés, aucun faux). Cinq blocages retenus avant l'ouverture : frais de livraison (77 % des formats sans poids), personne prévenu d'une commande, site réel jamais essayé de bout en bout, « note interne » envoyée au client, fiches dont la photo contredit le nom.
- Le rapport complet (page privée du propriétaire) n'est pas versionné : il décrit des faiblesses à corriger, et ce dépôt est public.
- Décisions du propriétaire : avancer sur tout ce qui ne dépend pas de lui ; pour la livraison, partir des tarifs publics des transporteurs tunisiens ; refaire avec ElevenLabs, à partir des originaux, les photos produit de qualité insuffisante.

### Lot 1 — corrections du site, sans toucher à la base
- **Administration, écran Commande** : le champ « Note interne (visible par l'équipe) » partait en réalité au client (e-mail, compte, page de suivi). Il s'appelle « Message au client », avec une phrase qui le dit.
- **Compte d'équipe** : « Mon compte », la commande et les favoris lisaient les lignes de tous les clients (les droits de l'équipe ouvrent tout). Chaque lecture, modification et suppression du compte est limitée à la personne connectée (`src/lib/backend/supabase.ts`).
- **Fiche produit sur téléphone** : « Choisissez une option » s'affichait sous l'écran ou derrière la barre d'achat sur les fiches à nombreux formats. Le message est en tête de la liste, et la page s'y arrête.
- **Format sans photo** (24 formats dans des fiches à plusieurs formats) : la fiche et le panier affichent « Photo d'un autre modèle de la gamme » ; le texte alternatif n'annonce plus un coloris que la photo ne montre pas.
- **Saisies** : téléphone envoyé à la base sous la forme qu'elle attend (commande, suivi, annulation) ; code postal contrôlé (4 chiffres ou rien) à la commande et dans les adresses ; en retrait, aucune adresse n'est envoyée ; destinataire exigé dans une adresse.
- **Pannes** : quand la base ne répond pas, l'espace client dit « Ces informations n'ont pas pu être chargées » avec « Réessayer », au lieu de « Aucune commande pour le moment ». Pages d'erreur en français (`error.tsx`, `global-error.tsx`). Un lien de rayon au filtre inconnu ne casse plus la page.
- **Connexion** : un lien « retour » piégé ne peut plus conduire hors de la boutique après la connexion.
- **Gamme vétérinaire** : la mention obligatoire et le conseil de la clinique figurent sur les rayons `/chat/alimentation-veterinaire/` et `/chien/alimentation-veterinaire/` ; l'assistant propose aussi le conseil.
- **Vérifié** : types sans erreur ; 68 parcours sur 68, dont deux nouveaux (message de choix visible sur téléphone et format sans photo ; saisies et liens abîmés, avec les quatre formes de lien de retour piégé) ; 40 contrôles des e-mails ; 332 contrôles de la base ; 23 contrôles de parcours sur tous les appareils ; 13 839 liens, boutons et champs sur 6 appareils. Captures relues : fiche Julius-K9 sur téléphone, panier, rayon vétérinaire du chat.
- **Non vérifié** : le compte d'équipe et les saisies refusées ne se rejouent que sur la vraie base ; la correction est contrôlée par lecture du code (essai qui échoue si une lecture du compte n'est plus limitée à la personne connectée). L'écran Commande de l'administration ne s'ouvre pas en démonstration : le nouveau libellé est contrôlé dans le code.
- **À savoir** : `josera-help-alimentation-dietetique-pour-chat-2-kg` est rangé dans le rayon vétérinaire du chat sans être marqué « gamme vétérinaire » : question posée au propriétaire.

### Suite prévue, lot par lot
2. Protections dans la base (numéro de commande non devinable, limites). 3. Frais de livraison, à partir de la grille publique d'Intigo (8,56 DT jusqu'à 5 kg, 10,70 DT de 5 à 20 kg, 16,05 DT de 20 à 50 kg, taxes comprises ; First Delivery ne publie pas ses prix). 4. Catalogue. 5. Alerte de commande et répétition générale en réel. 6. Photos produit.

### Lot 6 — photos produit : analyse et premier lot
Demande du propriétaire : analyser toutes les photos ; quand l'une n'est pas bonne, chercher celle du fabricant et en générer une de très belle qualité avec ElevenLabs.
- **Analyse des 2 254 photos** : 355 viennent d'un original de moins de 400 px (Felican 154, Camon 84, sans marque 51, Virbac 26, Pawgether 16), dont 87 photos principales de fiche. 258 sont des accessoires, 97 des emballages qui portent du texte.
- **Essais avant de choisir** (mêmes trois images) : l'agrandissement fidèle n'apporte presque rien (l'original ne contient pas les détails) ; la recréation par IA est fidèle et nette sur les accessoires, mais invente les petits textes des emballages (« Crispy Rolls in 1 delicious flavours » au lieu de 3, lignes de charabia). Modèle retenu pour les accessoires : Nano Banana 3, en 2 048 px, fond blanc.
- **Règle inscrite dans la constitution (1.1.0)** : recréation par IA pour les accessoires sans texte seulement, comparée à l'original, tracée dans `data/photos-recreees.json` ; jamais pour un emballage, dont la photo doit venir du fabricant.
- **Premier lot publié : 7 photos principales** (gamelle double et rouleau anti-poils Felican ; fontaine, gourde, jouet interactif, maison de toilette et distributeur Pawgether), chacune comparée à son original. Une copie exacte de la photo de la fontaine reprend la même image.
- **Limite** : les crédits ElevenLabs du mois couvrent environ 60 photos de plus à cette qualité, pas les 258. Ordre retenu : les photos principales d'abord.
- **Reste à faire** : la suite des accessoires ; les 97 emballages, pour lesquels il faut les photos des fabricants (Virbac, 8in1, Royal Canin, Josera) ; les 113 photos à fond non blanc.


### Lot 6 — photos produit : deuxième et troisième lots (20 photos)
Demande du propriétaire : « Continuer les photos ».
- **20 photos principales d'accessoires recréées** (les plus petites d'abord, originaux de 170 à 225 px) : jouets en corde, balles distributrices, gourdes Walky, os Denta Fun, balle Toothcleaner, plumeaux, cage Bracco Travel, gamelles (anti-glouton, Bunny, double inox, base détachable, Color Inside, Lifter, support 2 gamelles, Wooden, Yummy), niche Ring, os Extreme, jouets en latex, filtres de fontaine. Chacune comparée à son original sur une planche côte à côte : même produit, mêmes couleurs, même disposition.
- **Bannière du fournisseur retirée** de la photo des jouets en latex (l'original la portait au-dessus des jouets).
- **Copies exactes** : 9 autres fichiers montraient exactement la même image (autres tailles de la même gamelle, par exemple) ; ils reprennent la photo recréée, pour qu'une fiche ne montre pas la même photo en net et en flou. Registre : `data/photos-recreees.json` (27 photos, 10 copies).
- **Crédits** : le tarif réduit de l'offre de lancement est épuisé (50 images) ; une photo en 2 048 px coûte désormais 458 points, 305 en 1 024 px. Le propriétaire demande d'économiser les points (21 249 restants) : les prochaines photos se feront en 1 024 px, les photos principales seulement.
- **Contrôles** : construction du site sans erreur, parcours « une vignette par photo réellement différente » réussi.

### Lot 6 — photos produit : quatrième lot (9 photos, réglage économe)
Consigne du propriétaire en cours de route : économiser les points ElevenLabs (environ 20 000 restants).
- **Devis avant de dépenser** (gratuit) : le même modèle en 1 024 px coûte 305 points au lieu de 458 ; les autres modèles ne sont pas moins chers. Un essai sur une photo a confirmé que 1 024 px reste net à l'écran : c'est le réglage retenu.
- **Tri des 20 photos principales restantes** avant toute dépense : 8 sont des produits sous carte ou emballage imprimé (Camon, Record, PetSafe), donc jamais recréés par IA ; la poussette (vrai chien et logo) et un collier (logo sur la boucle) sont écartés aussi ; la peluche cochon (320 px, plein cadre) passe déjà correctement. Restaient 9 accessoires sans texte.
- **9 photos recréées** : gamelle anti-fourmis, gamelle décorée, conteneur Crocky (le mot « SLURP » et le dessin figurent bien sur l'original), gamelles à nervures et classiques, trois harnais Camon, sac de transport. Toutes comparées à l'original. Réserve notée : sur la gamelle décorée, les silhouettes roses sont redessinées plus nettement que sur l'original de 250 px (même décor, même emplacement).
- **Incident sans frais** : la session a redémarré pendant le lancement ; trois générations étaient incertaines. Le compteur de points et l'état du projet ElevenLabs ont été vérifiés avant de les relancer : rien n'a été payé deux fois.
- **Copies** : 11 fichiers de plus montrant le même cliché reprennent la photo nette (dont la gamelle classique 0,9 L, dont l'original de 376 px était coupé sur le bord). Registre : 36 photos, 21 copies.
- **Contrôles** : construction sans erreur, vérification des types, parcours des vignettes réussi, 36 fiches ouvertes dans un navigateur sans image cassée.
- **Points** : 9 × 305 = 2 745 dépensés sur ce lot ; il en reste environ 18 800. Les photos principales d'accessoires sans texte sont toutes faites. Arrêt des dépenses ici, sauf demande du propriétaire.

### Lot 6 — photos d'emballage : photos officielles du fabricant (Virbac, 25 photos)
Demande du propriétaire : passer aux photos des fabricants pour les emballages (aucun point ElevenLabs).
- **Accès** : un environnement personnel « Aurasite » a été créé avec l'accord du propriétaire ; il reprend les sites déjà autorisés et ajoute fr.virbac.com et uk.virbac.com.
- **Constat** : nos photos Virbac de 210 px venaient des vignettes du site français de Virbac (fichiers « …_210.png »). Le site britannique de Virbac publie les mêmes emballages en très haute définition (jusqu'à 3 508 px).
- **25 photos remplacées** par la photo officielle : Nutri-Plus Gel et 24 emballages Veterinary HPM (croquettes chien et chat, gamme clinique D, G, J, KJ, U, W, sachets). Chaque paire a été comparée à l'écran : même produit, même numéro de gamme, même espèce. Aucune recréation par IA. Sources inscrites dans `data/photos-fabricant.json`.
- **Écart signalé, fiche laissée telle quelle** : « Virbac Veterinary HPM Weight Loss & Diabetes – Chien 12 kg » porte la photo d'un autre aliment (« Weight Loss & Control », n° 2). Nom ou photo : c'est au propriétaire de dire lequel est vendu.
- **Effet sur les vignettes** : la photo « Advanced Kidney & Joint » n'est plus confondue avec « Early Kidney & Joint » (les photos floues se ressemblaient trop).
- **Contrôles** : construction sans erreur, parcours des vignettes réussi, 20 fiches ouvertes dans un navigateur sans image cassée.
- **Reste** : emballages 8in1 (8), Royal Canin (4), Josera (3), produits Camon sous carte (6) et friandises sans marque (48), pour lesquels il faudra autoriser d'autres sites de fabricants.

### Lot 2 — protections dans la base (appliqué au vrai projet)
Suite de l'analyse (constats SEC-01, SEC-02, SEC-06, SEC-07) et de l'accord de l'équipe : ne rien retirer au client, retirer la devinette et les envois en masse, sans CAPTCHA.
- **Numéro de commande non devinable** : six caractères au hasard à la place du compteur (`AP-261229-Q4H687`). L'ancien compteur permettait de retrouver la commande d'un tiers en quelques essais et de compter les commandes du jour. La commande d'essai AP-261202-0001 garde son numéro, sans aucun changement.
- **Suivi par téléphone** : dix essais manqués par heure, puis refus ; le lien de suivi reste utilisable.
- **Commandes de visiteurs** : adresses de sites refusées dans le prénom, le nom, la ville et l'adresse (dit aussi sur la page de commande, avant l'envoi) ; plafonds par adresse e-mail et par connexion ; pendant un afflux anormal, la commande est gardée, marquée « À vérifier » dans l'administration, et n'envoie aucun e-mail automatique.
- **Alertes de retour en stock** : plus de doublon pour un visiteur, plafonds par adresse, par article et par connexion.
- **Contact** : le plafond commun de 120 messages, qui permettait de verrouiller le formulaire pour tout le monde, est remplacé par une limite par connexion ; un client connecté n'est jamais refusé.
- **Vie privée** : l'adresse de connexion n'est jamais gardée ; seule son empreinte l'est, un jour au plus.
- **Choix techniques** : six caractères plutôt que cinq, pour que l'annulation par téléphone n'ait pas besoin d'un compteur d'essais (une erreur annule l'enregistrement de l'essai) ; garde-fous posés en déclencheurs, pour ne pas réécrire la fonction de commande.
- **Écarté pour l'instant** : la limite de longueur de la recherche (SEC-09) et le second projet Supabase pour les essais (SEC-05), à traiter avec la répétition générale.
- **Vérifié** : base d'essai, 411 assertions dans 8 fichiers, 0 échec (79 nouvelles) ; migration rejouée deux fois sans effet ; types sans erreur ; 68 parcours sur 68 ; 41 contrôles d'e-mails. Sur le vrai projet : déclencheurs et réglages en place, exemple de numéro conforme, empreinte de connexion bien reçue par l'API, lignes d'essai retirées, commande d'essai et historique inchangés.
- **Non vérifié** : aucune vraie commande n'a été passée sur le vrai projet avec le nouveau numéro (cela créerait une commande réelle) ; ce sera fait lors de la répétition générale du lot 5.

### Lot 6 — photos des fabricants : 8in1, Josera, Camon (38 photos)
Règle donnée par le propriétaire : si la photo du fabricant fait au moins 1 000 px, la mettre directement ; sinon ElevenLabs peut servir à la remettre en bonne qualité. Aucun point ElevenLabs dépensé sur ce lot.
- **Accès** : camon.it, www.8in1.eu, www.josera.fr et www.royalcanin.com ajoutés à l'environnement « Aurasite » avec l'accord du propriétaire. Le site de Royal Canin refuse les accès automatiques : ses 4 photos restent à faire autrement.
- **8in1 (8 photos)** : emballages officiels de 1 600 px (Flavours, Meaty Treats, Tasties), identiques aux nôtres.
- **Josera (2 photos)** : JosiDog Active 900 g et Master Mix 900 g. Nos photos montraient le carton de 5 sachets ; la photo officielle reprise est celle du sachet de 900 g, dont le code-barres est exactement celui de notre fiche. Hauteur du sachet : 835 px (pas de version plus grande sur le site).
- **Camon (28 photos)** : les photos officielles ont été comparées automatiquement aux nôtres, puis vérifiées une à une à l'écran ; 28 sont le même cliché en grand (harnais Bicolor, colliers DoublePremium rose/gris, harnais à double réglage, sacs et sacs à dos, colliers pour chat, set de 6 colliers pour chiots, harnais fantaisie). Pour le harnais à double réglage et un lot de colliers pour chat, la version officielle la plus grande montre le produit à côté de son emballage.
- **Écarts relevés, laissés tels quels** : « JosiDog Junior 900 g » montre un carton de Junior Sensitive, et Josera ne publie pas de photo du sachet Junior 900 g ; le format « Sac à dos - Bleu 38x25x35 » (Camon) montre un chariot vert. À trancher avec le propriétaire (lot 4).
- **Reste chez Camon** : 47 photos dont le cliché officiel est différent du nôtre (autres couleurs de harnais, laisses, câble d'attache, colliers) : correspondance à faire à la main, couleur par couleur.
- **Contrôles** : construction sans erreur, parcours des vignettes réussi, 32 fiches ouvertes dans un navigateur sans image cassée. Registre `data/photos-fabricant.json` : 63 photos.

### Lot 6 — Camon, seconde passe : 17 photos officielles et 9 recréations (38 fichiers)
- **17 photos officielles de plus**, associées à la main puis vérifiées à l'écran : laisses de la ligne Bicolor (3 couleurs, 6 fichiers, 1 360 px), câble d'attache (3 fichiers), deux sacs de transport, six lots de colliers pour chat (élastique réfléchissant, Glow in the dark, Fishbone, Cuori, décorés A et B).
- **9 recréations ElevenLabs** (1 024 px, 305 points chacune, soit 2 745 points) pour les couleurs que Camon ne publie pas : colliers DoublePremium orange/bleu et rouge/bleu, harnais DoublePremium orange/bleu et rose/gris, harnais à nœud bleu, harnais avec laisse en corde, trois laisses DoublePremium. Elles servent 21 fichiers (les formats d'une même couleur partageaient la même photo). Chacune comparée à l'original ; le logo de la boucle des colliers a été relu en pleine résolution (« CAMON We love pets », correct).
- **Laissées telles quelles** (9 fichiers) : produits sous carte imprimée sans photo officielle correspondante (harnais à double réglage noir, ensemble harnais et laisse rose, laisse réglable imprimée, deux lots de colliers pour chat).
- **Écart relevé** : le format « Bondi foncé 15x1200 » de la laisse montre une laisse crème (la photo officielle crème a été reprise à l'identique ; libellé à vérifier avec le propriétaire).
- **Points ElevenLabs** : il en reste environ 15 750.
- **Contrôles** : construction sans erreur, parcours des vignettes réussi, les 25 fiches Camon ouvertes dans un navigateur sans image cassée. Registres : 80 photos officielles, 45 recréations et 33 copies.

### Lot 6 — friandises « sans marque » : ce sont des produits Camon (31 photos officielles)
- **Constat** : les 48 friandises classées sans marque dans le catalogue portent toutes le logo Camon sur leur emballage. Leurs photos officielles se trouvent donc sur camon.it.
- **31 photos remplacées** par l'emballage officiel (896 à 1 700 px) : la comparaison automatique a proposé des candidates, puis chaque paire a été vérifiée à l'écran avec le nom italien de la page Camon en regard de notre libellé (par exemple « stick di coniglio e anatra » pour « Lapin & canard »). Registre : 111 photos officielles.
- **16 laissées telles quelles**, faute de correspondance certaine : seaux Snack Box 500 g (une seule photo officielle pour cinq saveurs), os noués et rolls à l'unité, saucisses, filets et strips de poulet, lot de 100 bâtonnets, « petits triangles à l'agneau ».
- **À signaler au propriétaire (lot 4)** : la marque Camon manque sur ces 48 fiches ; neuf d'entre elles sont des friandises pour chat (un chat figure sur l'emballage, « per gatti ») rangées dans des fiches « pour chien » ; « Cubes de cheval » montre désormais le nouvel emballage du même produit.
- **Écartés** : le site du fournisseur n'a pas d'images plus grandes que les nôtres ; le site de Royal Canin refuse les accès automatiques (4 photos non faites).
- **Contrôles** : construction sans erreur, parcours des vignettes réussi, fiches concernées ouvertes dans un navigateur sans image cassée.

### Lot 6 — accessoires : 12 recréations de plus (24 fichiers)
- **Choix économe** : il reste 118 images d'accessoires différentes à refaire (environ 36 000 points en 1 024 px), bien plus que les points disponibles. Ont été faites d'abord celles qui servent plusieurs formats et trois photos d'articles de promenade très petites (128 à 224 px) : gamelles inox (lot de trois, à accrocher, décorées, soucoupe pour chiots), conteneur Crocky, fontaine Pawgether à piles, distributeur et sacs Walky, distributeur Record gris.
- **12 recréations, 24 fichiers**, chacune comparée à l'original (3 660 points). Sur la fontaine, la petite marque imprimée de l'original n'a pas été reproduite plutôt que d'être inventée.
- **Écartés** : le bac à litière « 3 en 1 » (image en schéma, avec flèches), la laisse Flexi (logo de marque), les produits sous carte.
- **Reste** : environ 106 images d'accessoires Felican et Pawgether de 150 à 320 px, à programmer quand les points seront renouvelés.
- **Points ElevenLabs** : environ 12 100 restants.
- **Contrôles** : construction sans erreur, parcours des vignettes réussi, les 85 fiches dont une photo a été refaite ouvertes dans un navigateur sans image cassée. Registres : 111 photos officielles, 57 recréations et 45 copies.

### Lot 3 — frais de livraison
Consigne du propriétaire : prendre pour l'instant les prix existants en Tunisie (Intigo, First…). Accord de l'équipe : ne jamais inventer un poids ; classer les rayons en « petit colis ordinaire » ou « à confirmer ».
- **Avant** : un seul tarif (9 DT jusqu'à 5 kg) et des frais « à confirmer » dès qu'un article n'avait pas de poids : 418 formats sur 2 301 seulement avaient des frais calculés.
- **Classe d'expédition** : 31 rayons sur 47 sont déclarés « petit colis ordinaire » (colliers, jouets, friandises, gamelles, hygiène, santé…), avec 8 fiches volumineuses qui en sortent (conteneurs à croquettes, parc, tunnel d'agility…) et 2 petites fiches ajoutées. Un article sans poids de ces rayons compte pour 0 g : le poids reste inconnu en base. Source : `data/shipping-classes.json` ; liste lisible : `docs/livraison-classement.md`.
- **Grille provisoire au-dessus de 5 kg** : 10,700 DT de 5 à 20 kg, 16,050 DT de 20 à 50 kg (tarif public d'un transporteur tunisien, taxes comprises). Le 9 DT jusqu'à 5 kg ne change pas. Au-delà de 50 kg, ou pour un article volumineux : à confirmer par téléphone, comme avant.
- **Résultat** : 1 709 formats sur 2 301 (74 %) ont maintenant des frais annoncés dès le panier ; 592 restent à confirmer (arbres à chat, cages, couchages, bacs et litières, sacs de transport, sacs de croquettes sans poids lisible).
- **Livraison offerte** : la même règle partout (seulement quand un tarif s'applique) ; le panier ne promet plus la gratuité quand les frais sont à confirmer, et l'écran Réglages ne dit plus « quel que soit le poids ».
- **Textes du site** mis en accord : fiche produit, panier, commande, page Livraison, FAQ, accueil.
- **Poids de la commande** : il n'est enregistré que si tous les articles sont pesés.
- **Non fait, faute de données** : délai de livraison annoncé, tarifs par gouvernorat, règle pour les colis refusés. Ce sont des décisions du propriétaire.
- **À valider par le propriétaire** : le classement des rayons, et les deux tarifs provisoires dès que le contrat du transporteur est connu.
- **Appliqué au vrai projet et contrôlé** : fonction de calcul identique à celle des tests (même empreinte), 31 rayons classés, 10 fiches en exception, grille 9 / 10,700 / 16,050 DT ; dix devis demandés comme un visiteur donnent les montants attendus ; la commande d'essai AP-261202-0001 est inchangée.

### Nouvelle phase demandée par le propriétaire : disponibilité liée au stock du fournisseur (lot 7)
Demande du 29/12 : que la disponibilité de nos produits suive automatiquement le stock du fournisseur, lu sur son site de commande.
- **Constat** (lecture seule, deux fiches consultées) : le site du fournisseur donne la quantité disponible sans connexion ni mise au panier. C'est le nombre qui bloque le bouton « + » de son panier. Aucun compte, aucun mot de passe et aucun panier d'essai ne sont donc nécessaires.
- **Déjà en place chez nous** : le lien entre chacun de nos 2 301 formats et la fiche du fournisseur (fichier privé, hors dépôt), l'état « disponible chez le fournisseur » et l'historique des changements de disponibilité dans la base.
- **À décider par le propriétaire avant de construire** : le libellé montré au client (la règle du projet interdit « en stock » pour du stock fournisseur), le rythme des relevés, et prévenir le fournisseur.
- **Rien n'est construit à ce stade.**

### Lot 7 — disponibilité liée au stock du fournisseur (construction)
Le propriétaire a choisi ce lot et validé les règles proposées.
- **Lecture** : la quantité est lue sur le site du fournisseur comme le fait sa propre page, sans compte, sans mot de passe, sans panier. Vérifié sur 30 fiches : 22 avec du stock, 8 à zéro. Découverte utile : une requête mal comprise répond « zéro partout, prix zéro » ; elle est refusée au lieu d'être lue comme une rupture (une vraie rupture garde son prix).
- **Règle** : quantité > 0 → « Disponible sur commande », plafonnée à cette quantité ; zéro → « En rupture », non commandable. Jamais « en stock ».
- **Ce qui n'est jamais touché** : le stock AURA et les articles mis « Temporairement indisponible » ou « N'est plus commercialisé » par l'équipe.
- **Prudence** : une lecture ratée ne change rien ; site injoignable = lot reporté ; un lot presque entièrement à zéro d'un coup = lot mis de côté, signalé dans l'administration.
- **Rythme** : 40 articles toutes les 5 minutes, soit les 2 256 articles suivis relus en 5 heures environ. Le rythme est imposé par la base : appeler la fonction plus souvent ne lit rien de plus.
- **Panier** : impossible de commander plus que la quantité relevée (message clair, bouton « + » bloqué).
- **Alerte « prévenez-moi »** : défaut corrigé au passage. Elle ne partait que pour un retour « en stock » AURA ; elle part maintenant aussi quand une rupture prend fin, avec le titre « De nouveau disponible ».
- **Administration** : rubrique « Stock du fournisseur » dans Réglages (chiffres, dernier relevé, lectures en échec, mise en pause).
- **Confidentialité** : ni le nom ni l'adresse du fournisseur dans le dépôt public ; quantités relevées dans une table privée.
- **Tests** : 52 assertions SQL nouvelles (490 au total, 10 fichiers), 12 essais de la lecture sur un faux site (pannes, session expirée, page modifiée), 1 modèle d'e-mail de plus (42).
- **Livré en pause** : le relevé ne démarre qu'après activation et un premier essai surveillé sur la vraie base.
- **Point soulevé par le propriétaire, tranché** : il pensait que la vraie limite de quantité ne se voyait qu'une fois connecté à son compte. Six articles lui ont été soumis (quantités lues sans compte : 2, 6, 7, 10, 0 et 343) ; il a comparé avec son compte et confirme les mêmes quantités. Le compte n'est donc pas nécessaire.

### Lot 7 — mise en service du relevé (nuit du 29/12, avec l'accord du propriétaire)
Le propriétaire a donné toutes les autorisations pour terminer seul, en laissant pour le lendemain ce qui demande une décision de sa part.
- **Mise à jour automatique par GitHub inactive** : les deux accès Supabase ne sont pas saisis dans GitHub, l'étape « Base Supabase » se termine sans rien faire. La migration et la fonction ont donc été installées à la main sur la vraie base ; chaque fonction a la même empreinte que le fichier testé.
- **Fonction déployée** (`sync-supplier-stock`, version 1) : sans clé, refus ; en pause, elle répond « en pause » sans rien lire.
- **Premier relevé surveillé** : 5 articles, puis un lot automatique de 40 en 30 secondes, sans aucun échec. Onze lectures recoupées une à une avec une lecture directe du site : toutes exactes.
- **Constat** : près d'un article sur deux est réellement à zéro chez le fournisseur (23 sur 45). Le garde-fou réglé à 60 % se serait déclenché à tort sur un lot ordinaire : il est relevé à 90 % (réglage `supplier_stock.max_off_share_percent`), ce qui continue d'arrêter une panne du site (tout à zéro).
- **Relevé actif** : 40 articles toutes les 5 minutes. Le premier tour complet des 2 256 articles prend environ 5 heures.
- **Reste à faire** : la fonction d'envoi des e-mails n'a pas été redéployée. Tant qu'elle ne l'est pas, l'e-mail « prévenez-moi » d'un article revenu chez le fournisseur garde l'en-tête « De retour en stock » (l'objet, lui, dit déjà « De nouveau disponible »). Sans effet aujourd'hui (aucune alerte en attente, boutique non lancée) ; à faire avec les e-mails du lot 5.

### Lot 4 — catalogue (nuit du 29/12)
Règle suivie : ne corriger que ce qui est prouvé par le projet ; tout le reste est listé pour le propriétaire dans `docs/catalogue-a-trancher.md`.
- **Fiches dont la photo et le nom se contredisent** : la planche des 35 cas de l'analyse a été refaite avec les photos actuelles. Un cas est réglé (JosiDog Active 900 g). 39 formats où l'article lui-même est douteux (autre espèce, autre objet, autre quantité, autre formule) sont passés « Temporairement indisponible » dans la vraie base : ils ne peuvent plus être commandés, et le relevé du stock fournisseur n'y touche pas. Les écarts de marque, de couleur ou de présentation restent en vente. Le propriétaire tranche ligne par ligne.
- **Références d'achat visibles** : 10 descriptions affichaient « Référence fournisseur », « Réf. … — EAN … » ou un code-barres. Elles sont nettoyées à la génération, qui s'arrête désormais si le mot « fournisseur » reste dans un texte public.
- **Libellés** : 119 fautes de frappe sûres corrigées par règles (`data/label-fixes.json`) ; la liste « choix » et les textes alternatifs des photos reçoivent les mêmes corrections. Les mots étrangers et les libellés douteux ne sont pas touchés.
- **Sacs « + kg gratuits »** : 5 formats comptent maintenant les kilos offerts (poids et prix au kilo).
- **Marques** : 17 fiches sans marque en reçoivent une, sur preuve (`data/corrections.json`) ; 6 marques nouvelles. 36 fiches restent sans marque.
- **Indicateur vétérinaire** : ajouté à Josera Help. **Filtre « Chat stérilisé »** : 10 fiches ajoutées.
- **Vraie base mise en accord**, sans recopier de textes à la main : les mêmes règles y sont appliquées, puis l'empreinte du résultat est comparée à celle du fichier (libellés, choix, poids, couleurs, descriptions : identiques). Un écart existait déjà sur la table des photos (4 527 lignes en base, 4 524 dans le fichier) : à reprendre lors de la répétition générale.
- **Non fait, car c'est au propriétaire de décider** : prix des lots, 29 formats désignés par une référence, mots à traduire, fiches à scinder par marque.
- **Contrôle GitHub du lot 7 en échec, corrigé** : le test du relevé tirait ses identifiants au hasard ; une fois sur seize, l'ordre du premier lot faussait une vérification (« article bloqué par l'équipe »). Le défaut était dans le test, pas dans la fonction. Les identifiants sont maintenant fixes ; trois passages de suite donnent 492 assertions réussies.
- **Un parcours du site ajusté** : « ajout rapide au panier » prenait la première fiche à format unique du catalogue ; avec les marques retrouvées, elle n'était plus sur la première page de son rayon. Le test choisit maintenant une fiche affichée dès la première page.

### Lot 5 — être prévenu d'une commande (partie faisable sans le propriétaire)
- **Alerte dans l'administration** : le nombre de commandes à traiter est relu chaque minute, même quand l'onglet est en arrière-plan. Il s'affiche en pastille sur « Commandes » et dans le titre de l'onglet ; quand il augmente, deux notes brèves retentissent (produites par le navigateur, aucun fichier son). Un bouton du menu coupe ou rétablit le son.
- **E-mail à l'équipe** : il existe déjà (modèle « Nouvelle commande ») mais ne part pas, car l'adresse de l'équipe n'est pas renseignée. C'est au propriétaire de la donner.
- **Reste, en attente du propriétaire** : la répétition générale en mode réel sur une base séparée (il faut un second projet Supabase), les accès Supabase à saisir dans GitHub pour que la base et les fonctions se mettent à jour toutes seules, le redéploiement de la fonction d'envoi des e-mails, la mise en ligne à blanc sur Hostinger.

### Vérification en conditions réelles et clôture de la nuit
- **Site relié à la vraie base, en lecture seule** (aucune commande passée) : sur un article limité à 5 chez le fournisseur, le bouton « + » s'arrête à 5 et le message « Quantité maximale disponible pour le moment : 5 » s'affiche ; un article à zéro est « En rupture », non commandable, avec « prévenez-moi » ; un article bloqué par l'équipe est « Temporairement indisponible » ; le panier refuse 9 pour 5 avec un message clair. Aucune erreur dans le navigateur.
- **Relevé du stock** : au moment de ce contrôle, 11 passages, 405 articles lus, aucun échec, aucun lot mis de côté.
- **Laissé au propriétaire** : tout ce qui demande son avis est réuni dans `docs/decisions-proprietaire.md`.

### Relevé du stock : constat après le premier tour complet (29/12, 11 h 28 UTC)
Contrôle de suivi programmé pendant la nuit, sans autre changement.
- **Fonctionnement** : 110 passages depuis la mise en service, 4 365 lectures (presque deux tours complets), aucun échec de lecture, aucun lot mis de côté, aucun passage resté sans compte rendu. Le passage le plus long a duré 32 secondes.
- **Tous les articles suivis ont été lus** au moins une fois.
- **Résultat sur la boutique** : 1 327 formats « Disponible sur commande », 891 « En rupture » (soit 40 % des formats du fournisseur suivi), 39 bloqués par l'équipe (fiches à trancher), 44 « Sur commande » non suivis (second fournisseur, sans site de commande).
- **À savoir** : 40 % de ruptures est le stock réel lu chez le fournisseur ce jour-là, pas un défaut du relevé (lectures recoupées une à une pendant la mise en service). Le chiffre évoluera tout seul à chaque réapprovisionnement.
- **Contrôles GitHub** : réussis sur le dernier envoi (contrôle qualité et site de test).

### Relevé du stock accéléré à la demande du propriétaire (29/12, 11 h 42 UTC)
- **Demande** : « Accélère le rythme du relevé », après avoir appris qu'un changement chez le fournisseur pouvait mettre jusqu'à 5 heures à apparaître.
- **Réglage** : 90 articles par passage au lieu de 40 (`supplier_stock.batch_size`), toujours toutes les 5 minutes. Un tour complet des 2 218 articles suivis prend environ 2 heures au lieu de 5.
- **Vérifié** : le premier passage à 90 articles a duré 68 secondes, 90 lus, aucun échec (la fonction s'arrête d'elle-même à 100 secondes et reporte le reste).
- **Non changé** : l'intervalle de 5 minutes entre deux passages et la pause entre deux lectures. Aller plus vite demanderait de rapprocher les passages, donc plus de visites sur le site du fournisseur, qui n'a pas encore été prévenu.

### Décision du propriétaire : le client voit « En stock », jamais « sur commande » (29/12, après-midi)
Le propriétaire précise son fonctionnement : la boutique n'a aucun stock propre ; quand un client commande, il commande à son tour chez le fournisseur. Le client n'a pas à le savoir.
- **Règle changée** (constitution, version 2.0.0) : un article que le fournisseur a s'affiche « En stock » ; un article qu'il n'a plus, « En rupture ». La boutique ne parle plus de fournisseur ni de vente « sur commande ». L'ancienne règle (« jamais en stock pour du stock fournisseur ») est remplacée, à la demande du propriétaire.
- **Site** : pastille de la fiche produit et texte d'aide, FAQ, conditions de vente, pages Livraison, Qui sommes-nous et Promotions. Le statut de commande « En attente du fournisseur » reste dans l'administration ; le client lit « En préparation ».
- **Article dont le stock n'est relevé nulle part** (44 formats du second fournisseur, qui n'a pas de site) : « Disponible », pas « En stock », pour ne rien affirmer sans relevé.
- **Données structurées de la fiche** : la mention de disponibilité figée dans la page est retirée (elle disait « sur commande » pour tous les articles et ne pouvait pas suivre le stock).
- **Administration** : la rubrique « Stock du fournisseur » liste maintenant le stock article par article (recherche, filtre, quantité et heure du dernier relevé, lien vers la fiche du fournisseur).
- **Réglage de fonctions** : une fonction déclarée mais inexistante (`auth-email`) est retirée de `supabase/config.toml` ; elle aurait pu faire échouer un déploiement automatique.

### Constats de l'après-midi, sans changement
- **Une seule base Supabase** existe pour le projet. Son historique compte 21 migrations, les mêmes que le dépôt. Le « second projet » évoqué la veille était une proposition pour une répétition générale, pas une base existante.
- **Articles du fournisseur absents de la boutique** : 350, dont 79 nouveaux (presque tous d'une même marque d'accessoires de dressage) et 271 plus anciens jamais repris (aliments pour poissons, présentoirs de magasin, lots pour revendeurs…). 238 sont en stock chez lui ; 6 seulement ont une description, 312 une photo. Un ajout automatique sans tri mettrait donc en vente des présentoirs et des lots professionnels : à décider avec le propriétaire.
- **Prix** : sur 16 articles comparés, le prix public du fournisseur est exactement le prix de la boutique. Sa page contient aussi un second prix, plus bas, lisible sans compte ; le propriétaire doit dire si c'est son prix d'achat.
- **Défaut relevé sur le travail de la veille, non corrigé** : chaque lecture du relevé ajoute une ligne au journal des modifications (17 610 lignes de mesures en un jour, 8,5 Mo). Sans correction, ce journal grossit d'environ 20 Mo par jour au rythme actuel. La correction est prête et testée, mais le propriétaire a arrêté son application en même temps que le passage à un tour par heure : elle attend son accord.

### Réponses du propriétaire et suites (29/12, fin d'après-midi)
- **GitHub relié à Supabase** par le propriétaire, depuis le tableau de bord Supabase.
- **Second prix de la page du fournisseur** : le propriétaire confirme que c'est son prix d'achat. Consigne : ne jamais l'afficher au public. Il n'est enregistré nulle part à ce stade.
- **Nouveaux articles du fournisseur** : le propriétaire retient la détection automatique suivie d'un oui ou d'un non de sa part (des présentoirs ne doivent pas entrer dans la boutique).
- **Base qui grossit** : le propriétaire, qui utilise l'offre gratuite, demande que la base ne se remplisse pas. Corrigé : les mesures du relevé n'entrent plus dans le journal des modifications, les 19 000 lignes déjà enregistrées sont retirées, et un ménage tourne chaque nuit (historique des tâches planifiées, vieux passages du relevé, journal de plus d'un an). Rien de ce qui sert à la boutique n'est effacé.
- **Relevé à un tour par heure** : 80 articles toutes les 2 minutes. Le propriétaire l'avait demandé, puis a laissé le choix à l'équipe.
- **Tests** : 500 assertions (8 nouvelles : journal sans mesures, changement de disponibilité toujours journalisé, ménage).

### Lot 8, première étape : nouveaux articles du fournisseur (29/12, soir)
Décision du propriétaire : détection automatique, puis un oui ou un non de sa part pour chaque article.
- **Recherche quotidienne** : la fonction du relevé parcourt la liste du fournisseur par tranches et ne lit que les fiches inconnues de la boutique. Vérifié sur son site : la page qui suit la dernière est vide, ce qui marque la fin du parcours.
- **Liste privée** (`supplier_candidates`) : nom, code-barres, photo, prix public, prix d'achat, quantité. Lecture réservée à l'équipe ; toute écriture passe par des fonctions. Le prix d'achat n'est publié nulle part.
- **Administration** : page « Nouveautés fournisseur » (à trier, retenus, écartés), avec la marge de chaque article et un bouton pour écarter d'un coup tout un groupe trouvé par la recherche.
- **Ce que cette étape ne fait pas** : créer la fiche d'un article retenu. Une fiche demande un rayon, une photo retravaillée et une description ; elle sera créée à la mise à jour suivante du catalogue.
- **Tests** : 30 assertions SQL nouvelles (530 au total, 11 fichiers), 7 essais de lecture sur un faux catalogue (19 au total).
- **Liaison GitHub–Supabase** : faite par le propriétaire, mais elle ne déploie pas encore (aucune migration appliquée, aucune fonction redéployée après deux envois). Les changements de la base sont donc toujours installés à la main et vérifiés par empreinte. À revoir avec lui : l'option « Deploy to production » et la branche `main`.
- **Fichiers d'origine du catalogue** : le dossier `data/source` (Excel) n'est plus sur la machine de travail, remplacée dans l'après-midi ; il n'est pas dans le dépôt (privé). Le site se construit sans lui, mais le catalogue ne peut pas être régénéré tant qu'il n'est pas repris depuis le Drive.

### Accès à l'administration et répétition générale (29/12, nuit)
- **Signalé par le propriétaire** : connecté avec son compte, il tombait sur l'espace client. Son compte est bien administrateur dans la base ; c'est le site qui n'avait aucun lien vers `/admin/` et envoyait toute connexion vers l'espace client. Corrigé : un membre de l'équipe arrive dans l'administration après connexion, et son espace client porte un bouton « Ouvrir l'administration ». Un client ne voit rien de tel.
- **Répétition générale en local** (`tests/repetition.sh`) : la base du projet (migrations et catalogue) servie par PostgREST, avec les vraies règles d'accès et une connexion simulée. Le second projet Supabase envisagé n'est plus nécessaire. Pour la première fois, une vraie commande est jouée de bout en bout hors de la base en ligne : panier, appel, confirmation, préparation, remise, avis, rupture et alerte de retour (15 étapes sur 15).
- **Les 15 pages d'administration** ouvertes connecté, sur ordinateur et téléphone (37 contrôles sur 37). Aucune page ne manquait. Défauts trouvés et corrigés : nombres écrits deux fois (« 7 7 pièces »), page Réglages plus large que l'écran du téléphone, menu du téléphone sans déconnexion ni retour à la boutique (remplacé par un menu dépliable), noms techniques dans le Journal.
- **Contrôle GitHub** : cette répétition y est ajoutée, à chaque envoi.
- **Nouveautés du fournisseur** : premier parcours complet terminé, 351 articles à trier.

### Un membre de l'équipe n'a que l'administration (30/12)
Demande du propriétaire : en ouvrant son compte, il veut arriver directement dans l'administration, sans passer par l'espace client ni par un bouton ; même règle pour tout compte de l'équipe.
- **Comptes dans Supabase** : deux comptes existent. Celui du propriétaire est administrateur ; l'autre est un compte client, laissé tel quel (c'est au propriétaire de décider s'il rejoint l'équipe, page « Équipe »).
- **Règle appliquée par le site** : pour un compte de l'équipe, le bouton « Compte » et toutes les pages `/compte/` ouvrent `/admin/`. Seule la page Sécurité (mot de passe, appareils) lui reste, ouverte depuis le menu de l'administration (« Mot de passe et sécurité ») et sans le menu client. La règle se lit dans la table de l'équipe : elle vaut d'elle-même pour toute personne ajoutée plus tard.
- **Clients** : rien ne change, leurs dix rubriques restent et l'administration leur est refusée.
- **Vérifié** par la répétition générale : 15 étapes sur 15, 38 contrôles d'administration sur 38.

### Trois rôles dans l'équipe (30/12)
Question du propriétaire : un membre ajouté peut-il tout modifier ? « Si oui il ne faut pas. »
- **Constat** : un administrateur peut tout, et un « gestionnaire » pouvait presque tout (prix, produits, codes promo, tarifs de livraison, campagnes) et lisait les prix d'achat. Aucun membre n'avait ce rôle.
- **Rôle « Employé »** ajouté et proposé d'office : commandes, préparation et messages seulement. Pas de chiffre d'affaires, pas de prix d'achat, aucune modification de produit ou de prix.
- **Gestionnaire resserré** : produits, prix, codes promo, avis et clients. Les prix d'achat, réglages, tarifs de livraison, e-mails, campagnes, journal et équipe sont réservés aux administrateurs.
- **Appliqué par la base** (`20261230090000_roles_equipe.sql`), pas seulement par le menu. La préparation lit le nom et la référence du fournisseur par une fonction qui ne donne jamais le prix d'achat.
- **Page Équipe** : les trois rôles y sont expliqués ; nommer un administrateur demande une confirmation.
- **Vérifié** : 570 assertions SQL (12 fichiers) ; un vrai compte de chaque rôle ouvre ses pages et se voit refuser les autres (41 contrôles d'administration sur 41).

### Nouveautés du fournisseur triées et mises en vente (30/12)
Le propriétaire a délégué le tri (« je vends tout sauf les grands trucs : les rayons… ») ; les poissons attendent, comme convenu.
- **Tri des 351 articles** : 88 retenus ; 62 écartés (présentoirs, lots pour revendeurs, kits, échantillons, objets publicitaires sans prix, pièces détachées de tondeuse) ; 201 laissés à trier (183 pour poissons, 17 tondeuses, lames et accessoires et 1 coupe-ongles, tous les 18 en rupture chez lui). Tout est réversible depuis la page « Nouveautés fournisseur ».
- **87 formats mis en vente** : 21 fiches nouvelles (`AURA-N0244` à `AURA-N0264`) et 21 formats ajoutés à 4 fiches existantes. Le catalogue passe à 546 fiches et 2 388 formats. Aucune fiche existante n'a changé d'adresse, de référence ni de prix.
- **1 article retenu mais non créé** : la « barre à lancer » à 110 DT, dont la photo montre un disque. Nom ou photo faux chez le fournisseur : à vérifier avec lui.
- **Collier L/XL marron** : sa photo montrait le noir ; celle du même modèle marron la remplace.
- **Photos** : 50 photos du fournisseur ; les fonds gris ou bleutés sont passés en blanc, les produits ne sont pas retouchés. Descriptions limitées à ce que disent le nom et la photo.
- **Prix d'achat** : enregistré avec le lien fournisseur (table privée, administrateurs seulement).
- **Méthode** : `data/ajouts.json` décrit les ajouts, `scripts/add_items.py` les intègre sans les fichiers Excel d'origine. Installation essayée sur une copie, puis comparée par empreintes à la vraie base.

### Compte Hostinger vérifié par le connecteur, en lecture seule (30/12)
Le propriétaire a relié Hostinger et demandé de tout vérifier. Rien n'a été modifié ni acheté.
- **Formule** : Business Web Hosting, active, renouvelée automatiquement chaque année (prochaine échéance le 4 janvier 2027).
- **Domaine de la boutique** : `aura-petshop.com` appartient déjà au compte, DNS chez Hostinger, aucun réglage e-mail. Inutile d'acheter un domaine.
- **Découverte** : ce domaine porte déjà une autre version de la boutique, sous WordPress et WooCommerce, créée le 26 novembre 2026 (extension sur mesure « AURA PET SHOP — Boutique », photos chargées en novembre, rien depuis). Mettre notre site à cette adresse la remplacerait : décision du propriétaire.
- **Site de la clinique** : présent sur le même compte, non consulté au-delà de la liste des sites, non touché.
- **E-mail** : aucune boîte sur le compte. À vérifier dans Hostinger si la formule en inclut une ; sinon la formule d'entrée coûte quelques dollars la première année.
- **Proposition** : essayer notre boutique sur un sous-domaine fermé aux moteurs de recherche, puis remplacer l'ancienne version après validation.

### Espace client vérifié, menu de l'administration rangé (30/12)
Demande du propriétaire : vérifier tout l'espace client et les pages du site, et rendre l'administration plus claire sans changer ses pages ni leur contenu.
- **Espace client** : nouvel essai `tests/compte-pages.mjs`, joué avec un vrai compte sur la copie locale de la base. Les dix pages s'ouvrent sans erreur sur ordinateur et téléphone, et chaque fonction enregistre vraiment : profil, adresses, animaux, favoris (retrouvés sur un autre appareil), commande et annulation, « Commander à nouveau », avis, alerte de retour en stock, notifications, mot de passe, demande de suppression, déconnexion partout (30 contrôles sur 30). Jusqu'ici ces fonctions n'étaient essayées qu'en mode démonstration.
- **Deux améliorations** : la première adresse enregistrée devient l'adresse par défaut ; le téléphone d'une adresse s'affiche « 22 333 444 ».
- **Pages du site** : aucune page ne manque (rayons, fiches, panier, commande, suivi, compte, aide, pages légales, 404). Les mentions légales n'affichent pas encore la dénomination, le registre ni le matricule fiscal : ces informations n'ont jamais été fournies.
- **Administration** : le menu est rangé en cinq rubriques (Au quotidien, Catalogue, Clients, Communication, Gestion). Les pages, leurs noms et leur contenu sont inchangés.
- La répétition générale joue maintenant les trois essais à la suite : boutique et commande (15), administration (42), espace client (30).

### Site d'essai installé chez Hostinger (30/12)
Décision du propriétaire : la boutique remplacera le site WordPress d'`aura-petshop.com` ; le site de la clinique n'est pas touché. Le remplacement se fera après ses essais.
- **Adresse d'essai** : `test.aura-petshop.com`, créée comme un site à part sur le même hébergement, dans son propre dossier. Le site WordPress et celui de la clinique sont intacts (dossier WordPress relu après l'opération).
- **Installation** : le flux GitHub « Essai Hostinger » construit le site à la racine du domaine et le pousse sur la branche `hostinger-essai` ; Hostinger récupère cette branche par Git dans le dossier du site d'essai. Pour mettre l'essai à jour : relancer la récupération (« pull ») de cette branche.
- **Fermé aux moteurs de recherche** : balise `noindex`, `robots.txt` qui interdit tout, et en-tête `X-Robots-Tag`. Le dossier technique `.git` n'est jamais servi.
- **Même base de données** que le site de test GitHub : les comptes et les commandes y sont réels.
- **Reste à faire par le propriétaire** : dans Supabase (Authentication, URL Configuration), ajouter `https://test.aura-petshop.com/**` aux adresses de retour, pour que les liens reçus par e-mail ramènent sur ce site.

### Nuit du 30/12 : vérification finale, et le domaine n'est pas chez Hostinger
Demande du propriétaire avant de dormir : tout terminer, tout vérifier, e-mails compris.
- **Contrôle complet de la dernière version, sur GitHub** : tout est réussi. Types, 42 modèles d'e-mail, 570 règles de la base ; 68 parcours d'achat, tous les liens et boutons sur dix appareils ; répétition générale (vraie commande, 42 contrôles d'administration, 30 contrôles de l'espace client).
- **Sécurité de la base** : contrôle de Supabase relu, aucune alerte grave (les avertissements restants décrivent des fonctions volontairement ouvertes, qui vérifient elles-mêmes les droits).
- **E-mails** : la chaîne fonctionne jusqu'à l'envoi (la base prépare, la fonction répond toutes les 10 minutes), mais rien ne part : aucune boîte d'envoi n'existe. En créer une demande un achat et un mot de passe : laissé au propriétaire.
- **Certificat de `test.aura-petshop.com`** : refusé toute la nuit. Après avoir écarté trois causes (délai, redirection HTTPS du site, réseau de diffusion de l'hébergeur), un regard de l'extérieur (nouveau flux GitHub « État du site d'essai ») a donné la vraie raison : **les serveurs de noms d'`aura-petshop.com` sont ceux d'une autre plateforme de boutique en ligne**, où une boutique « AURA PET SHOP » est visible du public. Le domaine ne pointe pas vers Hostinger ; le site WordPress trouvé chez Hostinger n'est donc pas visible non plus.
- **Site d'essai** : réinstallé sur une adresse provisoire fournie par Hostinger, avec certificat valide. Contrôle en ligne `tests/essai-en-ligne.mjs`, lancé depuis GitHub : 10 sur 10 (646 pages du plan, pages hors plan, page 404, sécurité, fermeture aux moteurs de recherche, fichiers, 29 pages sur ordinateur et téléphone, recherche, panier, formulaire de commande). Aucune commande ni compte créé.
- **Laissé en place, à décider** : le site `test.aura-petshop.com` chez Hostinger (inutilisable tant que le domaine est ailleurs ; son réseau de diffusion est désactivé et sa règle de redirection retirée à la main pendant le diagnostic), et le site WordPress dormant.
- **Rien n'a été touché** sur le domaine, sur la boutique de l'autre plateforme, sur le site WordPress ni sur le site de la clinique.

### Bascule du domaine vers Hostinger (30/12, après-midi)
Décision du propriétaire : la nouvelle boutique remplace celle de l'autre plateforme sur `aura-petshop.com`.
- **Constat** : entre deux relevés, les serveurs de noms du domaine sont passés à ceux de Hostinger (changement fait hors de cette session). Le public voit donc le site WordPress dormant, pas encore la nouvelle boutique.
- **Messagerie** : le domaine ne portait aucun enregistrement de messagerie sur l'ancienne plateforme ; rien n'a été perdu.
- **Sauvegardes** : Hostinger garde une sauvegarde quotidienne du compte (fichiers et base) sur 49 jours ; la dernière date du 29/12 au soir.
- **Version de production** : le flux « Essai Hostinger » construit maintenant aussi le site public (`https://aura-petshop.com`) sur la branche `hostinger-site`, fermé aux moteurs de recherche tant que la variable `SITE_INDEXABLE` ne vaut pas `true`.
- **Blocage** : le dossier du domaine contient les fichiers WordPress. Les mettre de côté demande l'accès SSH de l'hébergement, désactivé, que seul le propriétaire peut autoriser. Autre voie possible : relier GitHub dans Hostinger (Sites web, Gérer, Avancé, Git).

### Contrôle des liens du domaine (30/12, fin d'après-midi)
Demande du propriétaire : vérifier que tout est relié au domaine.
- **Relié** : domaine enregistré chez Hostinger (actif, verrouillé, coordonnées masquées, expire le 24/11/2027) ; serveurs de noms de Hostinger ; adresses avec et sans `www` vers l'hébergement ; HTTPS imposé ; certificat valide jusqu'au 22/02/2027 ; `test.aura-petshop.com` répond enfin, avec son certificat (jusqu'au 30/03/2027).
- **Pas encore relié** : le contenu (le public voit le site WordPress, pas la nouvelle boutique) ; la messagerie (aucune boîte, aucun enregistrement de messagerie) ; l'adresse du site dans la base (`site.url` vide, laissée vide tant que la boutique n'est pas sur le domaine) ; les adresses de retour de connexion dans Supabase (non lisibles par mes outils).
- Aucun changement fait pendant ce contrôle.

### La boutique est sur aura-petshop.com (30/12, 17 h)
Consigne du propriétaire : effacer le site WordPress, sans toucher au site de la clinique.
- **Sauvegarde** demandée à Hostinger juste avant (compte entier, fichiers et base), terminée à 16 h 53. Les sauvegardes quotidiennes des 49 derniers jours existent aussi.
- **WordPress effacé** : installation d'`aura-petshop.com` uniquement, fichiers supprimés. Sa base de données est conservée (invisible du public) : la supprimer reste une décision du propriétaire.
- **Dossier vidé** des trois fichiers résiduels par un dépôt d'archive, sans activer SSH.
- **Boutique installée** depuis la branche `hostinger-site` (même procédé que le site d'essai : Hostinger récupère la branche par Git).
- **Contrôle en ligne** `tests/essai-en-ligne.mjs` lancé depuis GitHub sur `https://aura-petshop.com` : 10 sur 10.
- **Adresse unique** : `www.aura-petshop.com` renvoie vers `aura-petshop.com` (règle ajoutée au fichier `.htaccess`).
- **Base** : réglage `site.url` renseigné avec `https://aura-petshop.com` (liens des e-mails).
- **Moteurs de recherche** : le site reste fermé (variable `SITE_INDEXABLE` absente) jusqu'à décision du propriétaire.
- **Mise à jour du site** : chaque envoi sur `main` reconstruit la branche ; Hostinger ne la récupère que lorsqu'on le lui demande (connecteur, ou bouton de déploiement Git dans Hostinger).
- **Site de la clinique** : aucune commande ne l'a visé. Vérifié après coup, toujours présent dans la liste des sites.

### Les e-mails partent (nuit du 30 au 31/12)
- **Boîte** `commandes@aura-petshop.com` créée par le propriétaire chez Hostinger (offre d'essai gratuite jusqu'au 31/12/2027, 5 boîtes). Hostinger a ajouté lui-même les réglages de messagerie du domaine (MX, SPF, DKIM, DMARC).
- **Réglages d'envoi** saisis par le propriétaire dans Supabase ; aucun mot de passe n'est passé par la conversation ni par le dépôt.
- **Essai réel** : un e-mail envoyé par la boutique de la boîte vers elle-même, parti en 2 secondes, arrivé dans la boîte de réception (journal de messagerie Hostinger). L'arrivée chez un autre fournisseur (Gmail, Hotmail) n'est pas encore vérifiée.
- **Reste** : adresse de l'équipe, « Send Email hook » (inscription, mot de passe oublié), adresses de retour de connexion.
- **Défaut signalé par le propriétaire** (« je ne peux pas enregistrer l'adresse de l'équipe ») : l'adresse était bien enregistrée, mais la confirmation s'affichait en haut de la page, hors de l'écran. Dans toute l'administration, les messages de confirmation et d'erreur restent maintenant collés en haut de l'écran. Contrôle ajouté à la répétition générale.
- **« Je ne peux pas ajouter un produit au panier »** (propriétaire, 31/12) : le panier fonctionne (32 fiches essayées en ligne : 17 ajouts réussis, 15 formats en rupture, bouton éteint). La fiche ouverte était un aliment vétérinaire à deux formats : il faut choisir le format puis cocher la confirmation du vétérinaire, et rien ne le disait près du bouton. La consigne est maintenant écrite juste au-dessus du bouton (« Avant d'ajouter au panier : … ») et le choix oublié est encadré en rouge.
- **« L'ancien site est revenu »** (31/12, 2 h) : la boutique est restée en ligne, fichiers intacts, WordPress non restauré. Le propriétaire a revu la boutique de l'ancienne plateforme : les serveurs de noms ont changé le 30/12 après-midi, les fournisseurs d'accès peuvent garder les anciens jusqu'à 48 h (1er janvier vers 17 h), et l'ancienne plateforme répond encore pour le domaine. Huit annuaires publics mènent tous à la nouvelle boutique. Le propriétaire retire le domaine de l'ancienne plateforme.
- **Protection de l'hébergeur** : le contrôle en ligne ouvrait 646 pages d'un coup et se faisait bloquer par Hostinger (429, puis plus de réponse) ; il va maintenant au rythme d'une visite. Vérifié : une visite de 14 pages (1 891 fichiers) avec ajout au panier n'est jamais bloquée. À alléger : environ 125 fichiers demandés par page, surtout des préchargements de liens.
- **En ligne** : consigne au-dessus du bouton d'ajout au panier, et messages toujours visibles dans l'administration.

### Relevé du stock : rythme doux, essai, puis de nouveau en pause (31/12, nuit)
Le relevé avait été mis en pause par l'équipe le 30/12 : au rythme d'une heure, il faisait trop de visites et pouvait gêner le site consulté. Le propriétaire a permis de l'activer pour un essai.
- **Constat** : le 30/12, 508 passages ont fait 40 640 lectures pour trouver 6 changements réels.
- **Corrigé** : lectures une par une avec une pause entre deux ; une commande de plusieurs articles ne demande qu'un petit passage ; si le site ne répond pas, une demi-heure d'attente ; une fiche abîmée ne bloque plus un passage ; la réponse publique de la fonction ne donne que des nombres.
- **Nouveau** : le rythme se choisit dans les réglages (d'une heure à une semaine), avec le nombre de lectures par jour. Il est réglé sur « une fois par jour » (2 400 lectures au lieu de 57 600).
- **Essai réel** : un passage, 80 articles lus sur 80 en 70 secondes, aucun changement de disponibilité. Relevé remis **en pause** aussitôt après.
- **Conseil au propriétaire** : prévenir le fournisseur, ou lui demander un fichier de stock.

### Défilement fluide (31/12)
Demande du propriétaire : défilement adouci et animations synchronisées, avec [Lenis](https://github.com/darkroomengineering/lenis).
- **Où** : molette et pavé tactile d'un ordinateur. Au doigt, le défilement du téléphone est gardé tel quel (déjà fluide) ; en « animations réduites », rien n'est chargé.
- **Synchronisé** : décor de l'accueil, bandeaux de marques et sommaire des guides suivent la même horloge. Panier, menu et filtres ouverts : la page derrière ne bouge plus.
- **Trouvé en route** : une fiche ouverte depuis le milieu d'une liste s'affichait 186 pixels trop bas, titre caché sous l'en-tête. Corrigé, avec un essai.
- **Pages plus légères** : une page ne prépare plus d'avance toutes celles qu'elle relie, seulement celle qu'on s'apprête à ouvrir : quatre fois moins de fichiers demandés. Sur un réseau lent, un filet corail en haut de l'écran montre l'attente dès l'appui.

### Revue de code complète (31/12)
Demande du propriétaire : vérifier la qualité du code avec la méthode [code-review-skill](https://github.com/awesome-skills/code-review-skill) et chercher les erreurs.
- **Méthode** : tout le code relu en quatre lots (base et fonctions ; panier, commande et compte ; vitrine ; administration, essais et publication), avec les niveaux « bloquant / à corriger / détail ». Chaque lot a gardé ses 15 défauts les plus graves, vérifiés un par un avant correction. Les 60 sont corrigés, chacun avec un essai quand il pouvait en avoir un.
- **Commande** : un envoi répété (réseau coupé, double appui, deux onglets) ne crée plus deux commandes ; le total affiché est celui qui est enregistré, sinon le client le revoit avant d'envoyer ; un panier déjà commandé ne revient plus d'un autre appareil ; à la déconnexion, rien du client ne reste sur l'appareil.
- **Base** : formulaires, recherches et connexions limités ; une commande « de test » ne se décide plus que par un administrateur ; montants et textes bornés dans la base, pas seulement à l'écran.
- **Vitrine** : « En rupture » annoncé dès la carte, articles indisponibles en fin de liste, « À partir de » calculé sur ce qui peut être commandé ; l'assistant alimentation lit chaque format au lieu du seul nom de la fiche.
- **Administration** : deux personnes ne peuvent plus écraser le travail l'une de l'autre ; frais et suivi enregistrés avant l'e-mail au client ; montant improbable signalé ; les essais automatiques refusent d'écrire dans la base en ligne.
- **Publication** : le site, la copie d'essai et la base n'avancent plus que si le contrôle qualité a réussi.
- **Contre-lecture** : chaque lot a été relu une seconde fois par quelqu'un qui ne l'avait pas écrit. Pour la base, elle a trouvé onze points de plus, tous repris avant la mise en service (par exemple : se désabonner puis se réinscrire le même jour ; un code « une fois par client » tenu même si plusieurs commandes partent au même instant ; une alerte de retour en stock oubliée quand une fiche retirée revenait en ligne).
- **Dernière contre-lecture (parties visibles)** : deux nouveaux lecteurs, sur la version réunie. Verdict : publiable après huit petites corrections, faites et vérifiées :
  - appareil partagé : les coordonnées d'un client ne sont plus montrées au suivant, même si sa session a été fermée depuis un autre onglet ;
  - page restée ouverte pendant une mise à jour du site : la confirmation s'affiche, le panier du compte se vide, un envoi répété retrouve la même commande ;
  - une fiche ouverte dans un second onglet ne remet plus le panier d'avant l'ajout fait dans le premier ;
  - une coupure du réseau pendant le renouvellement de la connexion n'efface plus la saisie de la commande ;
  - une 31e adresse refusée ne retire plus la mention « Par défaut » à l'ancienne ;
  - une note complétée pendant son enregistrement n'est plus perdue (messages, administration) ;
  - l'assistant alimentation ne propose plus un aliment dont tous les formats sont en rupture ;
  - un lien de confirmation d'infolettre coupé en route est annoncé comme tel.
- **Rayons immobiles** : la liste était d'abord affichée, puis remaniée dès que la base donnait les ruptures ; les cartes changeaient de place sous les yeux du client. La disponibilité est maintenant lue juste avant chaque construction du site : décalage mesuré 0 sur les rayons, au lieu de 0,05 à 0,15.
- **Fiches corrigées dans la base** : deux noms qui annonçaient un seul format alors que la fiche en contient plusieurs (AURA-0162, AURA-0246) et leurs descriptions de photos ; âge ou taille de l'animal sur cinq fiches (AURA-0069, AURA-0238, AURA-0314, AURA-0314H, AURA-N0121), d'après leur nom et celui de leurs formats.
- **Typographie** : une espace insécable devant « : ; ! ? » et dans les guillemets, pour qu'un signe ne se retrouve jamais seul en début de ligne sur un téléphone (`scripts/typographie.mjs`).
- **Analyse automatique** : aucun défaut sérieux dans le code, aucune faille connue dans les bibliothèques utilisées (`npm audit`).
- **Incident sans suite** : pendant la relecture, un essai automatique mal réglé a envoyé une seule demande de commande à la vraie base ; elle a été refusée (téléphone invalide), rien n'a été créé. Les essais refusent désormais de s'adresser à la base en ligne sans autorisation expresse.

### La nouvelle version est en ligne (31/12, après-midi)
- **Contrôles avant la mise en ligne, tous réussis** : 91 parcours client, 13 907 liens et boutons sur 6 appareils, 23 contrôles du grand parcours sur 11 appareils, 702 vérifications de la base, 42 des e-mails, 22 du relevé, 7 de l'état du moment ; répétition générale (6 pour les rayons, 22 pour la boutique et l'administration, 46 pour les pages de l'administration, 32 pour l'espace client) ; 14 sur la boutique reliée à une base. Les cinq contrôles de GitHub aussi.
- **Base en ligne** : trois migrations appliquées une par une ; structure, règles et droits comparés ensuite avec ceux de la base d'essai, identiques.
- **Installée** sur aura-petshop.com et sur `test.aura-petshop.com`. « État du site d'essai » dit maintenant si le site montre la dernière version construite : oui. Contrôle complet d'aura-petshop.com : 10 sur 10.
- **Vitesse mesurée en ligne** (téléphone moyen, réseau lent) : contenu principal d'un rayon en 1,5 s, d'une fiche en 2,1 s, de l'accueil en 3 s ; sur ordinateur, entre 0,8 et 1,7 s. Plus aucun décalage dans les rayons ni sur les fiches.
- **Titre de l'accueil** : la mesure en ligne montrait la page remonter d'une ligne quand la police du titre arrivait, sur un réseau lent. Les seules lettres du titre (3 Ko) sont maintenant dans la page, dans leur vraie police : il s'affiche tout de suite dans sa forme finale, sur tous les appareils (`scripts/police_titre.py`, à relancer si le texte du titre change ; un essai le rappelle).
- **Autres grands titres** : la police qui attend a été réglée sur les 546 noms du catalogue ; moins de 4 % changent encore de nombre de lignes quand la vraie police arrive, au lieu de 8 à 11 % (iPhone et ordinateur).
- **Pas vérifié** : Safari, Firefox, un vrai téléphone et un lecteur d'écran ; un vrai e-mail « mot de passe oublié » reçu par un client.
- **Limites connues** : la clé qui évite une commande en double est propre à l'appareil ; entre deux appareils, le panier gardé est le dernier modifié, d'après leur horloge.

### Essais avec les moteurs de Safari et de Firefox (31/12, fin d'après-midi)
Les essais tournaient jusqu'ici dans le moteur de Chrome. Les mêmes parcours passent maintenant aussi dans ceux de Safari (iPhone, iPad, Mac) et de Firefox : `MOTEUR=webkit` ou `MOTEUR=firefox`, et le contrôle « Autres navigateurs » à lancer à la main sur GitHub. La plupart des échecs venaient des essais eux-mêmes ; les autres étaient de vrais défauts, corrigés :
- **iPhone 6s, 7 et SE, qu'Apple a laissés à iOS 15** : le site s'affichait mais aucun bouton ne répondait. Une seule tournure de script trop récente, ajoutée par Next.js, suffisait. Le site est maintenant construit aussi pour eux (`browserslist`, `package.json`). Essayé dans le moteur de Safari 15.4 : menu, recherche, filtres et achat complet, sans erreur. Même essai réussi dans Chrome 102 et Firefox 99 (2022) ; seul détail, la loupe du champ de recherche est un peu basse dans Chrome 102.
- **iPhone dont le réseau coupe pendant l'ouverture d'une page** : les fichiers annoncés d'avance et perdus une fois n'étaient plus jamais redemandés dans le même onglet. Même après un rechargement, la page restait inerte, sans logo ni photo du produit. Ces annonces sont retirées à la construction, sans perte de vitesse (mesurée avant et après sur quatre pages) ; les polices, qui gardent la leur, sont réparées à part.
- **Page incomplète** : si les scripts manquent encore après dix secondes, une annonce prévient le client et propose de réessayer. Avant, il appuyait sur des boutons muets.
- **Saisie faite avant que la page soit prête**, ou remise par Firefox après un rechargement : elle restait affichée sans être connue du site, et une recherche ou un suivi de commande partait vide. Elle est reprise partout. La recherche fonctionne même si les scripts n'arrivent jamais.
- **« Déconnecter tous mes appareils »** : deux renvois vers la page de connexion se croisaient ; il n'y en a plus qu'un.
- **Icône de l'onglet** : le fichier existait mais n'était pas annoncé ; l'onglet restait sans logo.
- **Garde-fou** : la construction du site s'arrête si une tournure illisible en iOS 15 revient, ou si les annonces anticipées changent de forme (`scripts/apres_construction.mjs`).
- **Mise en ligne** (31/12, 17 h 30) : sur le site en ligne, avec le moteur de Safari 15.4, 0 bouton actif sur 111 avant, 117 sur 117 après ; après une coupure de réseau puis un rechargement, même résultat avec le moteur récent. Contrôle complet du site public : 10 sur 10.
- **Disponibilité** : le contrôle en ligne interroge maintenant le site pendant une minute, serveur par serveur : 55 réponses sur 55, la plus lente en 0,3 s.
- **À savoir pour les essais** : dans le moteur de Safari, une page quittée pendant qu'elle démarre encore peut agir sur la page suivante du même onglet. Un essai trop pressé échouait ainsi une fois sur dix sur une machine lente ; un client qui touche un lien pendant le chargement arrive au bon endroit (117 passages sur 117, machine ralentie exprès).
- **Toujours pas vérifié** : un vrai iPhone, un lecteur d'écran, et un vrai e-mail « mot de passe oublié » reçu par un client.

### Mise en page sur téléphone, revue à l'œil (31/12, soir)
Les contrôles automatiques ne voyaient pas ces défauts : ils ont été trouvés en regardant les pages, sur un écran de 360 px de large (une largeur courante). Tous corrigés.
- **Produits impossibles à distinguer** : chaque carte écrivait la marque, puis la répétait en tête du nom, coupé à deux lignes. Dans la nutrition vétérinaire, 40 cartes sur 60 finissaient sur « Royal Canin Veterinary… ». La marque n'est plus répétée à l'écran (le nom complet reste lu par les lecteurs d'écran et les moteurs de recherche), et le nom a la place de s'écrire en entier. Même chose dans les suggestions de recherche. Dans le panier, le résumé de commande, le choix du format, les commandes du compte et l'administration, un nom n'est plus jamais coupé.
- **Prix coupés** : dans le bloc « Nutrition vétérinaire » de l'accueil, « À partir de 210,000 DT » sortait de la carte. Le prix passe maintenant à la ligne.
- **Noms de rubriques coupés** : « Antiparasitaires », « Shampooings » ou « Compléments alimentaires » étaient cachés par la case voisine. Le nom prend toute la largeur de sa case.
- **Suggestions de recherche** : sur un petit iPhone, ou dès que le clavier s'ouvre, le bas de la liste sortait de l'écran et ne pouvait pas être atteint. La liste tient maintenant dans la place libre et défile. Aux flèches du clavier, un lecteur d'écran annonce la proposition choisie.
- **Rangées de produits** : la première carte était collée au bord de l'écran ; elle s'aligne sur les titres.
- **Comparateur** : un seul produit était visible à la fois. Deux tiennent côte à côte, et les critères restent en place quand on fait glisser.
- **Récapitulatif de la commande** : au-delà de deux ou trois articles, la fin de la liste était cachée, sans que rien ne le dise, juste avant « Confirmer ma commande ». Sur téléphone, tous les articles sont montrés. Sur ordinateur, leur nombre est écrit et la liste s'estompe en bas quand elle continue. Le prix passe sous le nom, ici et dans « Mes commandes » : le nom a toute la largeur.
- **Coupures de ligne** : un numéro de commande, un numéro de téléphone ou « 40 g » ne sont plus coupés en deux ; une adresse e-mail passe à la ligne entière avant d'être coupée.
- **Inscription** : la phrase « vous acceptez nos conditions générales de vente et notre politique de confidentialité » ne menait nulle part ; les deux documents s'ouvrent maintenant d'un appui.
- **Détails** : pictogrammes et boutons ronds écrasés dans la commande, prix du panier mal alignés, formats de la fiche sur deux colonnes régulières, pastille « Vétérinaire » sous un bouton sur une petite tablette.
- **Nouveaux contrôles** (`tests/cases.mjs`, et les essais client) : aucun texte hors de sa case, deux produits différents ne montrent jamais le même nom, aucune rangée déjà décalée à l'ouverture, suggestions entières à l'écran, récapitulatif de commande complet avec les cinq noms les plus longs du catalogue. Sur quatre pages de l'ancienne version, ils signalent 39 noms confondus, 8 textes coupés et 5 rangées décalées ; aucun sur la nouvelle.
- **En ligne le 31/12 à 19 h 10** (heure de Tunis), sur `aura-petshop.com` et `test.aura-petshop.com`, version `6b9cf56`. Avant l'envoi : 94 parcours client sur 94 dans Chrome et dans les moteurs de Safari et de Firefox, répétition générale 106 sur 106, 24 contrôles sur 24 sur 12 appareils ; les cinq contrôles de GitHub au vert. Après l'envoi : site public 10 contrôles sur 10, 55 réponses sur 55 (la plus lente 0,3 s), Safari et Firefox 94 sur 94 sur les machines de GitHub ; en ligne, aucun nom confondu, aucun texte hors de sa case, aucune rangée décalée. Vitesse inchangée : sur téléphone, contenu principal en 1,0 à 2,7 s ; sur ordinateur, en 0,7 à 1,6 s.
- **Pas vérifié** : un vrai iPhone, un vrai e-mail de mot de passe reçu, un lecteur d'écran.

### Relevé du stock remis en marche, une fois par jour (31/12, 19 h 28, heure de Tunis)
Choix du propriétaire, à la question « à quel rythme relire le stock du fournisseur ? » : une fois par jour.
- **Réglage** : 80 articles toutes les 48 minutes, soit environ 2 400 lectures par jour (57 600 au rythme d'avant la pause). Un tour complet prend un peu moins de 24 heures.
- **Premier passage surveillé** : 80 articles lus sur 80 en une minute, aucun échec, aucun changement ; aucun autre passage avant l'heure prévue.
- **Correction d'une phrase dite au propriétaire** : les disponibilités affichées pendant la pause dataient presque toutes du 30/12 après-midi ; seuls les 80 articles de l'essai avaient été relus le 31/12.

### Revue du design, sans rien modifier (1er janvier 2027, nuit)
Demande du propriétaire : passer le site au crible de trois méthodes (ga14ctic/awwwards-skill, wondelai/skills top-design, Masalale/awwwards-designer) et des composants de 21st.dev, puis dire quoi changer ou ajouter. **Aucune modification du site avant son accord.** 13 pages regardées sur ordinateur et téléphone, plus tablette, grand écran et petit iPhone. Une page privée avec captures, maquettes et démonstration lui a été remise.
- **Note** : 7 sur 10 (couleurs 8, typographie 7, mouvement 7, détails 7, mise en page 6). Bases solides ; il manque un moment qu'on retient.
- **Mesuré sur téléphone (390 x 844)** : première photo de l'accueil à 903 px, sous l'écran ; premier produit après 4 écrans ; accueil de 12 écrans ; premier produit du rayon chien à 1 282 px ; nom du produit caché sous la barre d'achat. Petit iPhone (375 x 553) : en-tête et barre du bas prennent 192 px, soit 35 % de l'écran.
- **À corriger** : 1. photos décentrées dans les arches des grands rayons (`!w-auto` annule la largeur donnée à l'image) ; 2. trait du titre qui passe sur « Tunisie » ; 3. flèche du menu cachée par la photo ; 4. trois cases de l'accueil de hauteurs différentes ; 5. cadre de la vignette choisie coupé ; 6. formats en rupture avant les formats en stock.
- **À changer** : 7. accueil en deux portes, le chat et le chien en sortent ; 8. fiche : nom, prix et formats dès l'ouverture, une seule barre ; 9. rayon : rubriques en petites portes, produits dès l'ouverture ; 10. en-tête qui se replie ; 11. accueil plus court, sans répétition ; 12. « Qui sommes-nous » et « Marques » en images.
- **À ajouter** : 13. une journée avec lui (la lumière suit le défilement) ; 14. l'assistant en images ; 15. l'e-mail de demande d'avis, prêt et éteint.
- **Déconseillé** : 3D, écran de chargement, curseur spécial, défilement bloqué.

### Les quinze points du design, préparés sur une branche à part (1er janvier 2027, nuit)
Demande du propriétaire : « commencer tous [les points], avant de faire le push je veux vérifier ». Le travail est préparé sur une branche à part ; ni `main` ni aura-petshop.com ne changent avant son accord (donné le 1er janvier au soir, voir « Mise en ligne du nouveau design »). Il la vérifie d'abord sur une page privée où les vraies pages de la nouvelle version sont cliquables : aucune branche n'est envoyée avant.
- **Accueil (1, 2, 4, 7, 11)** : le chat et le chien, détourés de leurs photos d'origine, sortent de deux portes qui sont les liens vers leur rayon. Quand on en touche une, sa couleur gagne l'écran, puis se referme sur le bandeau du rayon où l'animal prend place (`src/lib/ouvrir-porte.ts`, purement décoratif : sans elle, le lien marche). Le titre passe de 72 à 92 px sur ordinateur, son trait souligne « partout en Tunisie » sans toucher une lettre. Les deux blocs « Nutrition vétérinaire » n'en font plus qu'un (la mention obligatoire y est), la grille de marques laisse la place au défilé, les quatre engagements tiennent dans une carte. Sur téléphone : 9 écrans au lieu de 12.
- **Fiche produit (5, 6, 8)** : sur téléphone, nom, prix et photo visibles à l'ouverture, formats juste dessous, une seule barre en bas avec « Choisir » (la barre de navigation laisse la place à la barre d'achat). Les formats qu'on peut commander passent devant, du plus petit au plus grand ; la liste ne bouge plus dès que le client l'a touchée. Même ordre dans le choix rapide.
- **Rayons et en-tête (3, 9, 10)** : rubriques en petites portes ; premiers produits visibles à l'ouverture du rayon chien (1 282 px avant, 509 px maintenant ; un écran d'iPhone, barres affichées, en montre 600). Sur téléphone, l'en-tête se retire quand on descend et revient dès qu'on remonte ; la barre d'annonce ne s'affiche plus qu'à l'accueil. Menu : le texte garde sa moitié, l'animal ne le couvre plus.
- **Une journée avec lui (13)** : quatre moments, quatre photos déjà sur le site ; la lumière passe du matin à la nuit. Sur ordinateur, le défilement fait avancer l'heure ; au doigt, une rangée qui glisse, avec les heures au-dessus de la photo ; sans script ou en « animations réduites », une rangée simple.
- **Assistant, marques, « Qui sommes-nous » (12, 14)** : l'assistant commence par les deux portes et répond en images ; chaque marque montre un de ses vrais produits ; « Qui sommes-nous » a ses photos et trois chiffres calculés sur le catalogue. Il manque la photo de l'équipe et le texte du propriétaire.
- **Demande d'avis (15)** : l'e-mail est relu et prêt ; il reste éteint jusqu'à la mise en ligne.
- **Défauts trouvés par les essais et corrigés avant la livraison** : une erreur quand on quittait l'accueil en plein défilement, des photos de la journée chargées trop tard, des noms de rubriques coupés en deux, des têtes d'animaux sous le menu sur les petits ordinateurs, un tri illisible sur téléphone ; des listes déroulantes à coins carrés dans Safari ; une liste décalée de 24 px au retour d'une fiche dans Firefox.
- **Leçon : mesurer la hauteur vraiment visible.** Les essais utilisaient la hauteur totale du téléphone (844 px) ; avec les barres du navigateur, un iPhone en montre 664, et « Le rayon chat », les réponses de l'assistant et les premiers produits passaient sous la barre du bas. L'accueil et l'assistant suivent maintenant la hauteur visible (`svh`, règle `.seuil` de `globals.css`), et un essai la vérifie sur cinq téléphones, de l'iPhone SE au grand iPhone.
- **Contrôles sur cette version, avant la vérification du propriétaire** : 101 parcours client sur 101 avec les moteurs de Chrome, de Safari et de Firefox (un parcours a d'abord manqué sous Firefox, la liste décalée ci-dessus : corrigé, puis les essais des rayons et de l'accueil rejoués dans les trois) ; 13 850 liens, boutons et champs sur 6 appareils, aucun recouvert ; grand parcours 24 sur 24 (12 appareils, 44 pages) ; répétition générale sur une base locale : 106 contrôles sur 106 (boutique, administration, espace client).
- **Vitesse** (téléphone moyen, 4G lente, plus grand élément affiché, avant puis après) : accueil 3,8 s puis 3,1 s ; rayon chien 2,6 s puis 2,9 s ; fiche produit 2,5 s puis 2,7 s. Accueil sur téléphone : 10 087 px de haut, puis 7 686 px.
- **Pas encore vérifié** : un vrai téléphone, un lecteur d'écran.

### Le chat et le chien en trois dimensions (1er janvier 2027)
Demande du propriétaire, après avoir vu la nouvelle version (« j'aime ») : « quand je défile vers le bas et vers le haut, une animation 3D sur le chat et le chien, à toi de jouer ». Préparé à part, comme le reste du design, jusqu'à son accord.
- **Premier essai, refusé** : des arches qui basculaient, des animaux qui grandissaient, et un accueil retenu à l'écran sur ordinateur. Retour du propriétaire : « la bannière s'arrête quand on défile », « je ne vois pas le chat et le chien entrer et sortir », « le chat se tourne lui-même, pas sa tête seule ». Il avait raison sur les trois points ; la scène a été refaite.
- **Ce qu'on voit maintenant** : chaque arche est une vraie porte. À l'arrivée, elle s'ouvre et l'animal sort ; le chat regarde le chien, le chien penche la tête. Quand on descend, ils reculent dans leur maison, la porte se ferme, et ils regardent par le hublot ; quand on remonte, même un peu, la porte s'ouvre et ils ressortent. Le mouvement se joue en entier (une seconde) à chaque changement de sens. La page, elle, n'est jamais retenue, et la bande bleue ne s'arrête plus sous la souris (un clic la met toujours en pause). Sur ordinateur, les têtes suivent la souris, et la porte qu'on désigne s'ouvre.
- **Le défilement passe d'abord** : une souris posée sur une porte (ou à côté : le battant passait dessous) la gardait ouverte, et l'animal ne rentrait pas. Une porte ne se rouvre que si la souris bouge vraiment dessus. Le mouvement dure une seconde même sur un téléphone lent. Trouvé par l'essai sous Safari, vérifié avec une vraie molette.
- **Seule la tête tourne** : une carte de profondeur par animal (4 Ko, calculée une fois par `tools/photos/relief.py`) soulève la photo comme un bas-relief ; le programme fait pivoter ce qui est au-dessus du cou (`cou`, dans `src/lib/pets.ts`) et laisse chaque point du corps à sa place. Mesuré : 40 % des points changent sur les têtes, 0,00 % sur les corps. Les photos sont les vraies, rien n'est redessiné.
- **Fichiers** : `src/lib/relief.ts` (le dessin, WebGL sans bibliothèque), `src/lib/au-defilement.ts` (les portes, le sens du défilement), `globals.css` (`.porte-battant`, le hublot est un vrai trou). En « animations réduites », rien ne bouge ; sans WebGL, les portes et les animaux bougent, seule la tête reste droite.
- **Défaut trouvé en filmant l'écran** : avec `preserve-3d`, Chrome trie les plans qui se touchent et coupait les têtes. Une photo d'écran ne le montrait pas toujours : pour une animation, regarder les images du compositeur (`Page.startScreencast`).
- **Revenir en arrière** : le site que les clients voyaient jusqu'au 1er janvier est gardé tout construit sur la branche `hostinger-site-31-12` (il suffit de la déployer chez Hostinger, deux minutes) ; son code est le commit `6b9cf56b3`. Le nouveau design sans la 3D est le commit `06d7dafb7`. Le design ne touche pas à la base : commandes, clients et produits ne bougent pas.

### Les produits en grand (1er janvier 2027)
Remarque du propriétaire sur la page privée : « les grands rayons de la boutique : il manque un cadrage, les produits sont petits, ils ne sont pas mis en valeur ». Mesuré : dans cette partie, le produit tenait dans 82 points sur une arche de 120, perdu au milieu, et le produit montré était le premier du rayon (un désodorisant pour « Litières », un présentoir en carton pour « Arbres à chat »).
- **Accueil, « Les grands rayons »** : chaque rayon a sa vitrine (cadre blanc, arche de couleur) et son produit phare, détouré, deux fois plus grand, qui dépasse un peu de l'arche comme le chat et le chien de leurs portes. Une rangée au doigt, deux rangées de quatre sur ordinateur.
- **Produits phares** : `src/lib/vitrines.ts` dit lequel représente chaque rayon ; `tools/photos/vitrines.py` les détoure (la photo du fabricant, sans son fond blanc ; rien n'est redessiné). Ils servent aussi aux petites portes des pages rayon, agrandies de la même façon.
- **Cartes produit, partout** : d'un fabricant à l'autre, la marge blanche laissait de 25 à 95 % du cadre au produit (146 produits sur 541 sous 70 %). Les vignettes sont recadrées par `scripts/build_images.mjs` (`--vignettes` : à partir des photos du dépôt) : le produit occupe 86 % de sa photo. 1 438 vignettes refaites ; les grandes photos des fiches ne changent pas, et une photo d'ambiance reste entière. Trois photos avaient un trait parasite au bord, effacé.
- **Balance du comparateur** : elle se posait sur les produits larges ; elle est au coin bas droit de la photo, et laisse la place au produit sur les cartes très étroites.
- **Essais** : deux règles de plus (le produit remplit son cadre ; cœur, balance et pastilles ne se touchent pas). L'essai des boutons ne peut plus rester bloqué si une page cesse de se dessiner : il le signale. L'essai des petits écrans cache le bandeau « Version de test » au lieu de le retirer (sur un appareil lent, il revenait).
- **Trouvé par GitHub, pas ici** : sa machine affiche une police de secours plus large, et « Gamme vétérinaire » touchait la balance sur ordinateur. Sous 13 rem de photo, la pastille dit « Vétérinaire » : au moins 43 points d'écart partout, même avant l'arrivée de la police. Un essai s'arrêtait aussi net quand un fichier arrivait après la fermeture de sa page, en entraînant onze autres ; corrigé.
- **Vitesse** : mesurée en paires avec la version d'avant, mêmes conditions (téléphone moyen, 4G lente) : 4,1 s des deux côtés, donc rien de perdu avec les vitrines. Le grand titre apparaissait en fondu, et le navigateur ne le comptait qu'au dessin suivant : il glisse maintenant sans fondu, lisible tout de suite, 3,2 s.

### Mise en ligne du nouveau design (1er janvier 2027, soir)
Après avoir parcouru la page privée, le propriétaire a demandé « Mettre en ligne ».
- **Avant** : le site en ligne jusque-là est gardé tout construit sur la branche `hostinger-site-31-12`. Cette version ne touche pas à la base.
- **Contrôles de GitHub** : un premier envoi arrêté par les essais (pastille et balance, voir ci-dessus), corrigé, puis tout vert : parcours d'achat, boutons, douze appareils, répétition générale.
- **Ordre** : site d'essai d'abord, parcouru comme un client (accueil en 1,2 s, les portes s'ouvrent et se ferment, rayon, fiche, aucune erreur), puis aura-petshop.com, puis le cache de l'hébergeur vidé.
- **Contrôle en ligne** : aura-petshop.com montre la version construite, 10 contrôles sur 10 (toutes les pages du plan, fichiers, sécurité, affichage sur téléphone et ordinateur, prix et disponibilité lus dans la base, panier), 55 réponses sur 55 en une minute, la plus lente en 0,4 s. Le site reste fermé aux moteurs de recherche (décision 20).
- **Fausse alerte** : au premier contrôle, deux machines de GitHub n'ont pas pu ouvrir la connexion, pendant qu'une troisième avait toutes ses réponses. L'hébergeur bloque certaines adresses : relancer le contrôle depuis une autre machine avant de conclure à une panne.
- **Safari chez GitHub** : quatre essais sur 102 dépendaient de la vitesse de la machine (4 images dessinées en 1,5 s, l'essai en voulait 5). Ils attendent maintenant le résultat au lieu de compter le temps. Comme d'autres tombaient à leur tour, `tests/e2e.sh` rejoue seul, sous Safari et Firefox, tout essai tombé (deux fois au plus) ; un vrai défaut reste en échec, et Chrome n'a pas de seconde chance.

### Stock du fournisseur : premier tour complet au rythme d'une fois par jour (1er janvier 2027, soir)
Du 31/12 à 18 h 28 au 01/01 à 19 h 16 (UTC) : 32 passages de 80 lectures, 2 560 lectures réussies, aucun échec, aucun passage mis de côté. Les 2 305 articles en vente ont tous été relus : 1 404 en stock et 901 à zéro chez le fournisseur, et la boutique affiche exactement la même chose ; les 38 formats bloqués à la vente ne sont pas suivis, et c'est voulu. Aucune disponibilité n'a changé (jour férié ; 6 changements le 30/12). Aucune tâche planifiée en échec sur 1 033, base de 27 Mo, pas de nouvelle commande. Rien n'a été modifié.

### Demande d'avis activée (2 janvier 2027)
À la demande du propriétaire, le réglage `emails.scenario.review_request` passe à « oui ». Vérifié avant par un essai à blanc annulé (aucun e-mail ne serait parti : les trois commandes de la base sont des essais, aucune n'est livrée). L'e-mail part cinq jours après la livraison, une seule fois par commande, entre 9 h et 20 h, et mène à « Mes commandes », où chaque article livré a son bouton « Donner mon avis ». Il ne part qu'aux clients qui ont un compte : une commande passée sans compte n'en reçoit pas, parce qu'un avis doit être relié à un achat vérifié.
