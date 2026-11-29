# Audit de la base produits, des photos et du logo

Source : `AURA_Base_Produits_COMPLETE.xlsx` (Drive « Aura pet shop / Base de données », version du 29/11/2026). Audit rejouable : `npm run catalog` régénère `data/audit.json`.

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
