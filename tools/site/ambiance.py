#!/usr/bin/env python3
"""Images d'ambiance du site (accueil, menu, têtes de rayon, page introuvable).

Règle : tout ce qu'on voit existe. Chaque image est soit une photo prise à
AURA Clinique Vétérinaire (data/clinique-originales/, hors dépôt), soit la photo
d'un produit du catalogue détourée et posée sur une couleur de la charte.
Aucune image générée, aucune photo de banque d'images.

Sorties dans public/media/site/ : <nom>.webp 960 x 1280 et <nom>-s.webp 480 x 640.
Usage : python3 tools/site/ambiance.py
"""
import json
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageOps

ROOT = Path(__file__).resolve().parents[2]
CLINIQUE = ROOT / "data/clinique-originales"
PRODUITS = ROOT / "public/media/p"
OUT = ROOT / "public/media/site"
W, H = 960, 1280
PEACH, BLANC = (249, 228, 218), (255, 255, 255)


def photo(source: str, cadre: tuple[float, float, float, float]) -> Image.Image:
    """Photo de la clinique, recadrée (fractions gauche, haut, droite, bas) puis mise au format 3:4."""
    exclues = set(json.loads((ROOT / "data/clinique.json").read_text()).get("exclues", []))
    if source in exclues:
        raise SystemExit(f"{source} est dans « exclues » (data/clinique.json) : photo à ne jamais publier.")
    im = ImageOps.exif_transpose(Image.open(CLINIQUE / source)).convert("RGB")
    w, h = im.size
    im = im.crop((round(cadre[0] * w), round(cadre[1] * h), round(cadre[2] * w), round(cadre[3] * h)))
    return ImageOps.fit(im, (W, H), Image.LANCZOS)


def detourer(im: Image.Image) -> Image.Image:
    """Retire le fond blanc d'un packshot : seul le blanc relié aux bords part, pas celui du produit."""
    im = im.convert("RGB")
    w, h = im.size
    bord = Image.new("RGB", (w + 2, h + 2), (255, 255, 255))
    bord.paste(im, (1, 1))
    ImageDraw.floodfill(bord, (0, 0), (255, 0, 255), thresh=28)
    r, g, b = bord.crop((1, 1, w + 1, h + 1)).split()
    fond = ImageChops.multiply(ImageChops.multiply(r.point(lambda v: 255 if v == 255 else 0), g.point(lambda v: 255 if v == 0 else 0)), b.point(lambda v: 255 if v == 255 else 0))
    # Le blanc pur enfermé dans le produit (entre deux poteaux d'un arbre à chat) est aussi du fond.
    r0, g0, b0 = im.split()
    pur = ImageChops.darker(ImageChops.darker(r0, g0), b0).point(lambda v: 255 if v >= 250 else 0).filter(ImageFilter.MinFilter(5)).filter(ImageFilter.MaxFilter(7))
    fond = ImageChops.lighter(fond, pur)
    alpha = ImageChops.invert(fond).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.8))
    im.putalpha(alpha)
    return im.crop(alpha.getbbox())


def produit(fichier: str, fond: tuple[int, int, int], hauteur: float, bas: float = 0.9) -> Image.Image:
    """Produit du catalogue posé sur une couleur de la charte, avec une ombre au sol."""
    toile = Image.new("RGB", (W, H), fond)
    sujet = detourer(Image.open(PRODUITS / fichier))
    k = min(H * hauteur / sujet.height, W * 0.84 / sujet.width)
    sujet = sujet.resize((round(sujet.width * k), round(sujet.height * k)), Image.LANCZOS)
    x, y = (W - sujet.width) // 2, round(H * bas) - sujet.height
    ombre = Image.new("L", (W, H), 0)
    ImageDraw.Draw(ombre).ellipse((x + sujet.width * 0.06, y + sujet.height - 26, x + sujet.width * 0.94, y + sujet.height + 30), fill=70)
    ombre = ombre.filter(ImageFilter.GaussianBlur(22))
    toile = Image.composite(Image.new("RGB", (W, H), tuple(int(c * 0.55) for c in fond)), toile, ombre)
    toile.paste(sujet, (x, y), sujet)
    return toile


IMAGES = {
    # Le chien de l'accueil, devant le mur orange de la clinique. Cadré sous l'inscription « Oh my dog ! » :
    # le haut arrondi des arches la coupait en deux.
    "chien-accueil": lambda: photo("clinique-08.jpg", (0.2, 0.3, 0.92, 1.0)),
    # Deux pékinois dans le couloir de la clinique.
    "chiens-clinique": lambda: photo("clinique-02.jpg", (0.0, 0.04, 1.0, 0.96)),
    # Felican Big Heart – Arbre à chat (AURA-N0167).
    "chat-arbre": lambda: produit("felican-big-heart.webp", PEACH, 0.8),
    # Felican Grey Line – Arbre à chat design gris (AURA-0102).
    "chat-griffoir": lambda: produit("felican-grey-line-cactus.webp", BLANC, 0.66, 0.88),
}


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    attendus = set()
    for nom, faire in IMAGES.items():
        im = faire()
        im.save(OUT / f"{nom}.webp", "WEBP", quality=84, method=6)
        im.resize((W // 2, H // 2), Image.LANCZOS).save(OUT / f"{nom}-s.webp", "WEBP", quality=80, method=6)
        attendus |= {f"{nom}.webp", f"{nom}-s.webp"}
    for f in OUT.glob("*.webp"):  # une image retirée de la liste disparaît du site
        if f.name not in attendus:
            f.unlink()
    poids = sum(f.stat().st_size for f in OUT.glob("*.webp"))
    print(f"ambiance : {len(IMAGES)} images, {poids // 1024} Ko dans public/media/site/")


if __name__ == "__main__":
    main()
