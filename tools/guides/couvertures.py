"""Couvertures des guides, à partir des photos d'illustration de design/photos/guides (1280×960).

Ce sont des photos d'illustration créées pour la boutique : aucune ne montre un lieu, une personne ou un animal
réels, et aucune ne vient de la clinique. Pour chaque guide, trois fichiers dans public/media/guides :
<nom>.webp (1200×900), <nom>-s.webp (600×450), <nom>-c.webp (carré 400 px, vignettes).

    python3 tools/guides/couvertures.py
"""
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "design/photos/guides"
OUT = ROOT / "public/media/guides"

# Bord gauche du cadre carré (960 px de côté) dans la photo de 1280 px de large : le sujet reste dans la vignette.
CARRE = {
    "litiere": 320,
    "collier-harnais": 320,
    "transition": 240,
    "dentaire": 320,
    "nutrition-veterinaire": 200,
}

if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    for vieux in OUT.glob("*.webp"):
        vieux.unlink()
    for nom, gauche in CARRE.items():
        photo = Image.open(SRC / f"{nom}.png").convert("RGB")
        assert photo.size == (1280, 960), (nom, photo.size)
        photo.resize((1200, 900), Image.LANCZOS).save(OUT / f"{nom}.webp", quality=84, method=6)
        photo.resize((600, 450), Image.LANCZOS).save(OUT / f"{nom}-s.webp", quality=80, method=6)
        photo.crop((gauche, 0, gauche + 960, 960)).resize((400, 400), Image.LANCZOS).save(OUT / f"{nom}-c.webp", quality=80, method=6)
        print("couverture", nom)
