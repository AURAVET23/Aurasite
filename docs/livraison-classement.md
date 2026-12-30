# Livraison : quels articles sans poids partent en « petit colis ordinaire » ?

**Proposition de l'équipe, à valider par le propriétaire.** Fichier source : `data/shipping-classes.json`.

La base de produits ne donne pas le poids de la plupart des accessoires. Plutôt que d'inventer un poids, chaque rayon est rangé dans l'une de deux classes :

- **Petit colis ordinaire** : un article sans poids de ce rayon ne bloque plus le calcul. Il compte pour 0 g et le colis suit la grille (9 DT jusqu'à 5 kg).
- **À confirmer** : articles volumineux ou sacs sans poids lisible. Les frais sont annoncés par téléphone avant l'envoi, comme avant.

Un article dont le poids est connu suit toujours la grille au poids, quelle que soit sa classe.

## Grille

| Colis | Frais |
|---|---|
| Jusqu'à 5 kg | 9 DT |
| De 5 à 20 kg | 10,700 DT (provisoire) |
| De 20 à 50 kg | 16,050 DT (provisoire) |
| Plus de 50 kg, ou article volumineux | À confirmer par téléphone |
| Retrait à la clinique vétérinaire AURA | Gratuit |

Les deux tranches au-dessus de 5 kg reprennent le tarif public d'un transporteur tunisien (taxes comprises), en attendant votre contrat. Elles se modifient dans l'administration, page Réglages.

## Rayons en « petit colis ordinaire »

| Rayon | Fiches | Formats sans poids concernés |
|---|---|---|
| Chat > Colliers & harnais | 3 | 18 |
| Chat > Friandises | 12 | 33 |
| Chat > Gamelles & fontaines | 9 | 26 |
| Chat > Jouets | 6 | 60 |
| Chat > Santé & compléments | 1 | 0 |
| Chien > Colliers, harnais & laisses | 42 | 391 |
| Chien > Éducation & propreté | 10 | 33 |
| Chien > Éducation & sport | 6 | 11 |
| Chien > Friandises & os à mâcher | 42 | 72 |
| Chien > Gamelles & distributeurs | 32 | 142 |
| Chien > Jouets | 21 | 140 |
| Chien > Promenade & hygiène | 2 | 13 |
| Chien > Vêtements | 3 | 37 |
| Hygiène & soins > Antiparasitaires & répulsifs | 5 | 8 |
| Hygiène & soins > Brosses & toilettage | 14 | 37 |
| Hygiène & soins > Hygiène dentaire | 4 | 5 |
| Hygiène & soins > Lingettes | 2 | 28 |
| Hygiène & soins > Maison & odeurs | 2 | 4 |
| Hygiène & soins > Parfums & déodorants | 3 | 9 |
| Hygiène & soins > Shampooings | 11 | 43 |
| Hygiène & soins > Soins de la peau & coussinets | 2 | 4 |
| Hygiène & soins > Tonte & toilettage pro | 1 | 2 |
| Hygiène & soins > Yeux & oreilles | 3 | 3 |
| Oiseaux & rongeurs > Accessoires | 6 | 17 |
| Santé > Accessoires de soins | 2 | 9 |
| Santé > Alimentation de convalescence | 1 | 3 |
| Santé > Allaitement & sevrage | 5 | 5 |
| Santé > Antiparasitaires | 2 | 2 |
| Santé > Compléments alimentaires | 12 | 19 |
| Santé > Comportement & anti-stress | 1 | 4 |
| Transport > Accessoires voiture | 1 | 1 |

Soit 1 179 formats sans poids dont les frais se calculent désormais, plus les 7 formats des deux fiches ajoutées ci-dessous (1 186 au total).

### Fiches sorties de ces rayons (volumineuses : frais à confirmer)

- Felican Crocky – Conteneur hermétique à croquettes
- Felican Multibin – Conteneur à croquettes 20 ou 50 L
- Felican Nuvola & Viola – Distributeur d'eau et de croquettes
- Felican Stella – Gamelles & distributeur
- Felican Puppy Trainer – Parc / tapis d'éducation pour chiot
- Record AssorbiPiù tapis absorbants pour chien
- Agility – Tunnel et anneau d'entraînement pour chien
- Record Cage de protection pour câbles 55 x 30 x 34 cm

### Fiches ajoutées (petits articles d'un rayon « à confirmer »)

- Camon Désodorisant pour litière – 400 g
- Felican Pelle à litière

## Rayons qui restent « à confirmer » quand le poids manque

| Rayon | Fiches | Formats sans poids |
|---|---|---|
| Chat > Alimentation vétérinaire | 27 | 2 |
| Chat > Alimentation > Croquettes | 33 | 6 |
| Chat > Alimentation > Pâtées | 20 | 65 |
| Chat > Arbres à chat & griffoirs | 25 | 54 |
| Chat > Chatières | 1 | 7 |
| Chat > Couchage | 5 | 16 |
| Chat > Litières & accessoires | 11 | 24 |
| Chat > Toilettes & bacs à litière | 9 | 44 |
| Chien > Alimentation > Croquettes | 46 | 25 |
| Chien > Alimentation > Pâtées | 16 | 22 |
| Chien > Couchage | 21 | 176 |
| Oiseaux & rongeurs > Cages | 3 | 14 |
| Transport > Cages de transport | 8 | 43 |
| Transport > Cages & parcs | 2 | 8 |
| Transport > Sacs de transport | 5 | 30 |

Soit 536 formats, plus les 56 formats des fiches volumineuses sorties des rayons ordinaires (592 au total).

## Bilan

Sur 2 388 formats : 532 ont un poids connu, 1 264 sont des petits colis ordinaires sans poids, 592 restent à confirmer.

## Ce que vous pouvez changer

Dites simplement quel rayon ou quelle fiche doit changer de classe : la liste est corrigée dans le fichier, puis le site et la base suivent.
