#!/usr/bin/env python3
# Installer : python3 -m venv tools/photos/.venv && tools/photos/.venv/bin/pip install -r tools/photos/requirements.txt
# Lancer    : tools/photos/.venv/bin/python tools/photos/ameliorer.py              (tout data/photos-originales/)
# Options   : ... ameliorer.py a.png b.jpg --planches   (fichiers précis + planches avant/après) ; --help pour le reste
"""Agrandit et nettoie les photos produits basse résolution, entièrement en local (CPU, sans réseau).

Méthode : réseau waifu2x « CUNet » (modèle orienté fidélité, pas un GAN : il n'invente pas de détails),
exécuté par ncnn sur le processeur. Les poids viennent du paquet PyPI `sr-vulkan-model-waifu2x`.
  1. lecture, orientation EXIF, conversion sRGB, aplat sur fond blanc (comme scripts/build_images.mjs) ;
  2. passes x2 successives jusqu'à approcher la cible (900 px) ; débruitage le plus léger à la 1re passe
     pour les images de moins de 400 px, aucun au-dessus ;
  3. ajustement final Lanczos si la sortie du modèle n'atteint pas la cible ;
  4. garde-fous : le fond blanc d'origine est recopié tel quel, et le résultat réduit à la taille
     d'origine doit redonner l'original (cohérence en dB ; trop basse : repli Lanczos + accentuation
     légère pour cette image ; limite : image listée « à contrôler » dans le résumé).
Si ncnn ou les poids manquent, tout passe en repli Lanczos + accentuation, et c'est dit clairement.
Les images dont le grand côté atteint déjà le seuil (900 px par défaut) ne sont pas touchées.
Sortie : data/photos-ameliorees/<même nom de base>.png — rien d'autre n'est modifié.
"""
from __future__ import annotations

import argparse
import importlib.util
import io
import os
import sys
import time
from pathlib import Path

import numpy as np
from PIL import Image, ImageCms, ImageDraw, ImageFilter, ImageFont, ImageOps

RACINE = Path(__file__).resolve().parents[2]
SOURCE = RACINE / "data" / "photos-originales"
SORTIE = RACINE / "data" / "photos-ameliorees"
EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}

CIBLE = 900          # grand côté minimal visé en sortie (taille de la fiche produit)
PASSES_MAX = 3       # x8 au plus : au-delà il n'y a plus rien à reconstruire
TOLERANCE = 0.89     # on accepte une sortie modèle à 89 % de la cible (ex. 210 -> 840) plutôt qu'une passe de plus
TUILE = 128          # taille des tuiles d'inférence (mémoire bornée, ~300 Mo)
PSNR_MIN = 34.0      # cohérence minimale résultat-réduit / original (dB) ; en dessous : repli Lanczos
PSNR_DOUTE = 38.0    # entre les deux : image gardée mais listée « à contrôler » dans le résumé
                     # (mesuré : waifu2x 37-52 dB ; modèles qui déforment le texte, type Real-ESRGAN : 31-35 dB)
PETITE = 400        # en dessous : débruitage léger à la 1re passe ; au-dessus : aucun (voir --debruitage)
FOND_BLANC = 248     # un pixel d'origine >= ce niveau sur les 3 canaux compte comme « fond blanc »

# --------------------------------------------------------------------------- modèle

_MODELES = {  # nom -> (fichier, marge de contexte, multiple imposé à la taille d'entrée)
    "x2": ("WAIFU2X_CUNET_UP2X", 18, 4),
    "x2-d0": ("WAIFU2X_CUNET_UP2X_DENOISE0X", 18, 4),
    "x2-d1": ("WAIFU2X_CUNET_UP2X_DENOISE1X", 18, 4),
    "x2-d2": ("WAIFU2X_CUNET_UP2X_DENOISE2X", 18, 4),
    "x2-d3": ("WAIFU2X_CUNET_UP2X_DENOISE3X", 18, 4),
}
_reseaux: dict = {}


def modele_disponible() -> str | None:
    """Renvoie None si ncnn et les poids waifu2x sont utilisables, sinon la raison."""
    try:
        import ncnn  # noqa: F401
    except Exception as e:  # ImportError ou bibliothèque système manquante
        return f"ncnn introuvable ({e})"
    spec = importlib.util.find_spec("sr_vulkan_model_waifu2x")
    if spec is None or not spec.origin:
        return "paquet sr-vulkan-model-waifu2x introuvable"
    d = Path(spec.origin).parent / "models"
    if not (d / "WAIFU2X_CUNET_UP2X.bin").exists():
        return f"poids waifu2x absents de {d}"
    return None


def _reseau(nom: str, threads: int):
    if nom not in _reseaux:
        import ncnn

        d = Path(importlib.util.find_spec("sr_vulkan_model_waifu2x").origin).parent / "models"
        fichier = _MODELES[nom][0]
        r = ncnn.Net()
        r.opt.use_vulkan_compute = False  # CPU uniquement
        r.opt.num_threads = threads
        if r.load_param(str(d / f"{fichier}.param")) != 0 or r.load_model(str(d / f"{fichier}.bin")) != 0:
            raise RuntimeError(f"chargement du modèle {fichier} impossible")
        _reseaux[nom] = r
    return _reseaux[nom]


def passe_x2(a: np.ndarray, nom: str, threads: int) -> np.ndarray:
    """a : HxWx3 float32 dans [0,1] -> image x2. Inférence par tuiles avec marge de contexte."""
    import ncnn

    _, marge, multiple = _MODELES[nom]
    r = _reseau(nom, threads)
    h, w, _ = a.shape
    H, W = h + (-h) % multiple, w + (-w) % multiple
    p = np.pad(a, ((marge, marge + H - h), (marge, marge + W - w), (0, 0)), mode="edge")
    out = np.empty((H * 2, W * 2, 3), np.float32)
    for y in range(0, H, TUILE):
        for x in range(0, W, TUILE):
            th, tw = min(TUILE, H - y), min(TUILE, W - x)
            t = np.ascontiguousarray(p[y:y + th + 2 * marge, x:x + tw + 2 * marge].transpose(2, 0, 1))
            ex = r.create_extractor()
            ex.input("Input1", ncnn.Mat(t))
            ret, o = ex.extract("Eltwise4")
            o = np.array(o)
            if ret != 0 or o.shape != (3, th * 2, tw * 2):
                raise RuntimeError(f"inférence ncnn en échec (code {ret}, sortie {o.shape})")
            out[y * 2:(y + th) * 2, x * 2:(x + tw) * 2] = o.transpose(1, 2, 0)
    return np.clip(out[:h * 2, :w * 2], 0.0, 1.0)


# --------------------------------------------------------------------------- image

def charger(chemin: Path) -> tuple[Image.Image, str]:
    """Image RGB sRGB aplatie sur blanc + format réel du fichier (l'extension ment parfois)."""
    im = Image.open(chemin)
    fmt = im.format or "?"
    im.load()
    im = ImageOps.exif_transpose(im)
    icc = im.info.get("icc_profile")
    if icc and im.mode in ("RGB", "RGBA", "CMYK"):
        try:
            src = ImageCms.ImageCmsProfile(io.BytesIO(icc))
            dst = ImageCms.createProfile("sRGB")
            if im.mode == "RGBA":
                alpha = im.getchannel("A")
                im = ImageCms.profileToProfile(im.convert("RGB"), src, dst, outputMode="RGB")
                im.putalpha(alpha)
            else:
                im = ImageCms.profileToProfile(im, src, dst, outputMode="RGB")
        except Exception:
            pass  # profil illisible : on garde les valeurs telles quelles
    if im.mode in ("RGBA", "LA", "PA") or (im.mode == "P" and "transparency" in im.info):
        im = im.convert("RGBA")
        fond = Image.new("RGBA", im.size, (255, 255, 255, 255))
        im = Image.alpha_composite(fond, im)
    return im.convert("RGB"), fmt


def vers_tableau(im: Image.Image) -> np.ndarray:
    return np.asarray(im, dtype=np.float32) / 255.0


def vers_image(a: np.ndarray) -> Image.Image:
    return Image.fromarray((np.clip(a, 0.0, 1.0) * 255.0 + 0.5).astype(np.uint8))


def taille_finale(w: int, h: int, cible: int) -> tuple[int, int, int]:
    """Nombre de passes x2 et taille de sortie (grand côté >= cible, sans jamais réduire la sortie du modèle)."""
    g = max(w, h)
    n = 1
    while g * 2 ** n < cible * TOLERANCE and n < PASSES_MAX:
        n += 1
    k = max(cible / g, 2 ** n)
    return n, round(w * k), round(h * k)


def psnr_coherence(original: Image.Image, resultat: Image.Image) -> float:
    """Le résultat, réduit à la taille d'origine, doit redonner l'original (luminance, en dB)."""
    retour = resultat.resize(original.size, Image.LANCZOS)
    a = np.asarray(original.convert("L"), np.float32)
    b = np.asarray(retour.convert("L"), np.float32)
    eqm = float(np.mean((a - b) ** 2))
    return 99.0 if eqm < 1e-6 else 10.0 * np.log10(255.0 ** 2 / eqm)


def proteger_fond(original: Image.Image, agrandi: Image.Image, resultat: Image.Image) -> Image.Image:
    """Là où l'original est un fond blanc uni (et à 2 px de tout objet), on recopie l'original agrandi :
    garantit un fond sans bruit, sans halo et sans dérive de teinte."""
    a = np.asarray(original, np.uint8)
    blanc = (a.min(axis=2) >= FOND_BLANC).astype(np.uint8) * 255
    m = Image.fromarray(blanc).filter(ImageFilter.MinFilter(5))       # recul de 2 px (d'origine) depuis l'objet
    m = m.resize(resultat.size, Image.BILINEAR).point(lambda v: 255 if v >= 250 else 0)
    m = m.filter(ImageFilter.GaussianBlur(1.5))                        # transition douce
    return Image.composite(agrandi, resultat, m)


def repli_lanczos(original: Image.Image, taille: tuple[int, int], nettete: float) -> Image.Image:
    im = original.resize(taille, Image.LANCZOS)
    if nettete > 0:
        im = im.filter(ImageFilter.UnsharpMask(radius=2.0, percent=int(nettete * 100), threshold=2))
    return im


def ameliorer(original: Image.Image, fmt: str, opts) -> tuple[Image.Image, dict]:
    w, h = original.size
    n, W, H = taille_finale(w, h, opts.cible)
    agrandi = original.resize((W, H), Image.LANCZOS)
    info = {"de": (w, h), "vers": (W, H), "passes": 0, "methode": "lanczos", "psnr": None}
    if opts.methode == "lanczos":
        return repli_lanczos(original, (W, H), opts.nettete_repli), info

    debruitage = opts.debruitage
    if debruitage == "auto":  # petite image : fort agrandissement, on nettoie les artefacts de compression (niveau 0,
        debruitage = "0" if max(w, h) < PETITE else "non"  # le plus léger) ; image moyenne : on garde sa texture
    a = vers_tableau(original)
    for i in range(n):
        nom = "x2" if (i > 0 or debruitage == "non") else f"x2-d{debruitage}"
        a = passe_x2(a, nom, opts.threads)
    res = vers_image(a)
    if res.size != (W, H):
        res = res.resize((W, H), Image.LANCZOS)
    if opts.melange < 1.0:
        res = Image.blend(agrandi, res, opts.melange)
    if opts.nettete > 0:
        res = res.filter(ImageFilter.UnsharpMask(radius=1.5, percent=int(opts.nettete * 100), threshold=2))
    res = proteger_fond(original, agrandi, res)
    info.update(passes=n, methode=f"waifu2x x{2 ** n}", psnr=psnr_coherence(original, res))
    if info["psnr"] < opts.psnr_min:
        info["methode"] = "repli lanczos (cohérence insuffisante)"
        return repli_lanczos(original, (W, H), opts.nettete_repli), info
    return res, info


# --------------------------------------------------------------------------- planche avant/après

def _zone_detail(original: Image.Image, part: float = 0.34) -> tuple[float, float, float]:
    """Centre (en fraction) de la zone la plus riche en détails de l'original (texte, logos)."""
    g = np.asarray(original.convert("L"), np.float32)
    e = np.abs(np.diff(g, axis=0, prepend=g[:1])) + np.abs(np.diff(g, axis=1, prepend=g[:, :1]))
    h, w = e.shape
    c = max(8, int(min(h, w) * part))
    s = e.cumsum(0).cumsum(1)
    s = np.pad(s, ((1, 0), (1, 0)))
    tot = s[c:, c:] - s[:-c, c:] - s[c:, :-c] + s[:-c, :-c]
    y, x = np.unravel_index(int(np.argmax(tot)), tot.shape)
    return (x + c / 2) / w, (y + c / 2) / h, c / min(h, w)


def _police():
    for chemin in ("DejaVuSans.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", "Arial.ttf", "arial.ttf"):
        try:
            return ImageFont.truetype(chemin, 14)
        except OSError:
            continue
    return None


def _texte(d: ImageDraw.ImageDraw, xy, texte: str, police) -> None:
    if police is None:  # police bitmap par défaut : pas d'accents
        texte = texte.translate(str.maketrans("éèêàùôÈÉ—", "eeeauoEE-"))
    d.text(xy, texte, fill=(255, 255, 255), font=police)


def planche(original: Image.Image, resultat: Image.Image, titre: str, info: dict) -> Image.Image:
    """Gauche : original agrandi simplement (Lanczos) ; droite : résultat ; même taille. En bas : zoom x2 sur le détail."""
    police = _police()
    W, H = resultat.size
    avant = original.resize((W, H), Image.LANCZOS)
    k = 900 / max(W, H)
    vw, vh = round(W * k), round(H * k)
    cx, cy, part = _zone_detail(original)
    c = int(min(W, H) * part)
    x0 = int(min(max(cx * W - c / 2, 0), W - c))
    y0 = int(min(max(cy * H - c / 2, 0), H - c))
    z = 600
    bandeau = 26
    feuille = Image.new("RGB", (2 * vw + 12, bandeau + vh + bandeau + z + 8), (255, 255, 255))
    d = ImageDraw.Draw(feuille)
    d.rectangle((0, 0, feuille.width, bandeau - 1), fill=(30, 30, 30))
    _texte(d, (8, 5), f"AVANT : original {info['de'][0]}x{info['de'][1]} simplement agrandi (Lanczos) — {titre}"[:118], police)
    coh = f", cohérence {info['psnr']:.1f} dB" if info.get("psnr") else ""
    _texte(d, (vw + 20, 5), f"APRÈS : {info['methode']} -> {W}x{H}{coh}", police)
    for i, im in enumerate((avant, resultat)):
        vue = im.resize((vw, vh), Image.LANCZOS) if (vw, vh) != im.size else im
        ox = i * (vw + 12)
        feuille.paste(vue, (ox, bandeau))
        d.rectangle((ox + x0 * k, bandeau + y0 * k, ox + (x0 + c) * k, bandeau + (y0 + c) * k), outline=(255, 0, 0))
        zoom = im.crop((x0, y0, x0 + c, y0 + c)).resize((z, z), Image.BICUBIC)
        feuille.paste(zoom, (ox + (vw - z) // 2, bandeau + vh + bandeau))
    d.rectangle((0, bandeau + vh, feuille.width, bandeau + vh + bandeau - 1), fill=(30, 30, 30))
    _texte(d, (8, bandeau + vh + 5), f"Détail (cadre rouge) agrandi x{z / c:.1f} — même zone des deux côtés", police)
    return feuille


# --------------------------------------------------------------------------- lot

def lister(args) -> list[Path]:
    if args.fichiers:
        chemins = []
        for f in args.fichiers:
            p = Path(f)
            if not p.exists():
                p = args.source / Path(f).name
            chemins.append(p)
        return chemins
    return sorted(p for p in args.source.iterdir() if p.suffix.lower() in EXTENSIONS and p.is_file())


def main() -> int:
    ap = argparse.ArgumentParser(description="Agrandit et nettoie les photos produits basse résolution (local, CPU).")
    ap.add_argument("fichiers", nargs="*", help="fichiers à traiter (noms ou chemins) ; par défaut tout le dossier source")
    ap.add_argument("--source", type=Path, default=SOURCE, help="dossier des originaux")
    ap.add_argument("--sortie", type=Path, default=SORTIE, help="dossier de sortie")
    ap.add_argument("--seuil", type=int, default=CIBLE, help="ne traiter que les images dont le grand côté est < seuil (défaut 900)")
    ap.add_argument("--cible", type=int, default=CIBLE, help="grand côté minimal en sortie (défaut 900)")
    ap.add_argument("--methode", choices=("auto", "waifu2x", "lanczos"), default="auto",
                    help="auto : waifu2x si disponible, sinon repli Lanczos + accentuation")
    ap.add_argument("--debruitage", choices=("auto", "non", "0", "1", "2", "3"), default="auto",
                    help="nettoyage des artefacts de compression à la 1re passe (auto : niveau 0 sous 400 px, aucun au-dessus)")
    ap.add_argument("--nettete", type=float, default=0.0, help="accentuation finale après le modèle (0 = aucune, 0.4 = légère)")
    ap.add_argument("--nettete-repli", type=float, default=0.6, help="accentuation du repli Lanczos")
    ap.add_argument("--melange", type=float, default=1.0, help="1 = sortie du modèle, 0 = simple agrandissement ; entre les deux : mélange")
    ap.add_argument("--psnr-min", type=float, default=PSNR_MIN, help="cohérence minimale avec l'original (dB) avant repli")
    ap.add_argument("--planches", action="store_true", help="écrit aussi une planche avant/après dans <sortie>/_comparaisons/")
    ap.add_argument("--refaire", action="store_true", help="retraite même si la sortie existe déjà")
    ap.add_argument("--limite", type=int, default=0, help="s'arrêter après N images traitées (essai)")
    ap.add_argument("--simuler", action="store_true", help="ne traite rien : compte seulement ce qui serait fait")
    ap.add_argument("--threads", type=int, default=os.cpu_count() or 4)
    args = ap.parse_args()

    repli_global = False
    if args.methode != "lanczos":
        raison = modele_disponible()
        if raison and args.methode == "waifu2x":
            print(f"ERREUR : {raison}. Installer les dépendances (voir l'en-tête du fichier).", file=sys.stderr)
            return 2
        if raison:
            print(f"ATTENTION : {raison} -> REPLI sans réseau de neurones (Lanczos + accentuation).", file=sys.stderr)
            args.methode = "lanczos"
            repli_global = True
    args.sortie.mkdir(parents=True, exist_ok=True)
    if args.planches:
        (args.sortie / "_comparaisons").mkdir(exist_ok=True)

    fichiers = lister(args)
    compte = {"traitees": 0, "deja": 0, "grandes": 0, "repli": 0, "doublons": 0, "erreurs": 0}
    vus: set[str] = set()
    durees: list[float] = []
    a_controler: list[str] = []
    debut = time.time()
    print(f"{len(fichiers)} fichier(s) à examiner — méthode {args.methode}, seuil < {args.seuil} px, cible {args.cible} px")
    for chemin in fichiers:
        base = chemin.stem
        dest = args.sortie / f"{base}.png"
        try:
            if base in vus:  # a.jpg et a.png : même nom de base, le premier gagne (comme build_images.mjs)
                compte["doublons"] += 1
                continue
            vus.add(base)
            with Image.open(chemin) as tete:
                w, h = tete.size
            if max(w, h) >= args.seuil:
                compte["grandes"] += 1
                continue
            if dest.exists() and not args.refaire and dest.stat().st_mtime >= chemin.stat().st_mtime:
                compte["deja"] += 1
                continue
            if args.simuler:
                compte["traitees"] += 1
                continue
            t0 = time.time()
            original, fmt = charger(chemin)
            resultat, info = ameliorer(original, fmt, args)
            tmp = dest.with_name(dest.name + ".tmp")
            resultat.save(tmp, format="PNG", optimize=False, compress_level=6)
            os.replace(tmp, dest)
            if args.planches:
                planche(original, resultat, base, info).save(args.sortie / "_comparaisons" / f"{base}.png")
            dt = time.time() - t0
            durees.append(dt)
            compte["traitees"] += 1
            if info["methode"].startswith("repli"):
                compte["repli"] += 1
            if info["psnr"] is not None and info["psnr"] < PSNR_DOUTE:
                a_controler.append(f"{chemin.name} ({info['psnr']:.1f} dB, {info['methode']})")
            coh = f"  cohérence {info['psnr']:.1f} dB" if info["psnr"] else ""
            print(f"  ok  {chemin.name}  {w}x{h} -> {info['vers'][0]}x{info['vers'][1]}  [{info['methode']}]{coh}  {dt:.1f}s", flush=True)
            if args.limite and compte["traitees"] >= args.limite:
                break
        except Exception as e:  # fichier illisible ou en cours d'écriture : on continue
            compte["erreurs"] += 1
            print(f"  ERREUR  {chemin.name} : {e}", file=sys.stderr, flush=True)

    total = time.time() - debut
    moy = sum(durees) / len(durees) if durees else 0.0
    print("\nRésumé")
    print(f"  {'à améliorer (simulation)' if args.simuler else 'améliorées           '} : {compte['traitees']}" + (f"  (dont {compte['repli']} en repli Lanczos)" if compte["repli"] else ""))
    print(f"  déjà faites (sautées) : {compte['deja']}")
    print(f"  déjà grandes (>= {args.seuil} px, non touchées) : {compte['grandes']}")
    if compte["doublons"]:
        print(f"  doublons de nom de base ignorés : {compte['doublons']}")
    if a_controler:
        print(f"  à contrôler à l'œil (cohérence < {PSNR_DOUTE:.0f} dB) : {len(a_controler)}")
        for ligne in a_controler:
            print(f"    - {ligne}")
    print(f"  erreurs               : {compte['erreurs']}")
    print(f"  durée {total:.0f}s" + (f", {moy:.1f}s par image traitée" if durees else ""))
    print(f"  sortie : {args.sortie}")
    if repli_global and compte["traitees"] and not args.simuler:
        print("  ATTENTION : modèle indisponible, tout a été fait en REPLI Lanczos + accentuation (qualité moindre).\n"
              "  Après installation des dépendances, relancer avec --refaire pour remplacer ces sorties.")
    return 1 if compte["erreurs"] else 0


if __name__ == "__main__":
    sys.exit(main())
