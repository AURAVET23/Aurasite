#!/usr/bin/env python3
"""Télécharge les photos produits manquantes depuis les URL sources consignées dans la base
(colonne « Source de la photo (URL) ») et les range sous le nom de fichier prévu.

  * N'écrase rien et reprend là où il s'est arrêté : un fichier déjà présent n'est pas retéléchargé.
  * Par lots : --lot 200 traite au plus 200 photos, relancer pour la suite.
  * Chaque fichier est contrôlé avant d'être gardé : vraie image décodable, de taille suffisante, et
    différente du visuel vide « pas de photo » que le fournisseur renvoie parfois (pictogramme gris 128 px).
    Une photo refusée n'est pas enregistrée : le site affiche alors « photo à venir ».
  * Les refus sont mémorisés dans data/private/photos_refusees.json (fichier privé : il contient les URL
    du fournisseur) pour ne pas les redemander à chaque passage ; --retenter les redemande.
  * --controler : ne télécharge rien, recontrôle les originaux déjà présents et liste ceux qui seraient refusés.
  * Contrôle optionnel de la taille par rapport à un inventaire du Drive (JSONL).

Usage : python3 scripts/fetch_photos.py [inventaire_drive.jsonl] [--lot N] [--jobs N] [--retenter] [--controler]
"""
import argparse, hashlib, io, json, os, subprocess, concurrent.futures as cf
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
DEST = ROOT / "data/photos-originales"
REFUSED = ROOT / "data/private/photos_refusees.json"
# Empreinte du pictogramme « pas de photo » du fournisseur (PNG 128 × 128, gris + transparence).
EMPTY_SHA256 = {"35d28f2d1fd9b910c68016707997cc74cde0ad908888b7b9b44b0bee4e1c5393"}
MIN_SIDE = 60      # en dessous, ce n'est pas une photo de produit exploitable
FORMATS = {"JPEG", "MPO", "PNG", "WEBP", "GIF"}   # MPO : JPEG d'appareil photo (plusieurs vues), lu comme un JPEG


def check_image(data):
    """Renvoie (largeur, hauteur) si `data` est une vraie photo, sinon lève ValueError avec le motif."""
    if hashlib.sha256(data).hexdigest() in EMPTY_SHA256:
        raise ValueError("visuel vide du fournisseur (pictogramme « pas de photo »)")
    try:
        Image.open(io.BytesIO(data)).verify()          # structure du fichier
        im = Image.open(io.BytesIO(data)); im.load()   # décodage complet (fichier tronqué = erreur)
    except Exception as e:  # noqa: BLE001 — tout échec de décodage est un refus
        raise ValueError(f"image illisible ({type(e).__name__})") from None
    if im.format not in FORMATS:
        raise ValueError(f"format inattendu ({im.format})")
    w, h = im.size
    if min(w, h) < MIN_SIDE:
        raise ValueError(f"image trop petite ({w} × {h})")
    if (w, h) == (128, 128) and len(data) < 8000:
        # variante du même pictogramme : aucune couleur
        rgb = im.convert("RGBA").convert("RGB").resize((32, 32))
        if all(abs(r - g) < 6 and abs(g - b) < 6 for r, g, b in rgb.getdata()):
            raise ValueError("visuel vide du fournisseur (pictogramme gris 128 px)")
    flat = Image.new("RGB", im.size, "#ffffff")
    rgba = im.convert("RGBA"); flat.paste(rgba, mask=rgba.split()[3])   # sur fond blanc, comme sur le site
    lo, hi = flat.convert("L").resize((32, 32)).getextrema()
    if hi - lo < 8:
        raise ValueError("image unie (aucun contenu)")
    return w, h


def main():
    ap = argparse.ArgumentParser(description="Télécharge les photos produits manquantes (reprise possible).")
    ap.add_argument("drive", nargs="?", help="inventaire du Drive (JSONL) pour comparer les tailles")
    ap.add_argument("--lot", type=int, default=0, help="nombre maximum de photos pour ce passage (0 = tout)")
    ap.add_argument("--jobs", type=int, default=6, help="téléchargements simultanés")
    ap.add_argument("--retenter", action="store_true", help="redemander aussi les photos déjà refusées")
    ap.add_argument("--controler", action="store_true", help="recontrôler les originaux présents, sans rien télécharger")
    args = ap.parse_args()

    if args.controler:
        files = sorted(f for f in DEST.iterdir() if f.is_file() and not f.name.endswith(".part"))
        bad = 0
        for f in files:
            try:
                check_image(f.read_bytes())
            except ValueError as e:
                bad += 1; print("  à retirer :", f.name, "—", e)
        print(f"{len(files)} originaux contrôlés, {bad} refusé(s)")
        raise SystemExit(1 if bad else 0)

    catalog = json.loads((ROOT / "data/catalog.json").read_text())
    private = {r["sku"]: r for r in json.loads((ROOT / "data/private/supplier.json").read_text())}
    drive = {}
    if args.drive and os.path.exists(args.drive):
        for line in open(args.drive):
            d = json.loads(line); drive[d["title"]] = int(d["fileSize"])
    refused = json.loads(REFUSED.read_text()) if REFUSED.exists() else {}
    DEST.mkdir(parents=True, exist_ok=True)

    todo, wanted, sku_of = {}, set(), {}
    for p in catalog["products"]:
        for v in p["variants"]:
            f, url = v["image"], private[v["sku"]].get("photo_source_url")
            if not f:
                continue
            wanted.add(f); sku_of.setdefault(f, v["sku"])
            if url and url.startswith("https://") and not (DEST / f).exists():
                todo.setdefault(f, url)
    skipped = [f for f in todo if f in refused and not args.retenter]
    for f in skipped:
        del todo[f]
    items = list(todo.items())
    rest = 0
    if args.lot and len(items) > args.lot:
        rest = len(items) - args.lot; items = items[: args.lot]

    def fetch(item):
        f, url = item
        tmp = DEST / (f + ".part")
        r = subprocess.run(["curl", "-sS", "-f", "--max-time", "90", "--retry", "3", "--retry-delay", "2", "-o", str(tmp), url],
                           capture_output=True, text=True)
        if r.returncode != 0 or not tmp.exists():
            tmp.unlink(missing_ok=True)
            return f, "erreur", (r.stderr.strip() or f"curl {r.returncode}")[:90], url
        data = tmp.read_bytes()
        try:
            w, h = check_image(data)
        except ValueError as e:
            tmp.unlink(missing_ok=True)
            return f, "refusée", str(e), url
        tmp.rename(DEST / f)   # le fichier n'apparaît sous son nom définitif qu'une fois contrôlé
        if f in drive and drive[f] != len(data):
            return f, "taille≠drive", f"{len(data)} octets, {drive[f]} attendus", url
        return f, "ok", f"{w}×{h}", url

    present = sum(1 for f in wanted if (DEST / f).exists())
    print(f"photos référencées : {len(wanted)} — déjà présentes : {present} — à télécharger : {len(items)}"
          + (f" (puis {rest} au passage suivant)" if rest else "")
          + (f" — {len(skipped)} déjà refusées, non redemandées" if skipped else ""))
    stats = {}
    with cf.ThreadPoolExecutor(max(1, args.jobs)) as ex:
        for f, status, info, url in ex.map(fetch, items):
            stats[status] = stats.get(status, 0) + 1
            if status == "refusée":
                refused[f] = {"sku": sku_of[f], "motif": info, "url": url}
            elif status == "ok":
                refused.pop(f, None)
            if status != "ok":
                print(" ", status, f, "—", info)
    if refused or REFUSED.exists():
        REFUSED.parent.mkdir(parents=True, exist_ok=True)
        REFUSED.write_text(json.dumps(refused, ensure_ascii=False, indent=1, sort_keys=True))
    present = sum(1 for f in wanted if (DEST / f).exists())
    print(stats or "rien à faire", f"— présentes : {present} / {len(wanted)}, refusées (photo à venir) : {sum(1 for f in refused if f in wanted)}")


if __name__ == "__main__":
    main()
