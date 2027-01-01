#!/usr/bin/env python3
"""Vitrines de l'accueil (« Les grands rayons ») : détoure un produit phare par rayon.

  public/media/vitrines/<rayon>.webp    la photo du fabricant, sans son fond blanc ni son ombre ; rien n'est redessiné

Le détourage vient du modèle IS-Net « general use » (licence Apache 2.0), fichier isnet-general-use.onnx :
  https://github.com/danielgatis/rembg/releases/tag/v0.0.0

Usage :  python3 tools/photos/vitrines.py <chemin du modèle>     (numpy, Pillow, scipy, onnxruntime)
Pour changer le produit d'un rayon : mettre ici le nom de sa photo (public/media/p), relancer, regarder le résultat.
"""
import sys
from pathlib import Path

import numpy as np
import onnxruntime as ort
from PIL import Image
from scipy import ndimage as nd

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "public/media/vitrines"
STARS = {
    "croquettes-chat": "royal-canin-kitten-sterilised",
    "croquettes-chien": "royal-canin-maxi-puppy-1-kg",
    "litieres": "felicat-super-white-5-l",
    "arbres-a-chat": "felican-butterfly",
    "friandises-chien": "ciuffi-biscuits-pour-chien-bisko",
    "harnais": "julius-k9-harnais-idc-pour-chien-minimini-jean-jaune-40-53cm-4-7-kg",
    "patees-chat": "miglior-gatto-le-specialita-italiane-soupe-boeuf-et-carottes-85-g",
    "couchages": "charlotte-celya-vert",
}
OPEN = {"arbres-a-chat", "harnais"}  # produits ajourés : on voit le fond à travers
WIDTH, HEIGHT = 500, 480  # deux fois la plus grande taille affichée


def cut_out(model: ort.InferenceSession, photo: Image.Image, is_open: bool) -> Image.Image:
    rgb = np.asarray(photo, np.float32)
    x = np.asarray(photo.resize((1024, 1024), Image.BICUBIC), np.float32) / 255 - 0.5
    sure = model.run(None, {model.get_inputs()[0].name: x.transpose(2, 0, 1)[None]})[0].squeeze()
    sure = (sure - sure.min()) / (sure.max() - sure.min())
    sure = np.asarray(Image.fromarray(sure).resize(photo.size, Image.BICUBIC))

    # Le fond est blanc : un point est du produit si le modèle le dit, ou s'il est franchement coloré ou sombre tout près.
    # Les ombres grises posées par le fabricant restent dehors : le site dessine la sienne.
    light, tint = rgb.min(2), rgb.max(2) - rgb.min(2)
    solid = (sure > 0.5) | (((tint > 40) | (light < 110)) & (nd.maximum_filter(sure, 41) > 0.3))
    if not is_open:
        solid = nd.binary_fill_holes(solid)
    parts, n = nd.label(solid)
    size = nd.sum(solid, parts, range(1, n + 1))
    solid = np.isin(parts, [i + 1 for i, s in enumerate(size) if s > max(size) * 0.002])

    if is_open:  # un vrai trou est grand et le modèle en doute ; des lettres blanches sont petites ou sûres
        holes, n = nd.label(nd.binary_opening((light > 244) & solid, iterations=3))
        size, doubt = nd.sum(solid, holes, range(1, n + 1)), nd.mean(sure, holes, range(1, n + 1))
        for i in range(n):
            if size[i] > 1500 and doubt[i] < 0.75:
                solid &= ~nd.binary_dilation(holes == i + 1, iterations=4) | (light < 200)

    # Bord doux, et sans le blanc du fond mêlé à la couleur du produit (sinon un liseré clair apparaît sur les couleurs).
    alpha = np.clip(nd.gaussian_filter(nd.binary_erosion(solid, iterations=2).astype(np.float32), 0.9) * 1.25 - 0.1, 0, 1)
    w = np.clip(alpha, 0.02, 1)[..., None]
    color = np.where(alpha[..., None] > 0.98, rgb, np.clip(np.maximum((rgb - 255 * (1 - w)) / w, rgb * 0.82), 0, 255))
    out = Image.fromarray(np.dstack([color, alpha * 255]).round().astype(np.uint8), "RGBA")
    out = out.crop(Image.fromarray((alpha > 0.05).astype(np.uint8) * 255).getbbox())
    k = min(HEIGHT / out.height, WIDTH / out.width, 1)
    return out.resize((round(out.width * k), round(out.height * k)), Image.LANCZOS)


def main() -> None:
    model = ort.InferenceSession(sys.argv[1], providers=["CPUExecutionProvider"])
    OUT.mkdir(parents=True, exist_ok=True)
    for name, photo in STARS.items():
        out = cut_out(model, Image.open(ROOT / f"public/media/p/{photo}.webp").convert("RGB"), name in OPEN)
        out.save(OUT / f"{name}.webp", quality=80, alpha_quality=88, method=6)
        print(name, out.size, (OUT / f"{name}.webp").stat().st_size // 1024, "Ko")


if __name__ == "__main__":
    main()
