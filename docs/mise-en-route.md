# Mise en route : ce qui est en place, ce qu'il reste de votre côté

État au 31/12/2026. Aucun mot de passe ne doit être écrit dans le projet ni dans une conversation :
chaque étape indique où le saisir. Les décisions commerciales en attente sont dans `docs/decisions-proprietaire.md`.

## 1. En place

| Élément | État |
|---|---|
| Site public | **https://aura-petshop.com**, chez Hostinger. Fermé aux moteurs de recherche jusqu'à votre décision (étape 2.4) |
| Base Supabase | Installée. Comptes, commandes, prix, stock et e-mails y sont enregistrés |
| E-mails | Envoyés par `commandes@aura-petshop.com` : vérification de l'adresse, suivi de commande, retour en stock, alerte de nouvelle commande à l'équipe. Les e-mails d'offres sont construits et éteints (`docs/strategie-emails.md`) |
| Connexion | Adresses de retour et « Send Email hook » réglés : inscription et mot de passe oublié fonctionnent, en français |
| Équipe | Administration → **Équipe** : la personne crée d'abord son compte sur le site, puis un administrateur lui donne un rôle. **Employé** : commandes, préparation, messages. **Gestionnaire** : en plus, tableau de bord, produits, prix, codes promo, avis et clients. **Administrateur** : tout, y compris les réglages, les e-mails, les campagnes et l'équipe |
| Site de test | https://auravet23.github.io/Aurasite/demo/ (tout est simulé dans le navigateur, rien n'est enregistré) et https://auravet23.github.io/Aurasite/ (**branché sur la vraie base** : une commande passée là est une vraie commande). Aucun des deux n'est référencé |

## 2. Ce qu'il reste de votre côté

### 2.1 Mentions légales et coordonnées

GitHub → Settings → Secrets and variables → Actions → **Variables**. Une valeur absente est masquée sur le site, jamais inventée.

| Variable | Contenu |
|---|---|
| `LEGAL_NAME`, `LEGAL_FORM` | Raison sociale, forme juridique |
| `LEGAL_RNE`, `LEGAL_TAX_ID` | Registre national des entreprises, matricule fiscal |
| `LEGAL_ADDRESS`, `LEGAL_PUBLISHER` | Siège social, responsable de la publication |
| `WHATSAPP`, `EMAIL` | Numéro WhatsApp et e-mail affichés aux clients (tant qu'ils manquent, ces boutons ne s'affichent pas) |
| `PHONE`, `ADDRESS`, `MAPS_URL` | Facultatif : remplacent le téléphone, l'adresse de retrait et l'itinéraire déjà renseignés |

Elles apparaissent à la publication suivante (partie 3).

### 2.2 Livraison

Administration → **Réglages** : tarifs au-dessus de 5 kg, seuil de livraison offerte. Le transporteur et le délai annoncé sont à décider
(les textes de l'accueil, des fiches, de la page Livraison et de la FAQ se changent ensuite dans le code).

### 2.3 Stock du fournisseur

Administration → **Réglages → Stock du fournisseur** : choisissez le rythme, puis « Activer le relevé ». Conseil : une fois par jour, après avoir
prévenu le fournisseur, ou mieux, avec un fichier de stock envoyé par lui (`docs/stock-fournisseur.md`).

### 2.4 Ouvrir la boutique à Google

Quand vous aurez parcouru le site et complété les mentions légales : variable GitHub `SITE_INDEXABLE` = `true`, puis une publication (partie 3).
Pour refermer, supprimez la variable et publiez de nouveau.

### 2.5 Avant de l'annoncer aux clients

- Une vraie commande de bout en bout depuis un iPhone ou un iPad (les essais automatiques simulent ces appareils, ils ne remplacent pas un vrai Safari).
- Les commandes d'essai sont marquées « de test » et ne comptent dans aucun chiffre. Pour les effacer : Supabase → SQL Editor, `delete from public.orders where is_test;`

## 3. Comment une mise à jour circule

```
modification poussée sur GitHub (branche main)
        │
        └─ Contrôle qualité ......... types, modèles d'e-mail, règles de la base, parcours client,
             │                        tous les liens et boutons, répétition générale
             │  (rien ne continue si un seul contrôle échoue)
             ├─ Base Supabase ....... nouvelles migrations et fonctions, si les deux accès sont donnés (partie 4)
             ├─ Site de test ........ les deux adresses github.io
             └─ Essai Hostinger ..... prépare la version du site public (branche `hostinger-site`)
```

**Rien ne part sur aura-petshop.com par surprise** : Hostinger prend la branche `hostinger-site` quand on le lui demande (Claude le fait, à votre demande,
par le connecteur Hostinger), puis la chaîne « État du site d'essai » contrôle le site en ligne et dit s'il montre bien la dernière version construite.
Après un simple changement de variable : GitHub → Actions → **Essai Hostinger** → Run workflow, puis la même demande de publication.

Ne visez jamais le site d'AURA Clinique Vétérinaire, hébergé sur le même compte.

## 4. Réglages, pour s'y retrouver plus tard

**Supabase → Edge Functions → Secrets**

| Secret | Rôle |
|---|---|
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | La boîte qui envoie les e-mails. Si vous changez son mot de passe chez Hostinger, changez aussi `SMTP_PASS`, sinon plus aucun e-mail ne part |
| `MAIL_FROM`, `MAIL_REPLY_TO` | Expéditeur affiché, adresse de réponse (facultatifs) |
| `SEND_EMAIL_HOOK_SECRET` | Le secret donné par Supabase → Authentication → Hooks → Send Email hook |
| `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN` | Facultatif : envoi des e-mails de service par Cloudflare plutôt que par la boîte |

**Vérifier les e-mails** : Administration → E-mails, « Envoyer un e-mail d'essai ». L'état en haut de page doit être « Envoi actif ».

**Supabase → Authentication → URL Configuration** : Site URL `https://aura-petshop.com/`, et dans Redirect URLs `https://aura-petshop.com/**` ainsi que
`https://auravet23.github.io/Aurasite/**` pour le site de test.

**GitHub → Settings → Secrets and variables → Actions** (facultatif) : avec `SUPABASE_ACCESS_TOKEN` (supabase.com → Account → Access Tokens) et
`SUPABASE_DB_PASSWORD` (Supabase → Project Settings → Database), les changements de la base s'installent tout seuls après un contrôle réussi et un essai
à blanc. Sans eux, la chaîne « Base Supabase » s'arrête proprement, et chaque changement est installé à la main avant la publication.

**Site de test qui ne s'affiche plus** : GitHub → Settings → Pages → Source « Deploy from a branch », branche `gh-pages`, dossier `/ (root)`, puis Save.

**Autre voie de publication, par FTP** (jamais utilisée) : chaîne « Mise en ligne Hostinger », décrite en tête de `.github/workflows/mise-en-ligne-hostinger.yml`.
