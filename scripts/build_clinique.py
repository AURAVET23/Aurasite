#!/usr/bin/env python3
"""Prépare les photos de la clinique pour le site.

Lit data/clinique.json (sélection, cadrage, texte alternatif) et les originaux de
data/clinique-originales/ (hors dépôt), puis écrit dans public/media/clinique/ :
  NN-nom.webp     900 x 1200  (diaporama)
  NN-nom-s.webp   480 x 640   (vignettes)
  legendes.json   texte alternatif de chaque photo
Toutes les images sortent au format 3:4 (portrait), recadrées au centre si besoin.
Usage : python3 scripts/build_clinique.py
"""
import json
from pathlib import Path
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "data/clinique-originales"
OUT = ROOT / "public/media/clinique"
BIG, SMALL = (900, 1200), (480, 640)


def cadrer(im: Image.Image, cadre):
    if cadre:
        w, h = im.size
        im = im.crop((round(cadre[0] * w), round(cadre[1] * h), round(cadre[2] * w), round(cadre[3] * h)))
    w, h = im.size
    if w * 4 > h * 3:  # trop large : on rogne les côtés
        nw = h * 3 // 4
        im = im.crop(((w - nw) // 2, 0, (w - nw) // 2 + nw, h))
    elif w * 4 < h * 3:  # trop haute : on rogne haut et bas
        nh = w * 4 // 3
        im = im.crop((0, (h - nh) // 2, w, (h - nh) // 2 + nh))
    return im


def main():
    conf = json.loads((ROOT / "data/clinique.json").read_text())
    OUT.mkdir(parents=True, exist_ok=True)
    attendus, legendes = {"legendes.json"}, {}
    exclues = set(conf.get("exclues", []))
    for p in conf["photos"]:
        if p["source"] in exclues:  # refus explicite du propriétaire : on s'arrête plutôt que de publier
            raise SystemExit(f"{p['source']} est dans « exclues » (data/clinique.json) : photo à ne jamais publier.")
        im = ImageOps.exif_transpose(Image.open(SRC / p["source"])).convert("RGB")
        im = cadrer(im, p.get("cadre"))
        for suffixe, taille, q in (("", BIG, 82), ("-s", SMALL, 78)):
            nom = f"{p['nom']}{suffixe}.webp"
            im.resize(taille, Image.LANCZOS).save(OUT / nom, "WEBP", quality=q, method=6)
            attendus.add(nom)
        legendes[f"{p['nom']}.webp"] = p["alt"]
    (OUT / "legendes.json").write_text(json.dumps(legendes, ensure_ascii=False, indent=2) + "\n")
    for f in OUT.iterdir():  # une photo retirée de la sélection disparaît du site
        if f.is_file() and f.name not in attendus:
            f.unlink()
    poids = sum(f.stat().st_size for f in OUT.iterdir() if f.is_file())
    print(f"clinique : {len(conf['photos'])} photos, {poids // 1024} Ko dans public/media/clinique/")


if __name__ == "__main__":
    main()
