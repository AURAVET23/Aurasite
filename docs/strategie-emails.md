# Stratégie e-mails — AURA PET SHOP

Ce document dit **quel e-mail part, à qui, quand et pourquoi**, et comment les mettre en route un par un.
Tout ce qui est décrit ici est déjà construit et testé ; rien ne part tant que la messagerie n'est pas branchée
et que le scénario n'est pas allumé dans **Administration → E-mails**.

## 1. Les règles qui ne bougent pas

1. **Deux familles, deux règles.**
   - *E-mails de service* (commande, vérification de l'adresse, retour en stock demandé) : envoyés à toute personne concernée, sans accord préalable, parce qu'elle les attend.
   - *E-mails d'offres* (bienvenue, rappel de panier, réassort, promotions, nouveautés) : envoyés **seulement** aux personnes qui ont dit oui, et qui ne se sont pas désabonnées.
2. **Un oui qui se prouve.** L'accord vient d'une case **décochée par défaut** (inscription, commande) ou de l'infolettre, confirmée par un lien reçu par e-mail (double confirmation). La date de l'accord est gardée.
3. **Un non en un clic.** Chaque e-mail d'offres porte un lien de désabonnement qui fonctionne sans se connecter, et le bouton « Se désabonner » de Gmail / Outlook / Apple Mail. Un désabonné ne reçoit plus aucune offre ; il continue à recevoir le suivi de ses commandes.
4. **Jamais trop.** Au plus **un e-mail d'offres toutes les 72 heures** par personne (réglable). Si deux scénarios tombent en même temps, le premier passe, l'autre est abandonné — il n'est pas reporté.
5. **Jamais la nuit.** Les offres ne partent qu'entre **9 h et 20 h, heure de Tunis**.
6. **Jamais deux fois.** Chaque e-mail a une empreinte unique : une même commande, un même panier, un même anniversaire ne déclenchent qu'un seul envoi.
7. **Rien d'inventé.** Les prix sont ceux de la base au moment de l'envoi. Un code promo n'apparaît que s'il existe, qu'il est actif et dans ses dates. Aucun faux compte à rebours, aucun « plus que 2 en stock » qui ne soit pas vrai.

## 2. E-mails de service (toujours actifs)

| E-mail | Déclencheur | Contenu |
|---|---|---|
| Confirmez votre adresse | Création de compte | Bouton de confirmation **et** code à 6 chiffres (les deux marchent) |
| Nouveau mot de passe | Demande du client | Lien valable une heure |
| Changement d'adresse e-mail | Demande du client | Confirmation sur l'ancienne et la nouvelle adresse |
| Commande reçue | Commande passée | Récapitulatif, total, mode de remise, « nous vous appelons pour confirmer » |
| Commande confirmée | L'équipe confirme | Rappel du délai et du mode de remise |
| En attente fournisseur | L'équipe l'indique | Explication honnête du délai |
| Prête à retirer | Statut « prête » | Adresse et horaires du retrait |
| Expédiée | Statut « expédiée » | Transporteur et numéro de suivi s'ils sont renseignés |
| Livrée / retirée | Statut « livrée » | Remerciement, lien vers la commande |
| Annulée | Statut « annulée » | Motif s'il est renseigné |
| Retour en stock | Le produit redevient disponible | Envoyé uniquement à ceux qui ont cliqué « Prévenez-moi » |
| Confirmez votre inscription | Inscription à l'infolettre | Lien de confirmation (sans clic : aucune offre envoyée) |
| Nouvelle commande (équipe) | Commande passée | Vers l'adresse de l'équipe : client, téléphone, articles |

## 3. Scénarios automatiques (à allumer un par un)

Tous sont **éteints** au départ. Réglages dans **Administration → E-mails → Scénarios automatiques**.

| Scénario | Quand | À qui | Contenu | Réglage |
|---|---|---|---|---|
| **Bienvenue** | Dans les 3 jours suivant l'accord (compte confirmé ou infolettre confirmée) | Nouveaux inscrits ayant dit oui | Ce que la personne va recevoir, paiement à la livraison et retrait gratuit, lien avec la clinique, assistant « Trouver la bonne alimentation ». Code de bienvenue **si vous en choisissez un** | Code promo au choix (aucun par défaut) |
| **Votre avis** | 5 jours après la livraison | Clients d'une commande livrée dont au moins un article n'a pas d'avis | Lien direct vers la commande pour noter les produits. Une seule fois par commande | Délai en jours |
| **Panier laissé de côté** | 4 heures après la dernière modification du panier, jusqu'à 7 jours | Clients **connectés** ayant dit oui, sans commande depuis | Les articles du panier avec leurs prix du moment, bouton « Reprendre mon panier » qui le recharge sur n'importe quel appareil | Délai en heures |
| **Bientôt la fin du sac ?** | 25 jours après la livraison | Clients ayant acheté de l'alimentation, des friandises ou de la litière, sans commande depuis | Les mêmes produits, bouton « Commander à nouveau » | Délai en jours |
| **Prix en baisse** | Dans les 2 jours suivant une baisse d'au moins 5 % | Clients ayant le produit dans leurs favoris | Ancien prix, nouveau prix, lien vers la fiche | — |
| **Des nouvelles d'AURA** | 90 jours après la dernière commande | Clients ayant dit oui, inactifs | Un mot personnel avec le prénom des animaux enregistrés ; les promotions en cours s'il y en a, sinon un simple rappel de la boutique | Délai en jours |
| **Joyeux anniversaire** | Le jour anniversaire de l'animal (10 mois au moins après sa naissance) | Clients ayant renseigné la date de naissance | Message personnalisé. Code cadeau **si vous en choisissez un** | Code promo au choix (aucun par défaut) |

Ce qui a été volontairement **écarté** :
- un deuxième et un troisième rappel de panier : sur une petite clientèle locale, l'insistance coûte plus qu'elle ne rapporte ;
- le rappel de panier aux visiteurs non connectés : il faudrait capter leur adresse avant qu'ils aient accepté quoi que ce soit ;
- les messages de fausse urgence (« votre panier expire dans 1 h ») : contraires à la règle 7.

## 4. Campagnes ponctuelles (promotions, nouveautés, conseils)

Dans **Administration → Campagnes** : objet, phrase d'aperçu, texte d'introduction, produits mis en avant (prix lus dans la base à l'envoi), code promo éventuel, bouton. Trois gestes : *enregistrer le brouillon*, *m'envoyer un essai*, *envoyer*. Le nombre exact de destinataires s'affiche avant l'envoi.

**Publics possibles** : toutes les personnes inscrites · propriétaires de chat · propriétaires de chien · clients ayant déjà commandé · inscrits n'ayant jamais commandé.

**Rythme conseillé** : une à deux campagnes par mois au maximum, jamais deux dans la même semaine. Une campagne compte dans le plafond de 72 heures.

**Idées de calendrier** (à adapter ; aucune n'est programmée d'office) :

| Période | Thème | Public |
|---|---|---|
| Mars – avril | Saison des puces et des tiques : antiparasitaires, shampooings, conseils de la clinique | Tous |
| Juin – août | Chaleur : fontaines, gamelles, tapis rafraîchissants, hydratation du chat | Tous |
| 8 août | Journée internationale du chat | Propriétaires de chat |
| 26 août | Journée mondiale du chien | Propriétaires de chien |
| Septembre | Rentrée : reprise des routines, jouets d'occupation pour les journées seul | Tous |
| 4 octobre | Journée mondiale des animaux | Tous |
| Novembre – décembre | Froid : couchages, manteaux ; idées cadeaux de fin d'année | Tous |
| À chaque arrivage | Nouvelles références ou retour d'une marque attendue | Selon l'espèce |
| Toute l'année | Conseil nutrition signé de la clinique, sans promotion | Selon l'espèce |

Un conseil utile sans rien à vendre, de temps en temps, protège le taux de désabonnement mieux que n'importe quelle remise.

## 5. Ordre de mise en route conseillé

1. **Brancher la messagerie**, s'envoyer l'e-mail d'essai, passer une vraie commande test et lire les e-mails reçus sur un téléphone.
2. **Semaine 1** : e-mails de service seuls. Vérifier qu'ils arrivent en boîte de réception et non en indésirables.
3. **Semaine 2** : allumer **Votre avis**. Les premiers avis nourrissent les fiches produit.
4. **Semaine 3** : allumer **Bienvenue** (avec ou sans code) et **Bientôt la fin du sac ?**.
5. **Ensuite** : **Panier laissé de côté**, **Prix en baisse**, **Joyeux anniversaire**.
6. **Après 3 mois d'activité** : **Des nouvelles d'AURA** (il n'a personne à qui écrire avant).
7. **Première campagne** quand la liste dépasse quelques dizaines d'abonnés confirmés.

## 6. Quel service envoie quoi

| Famille | Service | Pourquoi |
|---|---|---|
| E-mails de service | **Cloudflare Email Service** | Conçu pour ces messages ; domaine authentifié (SPF, DKIM, DMARC) |
| E-mails d'offres et campagnes | **Boîte e-mail du nom de domaine** (SMTP, port 465) | Cloudflare **interdit** les envois marketing sur son service ; les mélanger ferait courir un risque de blocage aux e-mails de commande |

Si un seul des deux est branché, l'autre famille reste en attente dans la file et l'administration l'indique.
Tant que la boutique n'a pas son propre nom de domaine, **aucun des deux ne peut être branché** : on n'envoie pas
depuis une adresse Gmail, et on ne touche pas au domaine de la clinique.

## 7. Suivre les résultats

**Administration → E-mails → Résultats** montre, pour chaque type d'e-mail sur les 30 derniers jours : le nombre
envoyé, le nombre en échec, et le nombre de destinataires qui ont **commandé dans les 7 jours suivants**. Ce
dernier chiffre dit « ils ont commandé après », pas « ils ont commandé grâce à » ; il sert à comparer les
scénarios entre eux, pas à se féliciter.

Il n'y a volontairement **aucun pixel de suivi** ni lien traqué : Apple Mail ouvre les e-mails à la place des
gens depuis 2021, ce qui rend les « taux d'ouverture » trompeurs, et les clients n'ont rien demandé de tel.
Pour mesurer une campagne précisément, lui donner **son propre code promo** : le nombre d'utilisations se lit
dans **Administration → Codes promo**.

Signaux d'alerte :
- plus de 5 désabonnements pour 1 000 e-mails d'offres → ralentir le rythme ;
- des e-mails « en échec » qui se répètent → adresse d'expédition ou authentification du domaine à revoir ;
- un scénario sans aucune commande suivante au bout de 2 mois → l'éteindre ou revoir son délai.

## 8. Repères du métier (à lire avec prudence)

Ces chiffres viennent d'éditeurs de logiciels d'e-mailing, surtout sur des boutiques américaines bien plus
grandes. Ils indiquent **un ordre de priorité**, pas un résultat à attendre à Hammamet.

- Les e-mails automatiques représentent une toute petite part des envois mais une grande part du chiffre d'affaires venu de l'e-mail : environ 2 % des envois pour 30 % des revenus chez Omnisend (2025), 5,3 % des envois pour près de 41 % des revenus chez Klaviyo (2026). → *Les scénarios passent avant les campagnes.*
- Le rappel de panier est le scénario qui rapporte le plus par destinataire. → *C'est pourquoi il existe, en un seul rappel.*
- L'e-mail de retour en stock a le meilleur taux de conversion des automatismes (6,46 % chez Omnisend). → *Le bouton « Prévenez-moi » est sur chaque fiche en rupture.*
- Les e-mails de bienvenue sont ouverts deux à trois fois plus que les campagnes. → *C'est le bon endroit pour présenter la clinique et l'assistant de choix.*
- Dans l'animalerie, l'achat qui revient (réassort) est le cœur du modèle des leaders : Chewy indique un panier moyen plus élevé sur ses commandes récurrentes. → *Le rappel de réassort et le bouton « Commander à nouveau » en sont la version sans abonnement ni carte bancaire.*
- En Tunisie, le paiement à la livraison reste la norme et la confiance passe par le contact direct. → *Les e-mails de commande annoncent l'appel de confirmation ; WhatsApp reste proposé à chaque étape.*

Sources : [Omnisend — e-mail marketing e-commerce](https://www.omnisend.com/blog/ecommerce-email-marketing/) ·
[Omnisend — bonnes pratiques d'automatisation](https://www.omnisend.com/blog/email-automation-best-practices/) ·
[Darkroom — repères par scénario 2026](https://www.darkroomagency.com/observatory/email-marketing-benchmarks-ecommerce-2026) ·
[Stripo — automatisation 2026](https://research.stripo.email/email-automation-benchmarks-2026) ·
[Klaviyo — rapport de référence 2025](https://view.ceros.com/klaviyo/2025-benchmark-report-us/p/3) ·
[Global Pet Industry — Chewy et Petco](https://globalpetindustry.com/news/chewy-and-petco-target-growth-through-ai-loyalty-and-recurring-sales/) ·
[Baymard — ergonomie des animaleries en ligne](https://baymard.com/industries/pet-food-and-care-ux) ·
[La Presse — paiement à la livraison](https://www.lapresse.tn/2026/02/09/e-commerce-le-paiement-a-la-livraison-freine-encore-la-transition-digitale/) ·
[trade.gov — e-commerce en Tunisie](https://www.trade.gov/country-commercial-guides/tunisia-ecommerce)
