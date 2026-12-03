# Audit de la base produits, des photos et du logo

Source : `AURA_Base_Produits_COMPLETE.xlsx` (Drive « Aura pet shop / Base de données », version du 29/11/2026). Audit rejouable : `npm run catalog` régénère `data/audit.json`.

Les sections ci-dessous décrivent la **base 1 seule** (état du 29/11). La **base 2**, fusionnée le 03/12/2026, est décrite à la fin : « Base 2 — fusion du 03/12/2026 ».

## Résultat global

| Contrôle | Résultat |
|---|---|
| Fiches produit | 369 — aucun identifiant ni nom en double |
| Variantes (articles vendables) | 1 175 — chaque produit a au moins une variante, « Nb variantes » exact partout |
| Prix | 1 175 prix présents, aucun nul ; min/max des fiches cohérents avec les variantes |
| Marques / catégories | 33 marques, 43 rubriques (5 racines : Chat, Chien, Hygiène & soins, Santé, Transport) |
| Gamme vétérinaire | 48 produits (Royal Canin Veterinary, Virbac) |
| EAN | 1 098 renseignés, aucun doublon ; **77 manquants**, **5 invalides** (clé de contrôle fausse) |
| Photos | 1 107 fichiers référencés, **tous présents dans le Drive** (1 113 fichiers, 278 Mo) ; 57 variantes sans photo, 201 photos en basse résolution |
| Logo | PNG 800×400 transparent, exploitable ; couleurs réelles : corail `#E8705F`, bleu nuit `#0F2A4D` |

## Points à corriger par AURA (aucune donnée inventée de notre côté)

### 1. EAN invalides (5) — à relire sur l'emballage
Ces codes ne passent pas le contrôle GS1 : ils ne sont pas publiés sur le site tant qu'ils ne sont pas corrigés.

| SKU | EAN saisi | Produit | Variante |
|---|---|---|---|
| AURA-0140-08 | 79949328905 | Felican CatMio – Lot de balles & souris pour chat | 4 souris Stripes |
| AURA-0241-06 | 4032254775214 | Josera Fiesta Plus & Sensi Plus – Croquettes pour chien adulte | Fiesta Plus 12,5 kg |
| AURA-0251-02 | 5999053694536 | Julius-K9 Manchettes & chiffon de motivation | Manchette Nylon 20x 9cm |
| AURA-0321-10 | 869924587849 | Vancat Compact – Litière agglomérante pour chat | Lavender 10 kg |
| AURA-0337-04 | 3182250939904 | Royal Canin Veterinary Hypoallergenic – Chien | 14 kg |

### 2. EAN manquants (77)
45 concernent Virbac (absents des listes le distributeur Virbac), 32 des articles le fournisseur principal. Répartition par marque : Virbac 45, Felican 29, Josera 2, Julius-K9 1. Liste complète dans `data/audit.json` (clé `ean_manquant`).

### 3. Photos manquantes (57 variantes, 38 produits)
Quatre produits n'ont aucune photo ; les autres ont une photo sur au moins une variante. Le site affiche le visuel « Photo bientôt disponible ». Produits les plus concernés : Felican City Bag – Sac de transport pour chien et chat (4) ; Felican Gamelle double inox antidérapante détachable (3) ; Felican Premium Uni – Harnais pour chien (3) ; Josera Agneau & Riz – Croquettes pour chien sensible (3) ; 8in1 Delights Os à mâcher Bœuf ou Poulet – Friandise pour chien (2) ; 8in1 Delights Sticks – Bâtonnets à mâcher pour chien (3 pièces) (2).

### 4. Photos en basse résolution (201)
Moins de 400 px : nettes en vignette, floues en grand format. À remplacer en priorité sur les produits mis en avant.

### 5. Prix
Le site affiche exactement le prix de la base, sans arrondi (par exemple 119,999 DT). 415 prix se terminent par ,999 ou ,001 : ils viennent de la conversion HT/TTC du fournisseur. Les corriger relève d'AURA, dans le fichier Excel.

### 6. Libellés de variantes à nettoyer
Certains libellés reprennent des fautes du fournisseur (« Ajsutable », « Ajuistable », « 71-965cm »). Ils sont affichés tels quels pour l'instant.

### 7. Rapprochements à vérifier (4)
- AURA-0128-01 — Felican Biberon et accessoires pour petits animaux — Format unique
- AURA-0194-01 — Felican Niche Sprint Eco pour chien — 1
- AURA-0286-01 — Morando Professional Puppy – Croquettes pour chiot 4 kg — 4 kg
- AURA-0287-01 — Morando Professional Sterilised Bœuf – Croquettes chat stérilisé 1,5 kg — 1,5 kg

### 8. Rubriques à un seul produit (7)
Comportement & anti-stress (`sante/comportement-et-anti-stress`), Santé & compléments (`chat/sante-et-complements`), Antiparasitaires (`sante/antiparasitaires`), Colliers & harnais (`chat/colliers-et-harnais`), Promenade & hygiène (`chien/promenade-et-hygiene`), Accessoires de soins (`sante/accessoires-de-soins`), Alimentation de convalescence (`sante/alimentation-de-convalescence`). À étoffer ou à fusionner.

## Données déduites automatiquement (uniquement quand elles sont écrites dans le nom)

- Poids ou volume : 495 variantes ; prix au kilo/litre : 365 variantes (alimentation, friandises, litières).
- Âge (chaton, chiot, adulte, senior) : 73 produits ; chat stérilisé : 6.
- Poids logistique inconnu pour 820 variantes : pour ces articles, les frais de livraison sont « à confirmer » au lieu d'être devinés.

## Regroupement produit / variantes (cahier des charges §7)

- **17 fiches scindées automatiquement** : elles mêlaient croquettes et aliment humide (formulations différentes). Chaque fiche d'origine garde son identifiant et son adresse pour les croquettes ; une fiche « Pâtée » ou « Mousse » est créée (identifiant suffixé `H`). Les SKU des variantes ne changent pas. Liste : `data/audit.json`, clé `fiche_scindee_sec_humide`. Le catalogue passe de 369 à 386 fiches.
- **9 fiches à deux axes** (couleur × taille ou modèle) : le site propose des pastilles de couleur puis les tailles, et la photo suit la couleur.
- **27 fiches regroupent des articles de nature différente** (option « Produit », « Assortiment », « Outil »…), par exemple un collier et des mousquetons, un râteau et un rouleau adhésif. Elles sont laissées telles quelles : les séparer demande de réécrire noms et descriptions, ce qui revient à AURA. À traiter en priorité : AURA-0300, AURA-0206, AURA-0214, AURA-0060, AURA-0301, AURA-0018, AURA-0020, AURA-0034.
- **1 paire proche non fusionnée** : AURA-0258 et AURA-0259 (Miglior Cane 405 g et 1,25 kg) n'ont pas les mêmes recettes ; deux fiches restent justifiées.

## État des photos dans le projet

1 104 photos sur 1 111 sont récupérées, vérifiées à l'octet près et converties en WebP. Les 7 restantes sont des visuels Virbac présents dans le Drive mais pas chez le fournisseur principal. 57 variantes n'ont de photo nulle part : le fournisseur ne renvoie qu'une image vide pour 45 d'entre elles et aucune adresse pour 12. Seuls 4 produits restent sans aucune photo (8in1 Delights Sticks, Royal Canin Savour Exigent, Virbac Ostopet, Virbac Nutrich) ; les autres variantes affichent la photo d'une variante voisine.

## Base 2 — fusion du 03/12/2026

Source : second fichier Excel du Drive (version du 30/11/2026), 243 fiches `AURA-N…`, 1 127 variantes, toutes chez le fournisseur principal. Audit rejouable : `npm run catalog` (clés `base2_…` de `data/audit.json`), contrôle avant / après : `python3 scripts/check_stability.py`.

### Résultat

| | Avant | Après |
|---|---|---|
| Fiches sur le site | 386 | **525** (+138 fiches nouvelles, +1 fiche scindée croquettes / pâtée) |
| Variantes | 1 175 | **2 301** (+770 dans les fiches nouvelles, +356 ajoutées à 105 fiches existantes, 1 doublon écarté) |
| Marques | 33 | 33 (aucune marque nouvelle) |
| Rubriques | 43 | 55 |
| Fiches de la gamme vétérinaire | 55 | 59 |
| Espèces | chien, chat | chien, chat, oiseau (4 fiches), rongeur (5 fiches) |
| Photos référencées / présentes | 1 106 / 1 106 | 2 188 / 2 188 |
| Variantes sans photo (« photo à venir ») | 57 | 101 |
| Fiches sans aucune photo | 4 | 8 |
| … après recherche sur les pages du fournisseur (session 8) | | **32 variantes, 5 fiches** |
| Photos de moins de 400 px (mesurées) | 189 fichiers | 345 fichiers |
| Codes-barres manquants / invalides | 77 / 5 | 124 / 9 |

### Ce qui n'a pas bougé
Les 1 175 SKU existants gardent leur fiche, leur libellé, leur code-barres et leur prix ; les 386 fiches gardent leur adresse. Les variantes ajoutées à une fiche existante sont numérotées à la suite du plus grand numéro de la fiche d'origine (les deux moitiés d'une fiche scindée partagent la numérotation). Les fiches nouvelles gardent leur identifiant `AURA-N…`.

### Anomalies de la base 2 (aucune donnée inventée de notre côté)

1. **Un doublon avec la base 1, non repris** : `AURA-N0031` « Medium » (coupe-griffes, 24,375 DT) porte le code-barres 799494162218, celui de `AURA-0141-02` « Coupe-ongles chien Medium » (24,999 DT) écrit avec un zéro devant (0799494162218). C'est le même article, saisi deux fois chez le fournisseur sous deux références. La variante existante est conservée avec son prix ; l'autre est consignée dans `data/private/base2_non_integre.json`. Aucun autre code-barres ni aucune référence fournisseur de la base 2 n'existe déjà dans la base 1.
2. **Codes-barres invalides (4), non publiés** — à relire sur l'emballage :

| SKU | EAN saisi | Produit | Variante |
|---|---|---|---|
| AURA-0270-14 | 4000458032312 | Flexi New Classic – Laisse rétractable pour chien | L tape 5m bleu |
| AURA-0287-07 | 800752099264 | Morando Professional Sterilised Bœuf – Croquettes chat stérilisé 1,5 kg | Poulet/Veau 12,5 kg |
| AURA-N0181-02 | 892345611755 | Felican Gamelle inox à accrocher pour cage | 0,6 L |
| AURA-N0193-01 | 8019828200064 | Friandises barres au lait pour chien | (60 g) |

3. **Codes-barres manquants (47)** : Felican 35, sans marque 9, Josera 1, Royal Canin 1, Beaphar 1 (liste : clé `ean_manquant`).
4. **Fusions impossibles : aucune.** Les 105 fiches « complément » désignent toutes une fiche existante de la base 1, de même nom, même marque, même rubrique.
5. **Photos** : les 1 082 photos de la base 2 ont été récupérées chez le fournisseur et contrôlées (vraie image, pas le pictogramme vide) : aucune introuvable. 44 variantes n'ont pas de photo, comme l'indique le fichier (24 ont une adresse qui ne renvoie que le pictogramme vide, 20 n'ont pas d'adresse). 4 fiches nouvelles n'ont aucune photo : AURA-N0110 (Beaphar FIPROtec), AURA-N0173 (Felican Chaussures de protection), AURA-N0185 (Felican Luna – Panier avec coussin), AURA-N0192 (Fontaine Trevi 2 L). 156 photos font moins de 400 px (le fichier en annonce 162 : 6 sont en réalité plus grandes).
6. **Deux photos renommées** : leur nom ne différait d'une photo déjà utilisée que par l'extension, or le site sert `nom.webp` — elles auraient affiché la photo d'un autre article. `royal-canin-veterinary-cardiac.jpg` (sac de 2 kg, la boîte de 410 g de la base 1 s'appelle `….png`) devient `…-cardiac-jpg.jpg` ; le sac à dos Camon « Denim Gre » `.png` devient `…-denim-png.png`. Même défaut, plus ancien, dans la base 1 et **non corrigé** (il faudrait renommer une photo déjà en ligne) : `royal-canin-veterinary-satiety.jpg` (AURA-0327-01) et `….png` (AURA-0340-01) partagent la même image sur le site ; AURA-0340-01 affiche donc la photo de l'autre produit.
7. **Libellé en double dans une fiche** : `AURA-0199` (Felican Pin Up Luxo) contient désormais deux variantes « Maxi Vert », à 150,001 DT (existante, un « Luxo Maxi Vert » d'après le fournisseur) et à 75 DT (base 2). Codes-barres différents : ce sont deux articles, impossibles à distinguer pour le client. L'un des deux libellés est à préciser par AURA.
8. **« Format unique » devenu trompeur (6 fiches)** : AURA-0058, 0112, 0133, 0135, 0176, 0232 n'avaient qu'une variante, nommée « Format unique » ; elles en ont maintenant plusieurs. Le libellé existant n'a pas été modifié (il est déjà en ligne) : à renommer par AURA (par exemple « M » pour le harnais Camon « Taille M », « 90 » pour la cage Bracco Eco 90, « Léopard », « beige »). De même, plusieurs noms de fiche décrivent encore la seule variante d'origine (« – Taille M », « – 20 kg », « boîte 410 g », « – Léopard »).
9. **Références d'article dans des libellés publics (19 variantes)** : faute d'autre signe distinctif, le fichier nomme ces variantes « Modèle réf. F214011 » (12 colliers Felican de `AURA-0143`), « Mousqueton ciseaux (réf. HS…) » (5 variantes de `AURA-N0203`), « Modèle réf. HS… » (2 sifflets de `AURA-N0204`) ; les noms des photos reprennent la même référence. Ces références sont celles du fournisseur. Elles sont publiées telles quelles, comme les 10 libellés du même type déjà en ligne depuis la base 1 (`AURA-0139`, `0155`, `0158`). Liste : clé `reference_fournisseur_dans_libelle`. **À trancher avant la mise en production** : une fois en ligne, un libellé ne change plus.
10. **Une boîte rangée à la main** : `AURA-0317-07` « 195 g » (Royal Canin Mini Adult) est une boîte de pâtée — la photo du fournisseur montre une boîte « Loaf » — alors que son libellé ressemble à un petit sac. Elle est rangée dans la fiche « Pâtée » (`AURA-0317H`) par une exception écrite dans `scripts/build_catalog.py` (`WET_CHECKED`).
11. **Rubriques à une seule fiche (3 nouvelles)** : `chat/chatieres`, `hygiene-et-soins/tonte-et-toilettage-pro`, `transport/accessoires-voiture`.

### Rubriques nouvelles (12)
`oiseaux-et-rongeurs` (rayon racine, 9 fiches), `oiseaux-et-rongeurs/accessoires` (6), `oiseaux-et-rongeurs/cages` (3), `chien/education-et-sport` (6), `chien/vetements` (3), `chat/couchage` (5), `chat/chatieres` (1), `hygiene-et-soins/lingettes` (2), `hygiene-et-soins/maison-et-odeurs` (2), `hygiene-et-soins/tonte-et-toilettage-pro` (1), `transport/cages-et-parcs` (2), `transport/accessoires-voiture` (1). Les rubriques existantes gardent leur rang.

### Traitements appliqués, identiques à la base 1
- **Croquettes / humide** : une fiche nouvelle est scindée (`AURA-N0241`, Royal Canin Veterinary Diabetic – Chat) ; 2 pâtées et 1 sac ajoutés rejoignent la bonne moitié de deux fiches déjà scindées (`AURA-0228`, `AURA-0317`). Une fiche déjà rangée en « Pâtées » n'est jamais scindée (sans cela, des boîtes de 405 g de `AURA-N0213` auraient été prises pour des croquettes). Une fiche de la base 1 n'est jamais scindée après coup : ses SKU changeraient de fiche.
- **Couleur × taille** : 17 fiches à deux axes (9 avant). `AURA-0072` y passe ; `AURA-0189`, `AURA-0204` et `AURA-0272` reviennent à une liste simple, car certaines variantes ajoutées n'ont pas de couleur reconnue (« Taupe », « 1,5cm », « cord blue »).
- **Poids** : lu dans le libellé de la variante uniquement. Trois précisions du lecteur de poids : « 3mm/56cm/ 40 kg » est le poids du chien, pas celui du collier (cela corrige aussi `AURA-0092-05`, existant, noté 70 kg à tort) ; « au lapin -80 g » est bien un poids ; « 4 x 405 g + 1 gratuite » n'est pas deviné (poids inconnu, frais de livraison « à confirmer »).
- **Gamme vétérinaire** : 3 fiches nouvelles (4 après scission), 1 variante ajoutée à `AURA-0331`.

## Photos retrouvées et agrandies (session 8, 03/12/2026)

- **69 photos retrouvées** : la base indiquait « photo à venir » pour 101 variantes. La page produit du fournisseur en montrait pourtant une pour 69 d'entre elles. Chacune a été regardée avant d'être rattachée (`data/photos_complement.json`, SKU → fichier). Restent 32 variantes sans photo : 29 pages sans image, 3 variantes sans page.
- **5 fiches sans aucune photo** : `AURA-0365` (Virbac Ostopet), `AURA-0367` (Virbac Nutrich), `AURA-N0110` (Beaphar FIPROtec), `AURA-N0173` (Felican Chaussures de protection), `AURA-N0192` (Fontaine Trevi 2 L). Une photo fournie par le propriétaire suffit : la déposer dans `data/photos-originales/` et ajouter la ligne dans `data/photos_complement.json`.
- **Agrandissement** : les photos de moins de 900 px sont agrandies par `tools/photos/ameliorer.py`, avec contrôle de fidélité à l'original. Le gain est réel sur les contours et les aplats ; les petits textes des emballages restent illisibles quand ils l'étaient sur l'original.

