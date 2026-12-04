#!/usr/bin/env python3
"""Repère, fiche par fiche, les photos qui montrent la même image sous des noms différents.

Le catalogue donne une photo par format : « Bleu 1,5 cm » et « Bleu 2 cm », ou « 2 kg » et « 4 kg », pointent souvent
vers la même image, enregistrée plusieurs fois. Sous la grande photo d'une fiche, le client voyait donc la même
vignette répétée. Ce script compare les images de chaque fiche et écrit `data/image-twins.json` :
{ "photo-en-double.jpg": "photo-gardée.jpg" }. Le site n'affiche qu'une vignette par image réellement différente ;
choisir un format montre la photo gardée. Aucun fichier n'est supprimé, rien ne change en base.

Deux photos d'une même fiche sont tenues pour la même image quand :
  - elles sont identiques ou presque (même fichier ré-enregistré) ;
  - ou elles portent la même couleur déclarée et se ressemblent (même photo, autre taille) ;
  - ou aucune couleur n'est déclarée et elles se ressemblent de près (même emballage, autre poids).
Deux couleurs déclarées différentes ne sont jamais fusionnées, sauf fichier strictement identique.

À relancer après tout ajout de photos : python3 scripts/build_image_twins.py
"""
import json
import pathlib
import re
import sys

import numpy as np
from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parent.parent
MEDIA = ROOT / "public/media/p"
N = 48
# Deux formats d'une même famille ne partagent une vignette que si leurs photos montrent bien le même objet :
# même teinte générale (un panier bleu clair et un bleu marine restent deux vignettes) et, quand aucune couleur n'est
# déclarée, même silhouette et même allure (une boîte et un sac, deux emballages différents restent deux vignettes).
TEINTE_COULEUR = 60
TEINTE_SANS_COULEUR = 25
ECART_SANS_COULEUR = 47
SILHOUETTE = 1.25

_cache = {}
_forme = {}


def empreinte(fichier):
    """Image réduite à 48 × 48 après recadrage sur le sujet (les marges blanches varient d'un fichier à l'autre)."""
    if fichier not in _cache:
        im = Image.open(MEDIA / (fichier.rsplit(".", 1)[0] + ".webp")).convert("RGB")
        a = np.asarray(im).astype(int)
        sujet = (a < 245).any(axis=2)
        if sujet.any():
            ys, xs = np.where(sujet)
            im = im.crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))
        _forme[fichier] = im.width / im.height
        _cache[fichier] = np.asarray(im.resize((N, N), Image.LANCZOS)).astype(float)
    return _cache[fichier]


def ecart(a, b):
    """(écart moyen, écart moyen des 10 % de points les plus différents), de 0 à 255."""
    d = np.abs(empreinte(a) - empreinte(b))
    pire = np.sort(d.max(axis=2).ravel())
    return d.mean(), pire[-len(pire) // 10:].mean()


def teinte(a, b):
    """Écart entre les couleurs moyennes des deux sujets (fond blanc exclu), de 0 à 441."""
    def moyenne(f):
        e = empreinte(f)
        sujet = (e < 235).any(axis=2)
        return e[sujet].mean(axis=0) if sujet.any() else np.full(3, 255.0)
    return float(np.linalg.norm(moyenne(a) - moyenne(b)))


def meme_objet(a, b, coloree):
    """Deux formats d'une même famille montrent-ils le même objet, au point de partager une vignette ?"""
    if coloree:
        return teinte(a, b) <= TEINTE_COULEUR
    empreinte(a), empreinte(b)
    silhouette = max(_forme[a], _forme[b]) / min(_forme[a], _forme[b])
    return ecart(a, b)[0] <= ECART_SANS_COULEUR and teinte(a, b) <= TEINTE_SANS_COULEUR and silhouette <= SILHOUETTE


def meme_image(a, b, couleur_a, couleur_b):
    moyen, pire = ecart(a, b)
    if moyen <= 0.6:
        return True
    if couleur_a and couleur_b:
        return couleur_a == couleur_b and moyen <= 6
    if moyen <= 2:
        return True
    return not (couleur_a or couleur_b) and moyen <= 3.5 and pire <= 24


# Mots de couleur, ramenés à une seule écriture (les libellés mêlent français et anglais).
COULEURS = {"noir": "noir", "noire": "noir", "black": "noir", "blanc": "blanc", "blanche": "blanc", "white": "blanc", "gris": "gris", "grise": "gris",
            "grey": "gris", "gray": "gris", "rouge": "rouge", "red": "rouge", "rose": "rose", "pink": "rose", "fuchsia": "fuchsia", "fuschia": "fuchsia",
            "orange": "orange", "orangé": "orange", "jaune": "jaune", "yellow": "jaune", "moutarde": "moutarde", "vert": "vert", "verte": "vert",
            "green": "vert", "bleu": "bleu", "bleue": "bleu", "blue": "bleu", "turquoise": "turquoise", "violet": "violet", "violette": "violet",
            "purple": "violet", "marron": "marron", "brown": "marron", "moka": "marron", "beige": "beige", "crème": "crème", "creme": "crème"}
UNITE = r"(?:cm|mm|kg|ml|cl|pcs|m|g|l|p)"
NOMBRE = r"\d+(?:[.,]\d+)?"
# Une mesure, une plage de mesures (« 49-67cm », « 7-15kg ») ou un mot de taille (« Mini », « Size 3 », « T 2 »).
MESURE = re.compile(rf"^(?:{NOMBRE}(?:[-–/]{NOMBRE})?{UNITE}?|x|xxs|xs|s|sm|m|md|l|lg|xl|xxl|xxxl|t|taille|size|ø|-|–|/|\+)$")
# Un nom de fiche qui énumère plusieurs objets (« Corbeille, coussin, matelas & tipi ») : ses mots distinguent les formats.
ENUMERE = re.compile(r",|&| et | ou ")


# Sur un accessoire décliné en couleurs, « Mini » ou « Maxi » est une taille ; sur un aliment, c'est une gamme.
TAILLES = {"mini", "minimini", "maxi"}


def famille(libelle, nom="", accessoire=False):
    """Ce qui distingue vraiment un format à l'œil : son libellé sans les mesures ni les tailles.
    « Bleu 1 cm » et « Bleu 2,5 cm » -> « bleu » ; « 400 g » et « 10 kg » -> « » ; « S cord 5m blue » -> « bleu cord ».
    Sur un accessoire décliné en couleurs, un mot qui ne fait que répéter le nom de la fiche ne distingue rien non plus
    (« Harnais rouge T 1 » d'une fiche « Harnais … » -> « rouge »), sauf quand ce nom énumère plusieurs objets."""
    repetes = {m for m in re.split(r"[^\w]+", nom.lower()) if len(m) > 3} if accessoire and not ENUMERE.search(nom) else set()
    mots = re.sub(r"(\d)\s*(?=[x×])|(?<=[x×])\s*(?=\d)", r"\1 ", libelle.lower().replace("×", " x "))
    mots = re.sub(r"(\d+(?:[.,]\d+)?)\s*(cm|mm|kg|ml|cl|pcs|m|g|l|p)\b", r"\1\2", mots)
    mots = [COULEURS.get(m, m) for m in re.split(r"[\s,;()]+", mots) if m]
    return " ".join(sorted(m for m in mots if not MESURE.match(m) and m not in repetes and not (accessoire and m in TAILLES)))


def main():
    produits = json.loads((ROOT / "data/catalog.json").read_text())["products"]
    presentes = json.loads((ROOT / "data/images.json").read_text())
    jumelles, vignettes, fiches, avant, apres, apres2 = {}, {}, 0, 0, 0, 0
    for p in produits:
        galerie = [f for f in p["gallery"] if f in presentes]
        if len(galerie) < 2:
            continue
        # Couleur déclarée d'une photo : celle des formats qui l'utilisent, s'ils s'accordent.
        couleurs = {}
        for v in p["variants"]:
            if v.get("image"):
                couleurs.setdefault(v["image"], set()).add(v.get("color"))
        couleur = {f: (next(iter(c)) if len(c) == 1 else None) for f, c in couleurs.items()}
        gardees = []
        for f in galerie:
            modele = next((g for g in gardees if meme_image(g, f, couleur.get(g), couleur.get(f))), None)
            if modele is None:
                gardees.append(f)
            elif jumelles.setdefault(f, modele) != modele:
                sys.exit(f"build_image_twins: {f} aurait deux modèles ({jumelles[f]} et {modele})")
        # Second tri, pour la rangée de vignettes seulement : une vignette par couleur ou par modèle. Les formats qui ne
        # diffèrent que par une mesure (largeur, longueur, poids, taille) partagent la vignette du premier d'entre eux.
        # La grande photo, elle, reste celle du format choisi.
        familles = {}
        for v in p["variants"]:
            if v.get("image"):
                familles.setdefault(jumelles.get(v["image"], v["image"]), famille(v["label"], p["name"], bool(v.get("color"))))
        montrees, par_famille = [], {}
        for f in gardees:
            cle = familles.get(f)
            deja = par_famille.get(cle, []) if cle is not None else []
            # Même couleur et même modèle : une seule vignette, tant que la teinte est bien la même. Sans couleur déclarée
            # (seules des mesures changent), les deux photos doivent en plus se ressembler : on ne cache pas un autre emballage.
            coloree = bool(couleur.get(f)) or (cle is not None and any(m in COULEURS.values() for m in cle.split()))
            modele = next((g for g in deja if meme_objet(g, f, coloree)), None)
            if modele is not None:
                vignettes[f] = modele
            else:
                montrees.append(f)
                if cle is not None:
                    par_famille.setdefault(cle, []).append(f)
        avant += len(galerie)
        apres += len(gardees)
        apres2 += len(montrees)
        fiches += len(montrees) < len(galerie)
    sortie = {"_": "Fichier produit par scripts/build_image_twins.py : ne pas modifier à la main.",
              "twins": dict(sorted(jumelles.items())), "thumbs": dict(sorted(vignettes.items()))}
    (ROOT / "data/image-twins.json").write_text(json.dumps(sortie, ensure_ascii=False, indent=0) + "\n")
    print(f"{fiches} fiches allégées ; photos identiques : {len(jumelles)} ; formats d'une même couleur ou d'un même modèle : {len(vignettes)}")
    print(f"vignettes affichées : {avant} -> {apres} -> {apres2}")


if __name__ == "__main__":
    main()
