#!/usr/bin/env python3
"""Relief du chat et du chien de l'accueil (src/lib/relief.ts) : calcule, pour chaque animal, sa carte de profondeur et son ombre.

  python3 tools/photos/relief.py <depth_anything_v2_vits_dynamic.onnx>      (pip install onnxruntime pillow numpy scipy)

Modèle : Depth Anything V2, petit modèle, licence Apache 2.0 (github.com/fabio-sim/Depth-Anything-ONNX, version v2.0.0). Il ne sert
qu'ici : le site ne charge que les petites images produites. À relancer seulement si la photo d'un animal change.
  public/media/site/<animal>-relief.webp   97 × 169, clair = près (un point de la grille par pixel)
  public/media/site/<animal>-ombre.webp    sa silhouette floue, projetée sur la porte
"""
import sys
from pathlib import Path
import numpy as np
import onnxruntime as ort
from PIL import Image, ImageFilter
from scipy import ndimage as nd
from scipy.signal import fftconvolve

ROOT = Path(__file__).resolve().parents[2]
SITE, ORIGINALS = ROOT / "public/media/site", ROOT / "design/photos-origine"
COLS, ROWS, BLUR = 97, 169, {"chat": 10, "chien": 11}


def depth(model, photo, side=770):
    """Profondeur de toute la photo d'origine : le décor aide le modèle à situer l'animal."""
    w, h = photo.size; k = side / min(w, h); size = (round(w * k / 14) * 14, round(h * k / 14) * 14)
    x = (np.asarray(photo.resize(size, Image.BICUBIC), np.float32) / 255 - [0.485, 0.456, 0.406]) / [0.229, 0.224, 0.225]
    d = model.run(None, {model.get_inputs()[0].name: x.transpose(2, 0, 1)[None].astype(np.float32)})[0].squeeze()
    return np.asarray(Image.fromarray(d.astype(np.float32)).resize((w, h), Image.BICUBIC))


def locate(photo, cut, alpha, step=4):
    """Où est l'animal détouré dans la photo d'origine ? Corrélation masquée, à plusieurs échelles : (échelle, x, y)."""
    best, small = (-1.0,), np.asarray(photo.convert("L").resize((photo.width // step, photo.height // step)), np.float32)
    for k in np.arange(0.55, 1.30, 0.01):
        size = (round(cut.width * k / step), round(cut.height * k / step))
        if size[1] > small.shape[0] or size[0] > small.shape[1]: continue
        t = np.asarray(cut.convert("L").resize(size), np.float32); m = (np.asarray(alpha.resize(size), np.float32) > 200).astype(np.float32); n = m.sum()
        t = (t - (t * m).sum() / n) * m; s1, s2 = (fftconvolve(a, m[::-1, ::-1], "valid") for a in (small, small ** 2))
        r = fftconvolve(small, t[::-1, ::-1], "valid") / np.sqrt(np.maximum(s2 - s1 ** 2 / n, 1e-3) * (t ** 2).sum()); i = np.unravel_index(r.argmax(), r.shape)
        if r[i] > best[0]: best = (float(r[i]), float(k), i[1] * step, i[0] * step)
    assert best[0] > 0.9, "l'animal détouré ne vient pas de cette photo"
    return best[1:]


def main(path):
    model = ort.InferenceSession(path, providers=["CPUExecutionProvider"])
    for name in ("chat", "chien"):
        photo, cut = Image.open(ORIGINALS / f"{name}-portrait.webp").convert("RGB"), Image.open(SITE / f"{name}-porte.webp").convert("RGBA")
        alpha, (w, h) = cut.getchannel("A"), cut.size; k, x, y = locate(photo, cut, alpha); near = depth(model, photo)
        yy, xx = np.mgrid[0:h, 0:w]; d = nd.map_coordinates(near, [np.clip(y + yy * k, 0, photo.height - 1), np.clip(x + xx * k, 0, photo.width - 1)], order=1)
        # Hors du contour, la valeur du bord le plus proche : le contour tourne d'un bloc, sans se déchirer.
        inside = nd.binary_erosion(np.asarray(alpha) > 128, iterations=6); lo, hi = np.percentile(d[inside], [1, 99.5])
        d = np.clip((d - lo) / (hi - lo), 0, 1)[tuple(nd.distance_transform_edt(~inside, return_distances=False, return_indices=True))]
        d = nd.gaussian_filter(d, BLUR[name], mode="nearest"); yy, xx = np.mgrid[0:ROWS, 0:COLS]
        z = nd.map_coordinates(d, [yy / (ROWS - 1) * (h - 1), xx / (COLS - 1) * (w - 1)], order=1); z = (z - z.min()) / (z.max() - z.min())
        Image.fromarray((z * 255).round().astype(np.uint8)).convert("RGB").save(SITE / f"{name}-relief.webp", lossless=True, method=6)
        small = alpha.resize((round(w * 160 / h), 160), Image.LANCZOS); sheet = Image.new("L", (small.width + 24, 184), 0); sheet.paste(small, (12, 12))
        shade = Image.new("RGBA", sheet.size, (6, 18, 37, 0)); shade.putalpha(sheet.filter(ImageFilter.GaussianBlur(4))); shade.save(SITE / f"{name}-ombre.webp", quality=60, alpha_quality=70, method=6)
        print(name, "relief et ombre écrits")


if __name__ == "__main__":
    if len(sys.argv) != 2: sys.exit(__doc__)
    main(sys.argv[1])
