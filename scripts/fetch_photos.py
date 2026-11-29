#!/usr/bin/env python3
"""Télécharge les photos produits manquantes depuis les URL sources consignées dans la base
(colonne « Source de la photo (URL) ») et les range sous le nom de fichier prévu.
N'écrase rien. Contrôle optionnel de la taille par rapport à un inventaire du Drive (JSONL)."""
import json, os, sys, subprocess, concurrent.futures as cf
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DEST = ROOT / "data/photos-originales"
catalog = json.loads((ROOT / "data/catalog.json").read_text())
private = {r["sku"]: r for r in json.loads((ROOT / "data/private/supplier.json").read_text())}
drive = {}
if len(sys.argv) > 1 and os.path.exists(sys.argv[1]):
    for line in open(sys.argv[1]):
        d = json.loads(line); drive[d["title"]] = int(d["fileSize"])

todo = {}
for p in catalog["products"]:
    for v in p["variants"]:
        f, url = v["image"], private[v["sku"]].get("photo_source_url")
        if f and url and url.startswith("https://") and not (DEST / f).exists():
            todo.setdefault(f, url)

def fetch(item):
    f, url = item
    tmp = DEST / (f + ".part")
    r = subprocess.run(["curl", "-sS", "-f", "--max-time", "60", "--retry", "2", "-o", str(tmp), url], capture_output=True, text=True)
    if r.returncode != 0 or not tmp.exists() or tmp.stat().st_size < 500:
        tmp.unlink(missing_ok=True); return f, "erreur", r.stderr.strip()[:80]
    size = tmp.stat().st_size
    tmp.rename(DEST / f)
    return f, "ok" if f not in drive or drive[f] == size else "taille≠drive", size

print("à télécharger :", len(todo))
stats = {}
with cf.ThreadPoolExecutor(6) as ex:
    for f, status, info in ex.map(fetch, todo.items()):
        stats[status] = stats.get(status, 0) + 1
        if status != "ok": print(" ", status, f, info, drive.get(f))
print(stats)
