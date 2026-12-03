"""Couvertures des guides, composées uniquement à partir de photos réelles.

  - photos prises à la clinique (public/media/clinique) : simple recadrage ;
  - photos des produits du catalogue (public/media/p) : posées sur un fond uni, sans retouche.

Aucun dessin, aucune image générée, aucun texte incrusté. Pour chaque guide, trois fichiers dans
public/media/guides : <nom>.webp (1200×900), <nom>-s.webp (600×450), <nom>-c.webp (carré 400 px, vignettes).

    python3 tools/guides/couvertures.py
"""
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
CLINIQUE = ROOT / "public/media/clinique"
PRODUITS = ROOT / "public/media/p"
OUT = ROOT / "public/media/guides"
W, H = 1200, 900
SAND, PEACH, NAVY, CORAL = "#f7eee4", "#f9e4da", "#17315a", "#e8705f"


def photo(nom: str, cadre: tuple[int, int, int, int], carre: tuple[int, int, int, int]):
    """Recadrage d'une photo de la clinique : cadre 4:3 pour la couverture, cadre carré pour la vignette."""
    src = Image.open(CLINIQUE / f"{nom}.webp").convert("RGB")
    return src.crop(cadre).resize((W, H), Image.LANCZOS), src.crop(carre).resize((400, 400), Image.LANCZOS)


def pose(toile: Image.Image, fichier: str, centre_x: int, bas: int, hauteur: int):
    """Pose une photo produit (fond blanc) sur la toile : le blanc se fond dans le fond par multiplication."""
    img = Image.open(PRODUITS / f"{fichier}.webp").convert("RGB")
    boite = ImageChops.invert(img).getbbox()  # on rogne les marges blanches
    if boite:
        img = img.crop(boite)
    img = img.resize((round(img.width * hauteur / img.height), hauteur), Image.LANCZOS)
    x, y = centre_x - img.width // 2, bas - hauteur
    # ombre portée douce, sous le produit
    ombre = Image.new("L", toile.size, 0)
    ImageDraw.Draw(ombre).ellipse((x + img.width * 0.08, bas - 14, x + img.width * 0.92, bas + 18), fill=70)
    ombre = ombre.filter(ImageFilter.GaussianBlur(14))
    toile.paste(Image.composite(Image.new("RGB", toile.size, "#b9a48f"), toile, ombre))
    zone = toile.crop((x, y, x + img.width, y + img.height))
    toile.paste(ImageChops.multiply(zone, img), (x, y))


def vignette(toile: Image.Image):
    return toile.resize((400, 400), Image.LANCZOS)


def litiere():
    t = Image.new("RGB", (W, H), SAND)
    pose(t, "mycat-absorbant-naturel-5-kg", 240, 800, 560)
    pose(t, "record-cat-et-rina", 960, 800, 590)
    pose(t, "felicat-super-white-5-l", 600, 830, 710)
    c = Image.new("RGB", (H, H), SAND)  # vignette : les trois sacs resserrés
    pose(c, "mycat-absorbant-naturel-5-kg", 190, 760, 470)
    pose(c, "record-cat-et-rina", 715, 760, 500)
    pose(c, "felicat-super-white-5-l", 450, 800, 620)
    return t, vignette(c)


def barres(toile: Image.Image, gauche: int, haut: int, bas: int, larg: int, pas: int):
    """Les quatre étapes du calendrier : part de l'ancien aliment (marine) et du nouveau (corail)."""
    d = ImageDraw.Draw(toile)
    for i, part in enumerate((0.25, 0.5, 0.75, 1.0)):
        x = gauche + i * pas
        d.rounded_rectangle((x, haut, x + larg, bas), radius=larg // 2, fill=NAVY)
        d.rounded_rectangle((x, bas - (bas - haut) * part, x + larg, bas), radius=larg // 2, fill=CORAL)


def transition():
    t = Image.new("RGB", (W, H), PEACH)
    pose(t, "royal-canin-mini-puppy-800-g", 230, 770, 560)
    pose(t, "royal-canin-mini-adult-2-kg", 970, 770, 560)
    barres(t, 452, 300, 700, 56, 80)
    c = Image.new("RGB", (H, H), PEACH)  # vignette : les deux sacs resserrés autour des barres
    pose(c, "royal-canin-mini-puppy-800-g", 160, 720, 440)
    pose(c, "royal-canin-mini-adult-2-kg", 740, 720, 440)
    barres(c, 338, 330, 670, 44, 60)
    return t, vignette(c)


COUVERTURES = {
    "litiere": litiere,
    "transition": transition,
    "collier-harnais": lambda: photo("07-oh-my-dog", (0, 330, 900, 1005), (150, 300, 900, 1050)),
    "dentaire": lambda: photo("06-pekinois", (0, 255, 900, 930), (75, 270, 825, 1020)),
    "nutrition-veterinaire": lambda: photo("03-echographie", (0, 180, 900, 855), (0, 130, 900, 1030)),
}

if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    for nom, fabrique in COUVERTURES.items():
        grande, carree = fabrique()
        grande.save(OUT / f"{nom}.webp", quality=84, method=6)
        grande.resize((600, 450), Image.LANCZOS).save(OUT / f"{nom}-s.webp", quality=80, method=6)
        carree.save(OUT / f"{nom}-c.webp", quality=80, method=6)
        print("couverture", nom)
