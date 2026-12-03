#!/usr/bin/env python3
"""Contrôle avant / après une mise à jour du catalogue : rien de ce qui est déjà en ligne ne doit bouger.

Compare un catalogue de référence (par défaut celui du dernier commit : `git show HEAD:data/catalog.json`)
au catalogue courant `data/catalog.json` et vérifie, pour CHAQUE SKU de la référence :
  même fiche, même libellé, même code-barres (EAN), même prix ;
et pour CHAQUE fiche de la référence : même adresse (slug).
Vérifie aussi l'absence de doublon de SKU, de slug et d'EAN (un UPC à 12 chiffres et le même code
écrit en EAN-13 avec un zéro devant comptent pour un seul code), que les SKU ajoutés à une fiche
existante suivent le plus grand numéro de la fiche d'origine, et — s'ils sont présents — que
l'index du panier (public/data/variants.json) et les données fournisseurs des SKU existants sont intacts.

Usage :
  python3 scripts/check_stability.py [--ref CHEMIN/catalog.json] [--ref-supplier CHEMIN/supplier.json]
Code de sortie 0 si tout est identique, 1 sinon.
"""
import argparse, json, subprocess, sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def load_ref(path):
    if path:
        return json.loads(Path(path).read_text()), str(path)
    raw = subprocess.run(["git", "-C", str(ROOT), "show", "HEAD:data/catalog.json"], capture_output=True, check=True).stdout
    return json.loads(raw), "git HEAD:data/catalog.json"


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--ref", help="catalogue de référence (défaut : celui du dernier commit)")
    ap.add_argument("--ref-supplier", help="données fournisseurs de référence (facultatif, fichier privé)")
    args = ap.parse_args()

    ref, ref_name = load_ref(args.ref)
    cur = json.loads((ROOT / "data/catalog.json").read_text())
    ref_v = {v["sku"]: (p["id"], v) for p in ref["products"] for v in p["variants"]}
    cur_v = {v["sku"]: (p["id"], v) for p in cur["products"] for v in p["variants"]}
    cur_p = {p["id"]: p for p in cur["products"]}
    errors, n = [], Counter()

    # 1. chaque SKU de la référence : même fiche, même libellé, même EAN, même prix
    for sku, (pid, v) in ref_v.items():
        if sku not in cur_v:
            errors.append(f"SKU {sku} disparu"); continue
        pid2, w = cur_v[sku]
        for field, a, b in (("fiche", pid, pid2), ("libellé", v["label"], w["label"]), ("EAN", v["ean"], w["ean"]), ("prix", v["price"], w["price"])):
            if a != b:
                errors.append(f"SKU {sku} : {field} {a!r} -> {b!r}")
            else:
                n[field] += 1
    # 2. chaque fiche de la référence : même adresse
    for p in ref["products"]:
        q = cur_p.get(p["id"])
        if not q:
            errors.append(f"fiche {p['id']} disparue")
        elif q["slug"] != p["slug"]:
            errors.append(f"fiche {p['id']} : adresse {p['slug']} -> {q['slug']}")
        else:
            n["adresse"] += 1
    # 3. aucun doublon
    for label, values in (("SKU", [v["sku"] for p in cur["products"] for v in p["variants"]]),
                          ("slug", [p["slug"] for p in cur["products"]]),
                          ("identifiant de fiche", [p["id"] for p in cur["products"]]),
                          ("EAN", [v["ean"].lstrip("0") for p in cur["products"] for v in p["variants"] if v["ean"]])):
        dup = [k for k, c in Counter(values).items() if c > 1]
        if dup:
            errors.append(f"{label} en double : {dup[:10]}")
    # 4. SKU ajoutés aux fiches existantes : numéros à la suite du plus grand numéro de la fiche d'origine
    origin = lambda sku: sku.rsplit("-", 1)[0]
    num = lambda sku: int(sku.rsplit("-", 1)[1])
    ref_max, ref_origins = Counter(), set()
    for sku in ref_v:
        ref_max[origin(sku)] = max(ref_max[origin(sku)], num(sku)); ref_origins.add(origin(sku))
    added = sorted(s for s in cur_v if s not in ref_v)
    added_existing = [s for s in added if origin(s) in ref_origins]
    by_origin = {}
    for s in added_existing:
        by_origin.setdefault(origin(s), []).append(num(s))
    for o, nums in by_origin.items():
        if sorted(nums) != list(range(ref_max[o] + 1, ref_max[o] + 1 + len(nums))):
            errors.append(f"fiche {o} : numéros ajoutés {sorted(nums)} alors que le dernier numéro existant est {ref_max[o]}")
    for s in added:
        pid = cur_v[s][0]
        if pid.removesuffix("H") != origin(s):
            errors.append(f"SKU {s} rangé dans la fiche {pid}")
    # 5. index du panier (variants.json) : mêmes fiche, libellé et prix pour les SKU de la référence
    vindex_path = ROOT / "public/data/variants.json"
    if vindex_path.exists():
        vindex = json.loads(vindex_path.read_text())
        ref_slug = {p["id"]: p["slug"] for p in ref["products"]}
        for sku, (pid, v) in ref_v.items():
            e = vindex.get(sku)
            if not e or (e["s"], e["l"], e["p"]) != (ref_slug[pid], v["label"], v["price"]):
                errors.append(f"variants.json : {sku} modifié ou absent")
            else:
                n["index panier"] += 1
    # 6. données fournisseurs des SKU existants (fichiers privés, s'ils sont fournis)
    if args.ref_supplier:
        ref_s = {r["sku"]: r for r in json.loads(Path(args.ref_supplier).read_text())}
        cur_s = {r["sku"]: r for r in json.loads((ROOT / "data/private/supplier.json").read_text())}
        for sku, r in ref_s.items():
            if cur_s.get(sku) != r:
                errors.append(f"supplier.json : {sku} modifié ou absent")
            else:
                n["ligne fournisseur"] += 1

    print(f"référence : {ref_name} — {len(ref['products'])} fiches, {len(ref_v)} SKU")
    print(f"courant   : data/catalog.json — {len(cur['products'])} fiches, {len(cur_v)} SKU "
          f"(+{len(cur['products']) - len(ref['products'])} fiches, +{len(added)} SKU dont {len(added_existing)} ajoutés à {len(by_origin)} fiches existantes)")
    for field in ("fiche", "libellé", "EAN", "prix", "adresse", "index panier", "ligne fournisseur"):
        if field in n:
            total = len(ref["products"]) if field == "adresse" else len(ref_v)
            print(f"  {field:<18} identique pour {n[field]} / {total}")
    if errors:
        print(f"\nÉCHEC : {len(errors)} écart(s)")
        for e in errors[:60]:
            print("  -", e)
        sys.exit(1)
    print("\nOK : aucun SKU, aucune adresse de fiche, aucun libellé, EAN ni prix existant n'a changé ; aucun doublon.")


if __name__ == "__main__":
    main()
