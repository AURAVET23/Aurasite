# Mise en route : ce qu'il reste à faire de votre côté

Tout ce qui pouvait être fait sans vos mots de passe est fait et testé. Les étapes ci-dessous demandent
un accès que vous seul avez (GitHub, Supabase, Hostinger) ou une décision commerciale.
Aucun mot de passe ne doit être écrit dans le projet ni dans une conversation : chaque étape indique où le saisir.

## 1. Ouvrir le site de test en ligne (2 minutes)

Le site de test se construit tout seul à chaque modification, mais GitHub ne le publie que si vous l'autorisez une fois.

1. Sur GitHub, ouvrez le dépôt `AURAVET23/Aurasite`, puis **Settings → Pages**.
2. Sous « Build and deployment », choisissez **Source : GitHub Actions**.
3. Onglet **Actions → Site de test → Run workflow**.
4. Après 2 à 3 minutes, le site est à l'adresse **https://auravet23.github.io/Aurasite/**.

Cette adresse n'est pas référencée par Google (balise « noindex » sur chaque page). Elle est branchée sur la
vraie base : les commandes que vous y passez arrivent dans l'administration. Cochez « Commande d'essai » sur
chacune, ou supprimez-les avant l'ouverture (étape 7).

## 2. Régler l'adresse du site dans Supabase (2 minutes)

**Supabase → Authentication → URL Configuration**
- Site URL : `https://auravet23.github.io/Aurasite/` pendant les essais, puis l'adresse définitive.
- Redirect URLs : ajoutez `https://auravet23.github.io/Aurasite/**` (et plus tard `https://votre-domaine/**`).

Sans ce réglage, les liens « confirmer mon adresse » et « nouveau mot de passe » ouvrent une page introuvable.

## 3. Brancher l'envoi d'e-mails (10 minutes)

Créez d'abord une boîte e-mail pour la boutique chez Hostinger (par exemple `commandes@votre-domaine`).
Hostinger indique le serveur d'envoi dans hPanel → E-mails → Configuration (en général `smtp.hostinger.com`, port 465).

**a. E-mails de connexion** (confirmation d'inscription, mot de passe oublié)
- Supabase → Authentication → Emails → SMTP Settings : activez « Custom SMTP » et saisissez serveur, port 465, adresse et mot de passe de la boîte.
- Supabase → Authentication → Emails → Templates : collez les modèles français de `docs/emails-connexion/`.
- Tant que ce n'est pas fait, Supabase n'envoie que quelques e-mails par heure, et seulement aux membres de l'équipe du projet : **les clients ne pourraient pas confirmer leur inscription**.

**b. E-mails de suivi de commande** (commande reçue, confirmée, expédiée, prête, livrée, annulée, retour en stock)
- Supabase → Edge Functions → Secrets, ajoutez :
  - `MAIL_FROM` : `AURA PET SHOP <commandes@votre-domaine>`
  - `SMTP_HOST`, `SMTP_PORT` (`465`), `SMTP_USER`, `SMTP_PASS`
- Dans l'administration du site, page **E-mails** : saisissez l'adresse de l'équipe et l'adresse du site, puis cliquez sur « Envoyer un e-mail d'essai ».
- Tant que ces secrets manquent, les e-mails sont préparés puis marqués « Non envoyé ». Rien ne part plus tard par surprise, et les commandes fonctionnent normalement.

L'envoi réel n'a pas pu être essayé sans vos identifiants : l'e-mail d'essai de l'administration est la vérification à faire.

## 4. Créer votre compte administrateur (5 minutes)

1. Sur le site de test, créez votre compte (« Mon compte → Créer un compte ») et confirmez l'e-mail reçu.
2. Supabase → SQL Editor, exécutez en remplaçant l'adresse :

```sql
insert into public.staff (user_id, role)
select id, 'admin' from auth.users where email = 'votre-adresse@exemple.tn';
```

3. Ouvrez `/admin/` sur le site : tableau de bord, commandes, produits et prix, codes promo, clients, avis, e-mails, réglages.

Pour un collaborateur, même requête avec `'manager'` (tout sauf les réglages) ou `'support'`.

## 5. Informations que vous seul pouvez donner

| Information | Où la saisir | Effet tant qu'elle manque |
|---|---|---|
| Numéro WhatsApp, téléphone, adresse | GitHub → Settings → Variables (`WHATSAPP`, `PHONE`, `EMAIL`, `ADDRESS`) | Les boutons WhatsApp et les coordonnées ne s'affichent pas |
| Raison sociale, matricule fiscal, registre | Pages « Mentions légales » et « CGV » (brouillons signalés) | Les pages restent marquées « à compléter » |
| Seuil de livraison offerte | Administration → Réglages | Pas de livraison offerte |
| Tarifs au-delà de 5 kg | Administration → Réglages → Tarifs de livraison | « Frais à confirmer » : vous les fixez à l'appel |
| Règles du programme de fidélité | À décider ensemble | Programme masqué |

Rien de tout cela n'a été inventé : chaque valeur absente est simplement masquée sur le site.

## 6. Mettre en ligne sur Hostinger (après votre validation)

Rien n'est envoyé chez Hostinger tant que vous ne le déclenchez pas.

1. GitHub → Settings → Secrets and variables → Actions.
   - Secrets : `HOSTINGER_FTP_HOST`, `HOSTINGER_FTP_USER`, `HOSTINGER_FTP_PASSWORD` (hPanel → Fichiers → Comptes FTP).
   - Variables : `HOSTINGER_FTP_DIR` (dossier du site de la boutique, terminé par `/`), `SITE_URL`.
2. GitHub → Actions → **Mise en ligne Hostinger → Run workflow**, saisissez `PUBLIER`.
3. Laissez « Autoriser les moteurs de recherche » décoché jusqu'au lancement officiel.

Le dossier `HOSTINGER_FTP_DIR` doit être celui de la boutique : ne visez jamais le site d'AURA Clinique Vétérinaire.

## 7. Avant l'ouverture

- Supprimez les commandes d'essai (Supabase → SQL Editor) : `delete from public.orders where is_test;`
- Repassez sur l'administration → E-mails : l'état doit indiquer « Envoi actif ».
- Passez une vraie commande de bout en bout depuis un téléphone.
