# Mise en route : ce qu'il reste à faire de votre côté

Tout ce qui pouvait être fait sans vos mots de passe est fait et testé. Les étapes ci-dessous demandent
un accès que vous seul avez (GitHub, Supabase, Cloudflare, Hostinger) ou une décision commerciale.
Aucun mot de passe ne doit être écrit dans le projet ni dans une conversation : chaque étape indique où le saisir.

## Comment une mise à jour circule

```
modification poussée sur GitHub (branche main)
        │
        ├─ Contrôle qualité ......... types, modèles d'e-mail, 332 règles de la base,
        │                             64 parcours client, tous les liens et boutons sur 11 appareils
        ├─ Base Supabase ............ nouvelles migrations + fonction d'envoi (si le dossier supabase/ a changé)
        ├─ Site de test ............. https://auravet23.github.io/Aurasite/ et …/Aurasite/demo/ (non référencés)
        └─ Mise en ligne Hostinger .. seulement à votre demande, et seulement si les deux premiers sont verts
```

Rien ne part chez Hostinger par surprise : la mise en ligne se déclenche à la main (étape 6), ou
automatiquement le jour où vous le décidez (variable `MISE_EN_LIGNE_AUTO`).

## 1. Le site de test est en ligne

Deux adresses, aucune n'est référencée par Google (balise « noindex » sur chaque page) :

| Adresse | Ce que c'est | Ce qu'on peut y essayer |
|---|---|---|
| **https://auravet23.github.io/Aurasite/demo/** | La démonstration : tout est simulé dans votre navigateur, rien n'est enregistré ailleurs | Tout le parcours client sans aucun réglage : recherche, assistant de choix, panier, commande, création de compte (le code de vérification s'affiche à l'écran), suivi, avis, favoris. Pas d'administration |
| **https://auravet23.github.io/Aurasite/** | Le site branché sur la vraie base Supabase | Catalogue et prix en direct, commande sans compte (elle arrive dans l'administration), suivi de commande. La création de compte et l'administration demandent les étapes 3 à 5 |

GitHub reconstruit les deux à chaque modification (chaîne « Site de test », qui pousse le site sur la branche `gh-pages`).
Si un jour elles ne s'affichent plus : dépôt GitHub → **Settings → Pages** → Source « Deploy from a branch »,
branche `gh-pages`, dossier `/ (root)`, puis Save.

Les commandes passées sur la seconde adresse sont de vraies lignes dans la base : supprimez-les avant l'ouverture (étape 8).

## 2. Relier GitHub à Supabase (5 minutes, une seule fois)

**GitHub → Settings → Secrets and variables → Actions → Secrets**, ajoutez :

| Secret | Où le trouver |
|---|---|
| `SUPABASE_ACCESS_TOKEN` | supabase.com → votre avatar → Account → Access Tokens → Generate new token |
| `SUPABASE_DB_PASSWORD` | Supabase → Project Settings → Database → Database password (« Reset » si vous ne l'avez plus) |

Ensuite, chaque modification de la base poussée sur GitHub s'applique toute seule, après un essai à blanc.
Tant que ces deux secrets manquent, la chaîne « Base Supabase » s'arrête proprement avec un rappel et ne touche à rien.
Les 18 migrations actuelles sont déjà installées et enregistrées : la première exécution n'aura rien à rejouer.

## 3. Régler l'adresse du site dans Supabase (2 minutes)

**Supabase → Authentication → URL Configuration**
- Site URL : `https://auravet23.github.io/Aurasite/` pendant les essais, puis l'adresse définitive.
- Redirect URLs : ajoutez `https://auravet23.github.io/Aurasite/**` (et plus tard `https://votre-domaine/**`).

Sans ce réglage, les liens « confirmer mon adresse » et « nouveau mot de passe » ouvrent une page introuvable.

## 4. Brancher les e-mails

Il faut **un nom de domaine pour la boutique**. On n'envoie pas depuis une adresse Gmail, et on ne touche pas
au domaine d'AURA Clinique Vétérinaire sans décision explicite de votre part.

Tous les secrets ci-dessous se saisissent dans **Supabase → Edge Functions → Secrets**.

### a. E-mails de service, par Cloudflare (commande, vérification de l'adresse, retour en stock)

1. Ajoutez le domaine de la boutique à votre compte Cloudflare (ses DNS doivent être gérés par Cloudflare).
2. Dans Cloudflare, activez **Email Service → Email Sending** pour ce domaine : Cloudflare ajoute lui-même les enregistrements d'authentification (SPF, DKIM, DMARC).
3. Créez un jeton d'API limité à l'envoi d'e-mails (My Profile → API Tokens).
4. Secrets à saisir :
   - `CLOUDFLARE_ACCOUNT_ID` : identifiant du compte (colonne de droite du tableau de bord Cloudflare)
   - `CLOUDFLARE_API_TOKEN` : le jeton créé à l'instant
   - `MAIL_FROM` : `AURA PET SHOP <commandes@votre-domaine>`
   - `MAIL_REPLY_TO` (facultatif) : l'adresse où arrivent les réponses des clients

### b. E-mails d'offres, par la boîte e-mail du domaine (bienvenue, rappels, campagnes)

Cloudflare interdit les e-mails promotionnels sur son service d'envoi : ils passent par une boîte classique.

1. Créez une boîte chez Hostinger (hPanel → E-mails), par exemple `bonjour@votre-domaine`.
2. Secrets à saisir : `SMTP_HOST` (en général `smtp.hostinger.com`), `SMTP_PORT` (`465`), `SMTP_USER`, `SMTP_PASS`.

> Pour démarrer simplement, **la boîte du point b suffit à tout** : sans Cloudflare, les e-mails de service
> passent aussi par elle. Cloudflare ajoute de la fiabilité aux e-mails de commande, il n'est pas indispensable le premier jour.

### c. Vérification de l'adresse à l'inscription

1. **Supabase → Authentication → Sign In / Providers → Email** : « Confirm email » doit être activé.
2. **Supabase → Authentication → Hooks → Send Email hook** : type HTTPS, adresse
   `https://kejuzvithfgkvuhxguon.supabase.co/functions/v1/send-emails`, puis « Generate secret ».
3. Copiez ce secret (il commence par `v1,whsec_`) dans le secret de fonction `SEND_EMAIL_HOOK_SECRET`.

Le client reçoit alors un e-mail en français aux couleurs de la boutique, avec un bouton **et** un code à
6 chiffres ; les deux fonctionnent. Tant que le point c n'est pas fait, Supabase envoie ses propres e-mails,
en anglais, à quelques personnes par heure seulement : **les clients ne pourraient pas confirmer leur inscription**.
(Solution de repli sans le hook : Authentication → Emails → SMTP Settings avec la boîte du point b, et les
modèles français de `docs/emails-connexion/`.)

### d. Vérifier

Dans l'administration du site, page **E-mails** : saisissez l'adresse de l'équipe et l'adresse du site, puis
« Envoyer un e-mail d'essai ». L'état en haut de page doit passer à « Envoi actif ».

**L'envoi réel n'a pas pu être essayé sans vos identifiants.** L'appel à Cloudflare suit sa documentation,
mais seul l'e-mail d'essai prouvera qu'il fonctionne chez vous. Tant que les secrets manquent, les e-mails sont
préparés puis marqués « Non envoyé » : rien ne part plus tard par surprise, et les commandes fonctionnent normalement.

Les scénarios d'offres (bienvenue, panier, réassort…) sont tous **éteints** : voir `docs/strategie-emails.md`
pour l'ordre dans lequel les allumer.

## 5. Créer votre compte administrateur (5 minutes)

1. Créez votre compte, de l'une des deux façons :
   - sur le site de test (« Mon compte → Créer un compte »), une fois les e-mails branchés (étape 4) ;
   - **ou tout de suite, sans e-mail** : Supabase → Authentication → Users → **Add user → Create new user**,
     avec votre adresse, un mot de passe de votre choix, et la case **Auto Confirm User** cochée.
2. Supabase → SQL Editor, exécutez en remplaçant l'adresse :

```sql
insert into public.staff (user_id, role)
select id, 'admin' from auth.users where email = 'votre-adresse@exemple.tn';
```

3. Ouvrez `/admin/` sur le site : tableau de bord, commandes, articles à préparer, messages des clients, produits et prix, codes promo, clients, avis,
   e-mails, campagnes, réglages.

Pour un collaborateur, même requête avec `'manager'` (tout sauf les réglages) ou `'support'`.

## 6. Mettre en ligne sur Hostinger (après votre validation)

1. **GitHub → Settings → Secrets and variables → Actions.**
   - Secrets : `HOSTINGER_FTP_HOST`, `HOSTINGER_FTP_USER`, `HOSTINGER_FTP_PASSWORD` (hPanel → Fichiers → Comptes FTP).
   - Variables : `HOSTINGER_FTP_DIR` (dossier du site de la boutique, terminé par `/`), `SITE_URL`.
2. **GitHub → Actions → Mise en ligne Hostinger → Run workflow**, saisissez `PUBLIER`.
3. Laissez « Autoriser les moteurs de recherche » décoché jusqu'au lancement officiel.

La chaîne rejoue d'abord tout le contrôle qualité, met la base à jour, puis envoie le site. Si une étape
échoue, rien n'est publié.

Le dossier `HOSTINGER_FTP_DIR` doit être celui de la boutique : ne visez jamais le site d'AURA Clinique Vétérinaire.

Quand vous voudrez que chaque modification validée parte toute seule en ligne : créez la variable
`MISE_EN_LIGNE_AUTO` avec la valeur `true`. Pour revenir au mode manuel, supprimez-la.

## 7. Informations que vous seul pouvez donner

| Information | Où la saisir | Effet tant qu'elle manque |
|---|---|---|
| Numéro WhatsApp, e-mail de contact | GitHub → Settings → Variables (`WHATSAPP`, `EMAIL`) | Les boutons WhatsApp (dont « Commander sur WhatsApp ») et l'e-mail ne s'affichent pas |
| Téléphone, adresse du retrait, repère | Déjà renseignés dans `src/lib/config.ts` (28 741 717 ; avenue Assad Ibn El Fourat, route touristique, 8050 Hammamet ; en face du Radisson Blu). Pour les changer sans toucher au code : variables `PHONE`, `ADDRESS` | Sans objet |
| Lien Google Maps de la boutique | GitHub → Settings → Variables (`MAPS_URL`) : le lien « Partager » de la fiche Google Maps de la boutique | Le bouton « Itinéraire » ouvre Google Maps sur l'adresse écrite (avenue Assad Ibn El Fourat, Hammamet), moins précis qu'une fiche |
| Siège social | GitHub → Settings → Variables (`LEGAL_ADDRESS`) | La ligne « Siège social » ne s'affiche pas (elle n'est jamais déduite de l'adresse du retrait) |
| Raison sociale, forme juridique, registre, matricule fiscal, responsable de la publication | GitHub → Settings → Variables (`LEGAL_NAME`, `LEGAL_FORM`, `LEGAL_RNE`, `LEGAL_TAX_ID`, `LEGAL_PUBLISHER`) | Ces lignes ne s'affichent pas dans les mentions légales ni les CGV (aucun texte d'attente n'est montré) |
| Seuil de livraison offerte | Administration → Réglages | Pas de livraison offerte, pas de jauge dans le panier |
| Tarifs au-delà de 5 kg | Administration → Réglages → Tarifs de livraison | « Frais à confirmer » : vous les fixez à l'appel |
| Codes de bienvenue et d'anniversaire | Administration → Codes promo, puis E-mails → Scénarios | Ces e-mails partent sans réduction |
| Règles du programme de fidélité | À décider ensemble | Programme masqué |

Rien de tout cela n'a été inventé : chaque valeur absente est simplement masquée sur le site.

## 8. Avant l'ouverture

- Supprimez les commandes d'essai (Supabase → SQL Editor) : `delete from public.orders where is_test;`
- Administration → E-mails : l'état doit indiquer « Envoi actif ».
- Créez un compte client avec une vraie adresse : l'e-mail de vérification doit arriver en moins d'une minute.
- Passez une vraie commande de bout en bout depuis un téléphone, puis une seconde depuis un iPhone ou un iPad
  (les essais automatiques simulent ces appareils, ils ne remplacent pas un vrai Safari).
