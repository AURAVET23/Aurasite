#!/usr/bin/env python3
"""Ajoute au catalogue les articles de data/ajouts.json (nouveautés retenues par le propriétaire).

  * « fiches »      : fiches nouvelles (AURA-N0244 et suivantes) ;
  * « complements » : formats ajoutés à la suite d'une fiche existante.
Rejouable : un article déjà présent est remplacé, jamais doublé. Rien de ce qui existe n'est renuméroté.
Appelé par build_catalog.py (reconstruction complète depuis les Excel) ou seul, sur data/catalog.json :

  python3 scripts/add_items.py && python3 scripts/build_seed.py
"""
import json
import re
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def slugify(text):
    text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "-", text).strip("-")


def variant(item, name, food):
    v = {"sku": item["sku"], "label": item["label"], "ean": item["ean"], "price": item["price"], "image": item["image"],
         "alt": f"{name} – {item['label']}"}
    if item.get("g"):
        v["qty"] = {"value": item["g"], "unit": "g", "count": 1}
        if food:
            v["unitPrice"] = round(item["price"] * 1000 / item["g"])
    return v


def refresh(p):
    prices = [v["price"] for v in p["variants"]]
    p["priceMin"], p["priceMax"] = min(prices), max(prices)
    p["choices"] = " · ".join(v["label"] for v in p["variants"]) if len(p["variants"]) > 1 else None
    for v in p["variants"]:
        if v["image"] and v["image"] not in p["gallery"]:
            p["gallery"].append(v["image"])


def merge(products, cats, brands, files):
    """Modifie les listes reçues. `cats` et `brands` : dictionnaires par chemin et par identifiant."""
    from build_catalog import add_axes
    data = json.loads((ROOT / "data/ajouts.json").read_text(encoding="utf-8"))
    new_ids = {f["id"] for f in data["fiches"]}
    products[:] = [p for p in products if p["id"] not in new_ids]
    by_id = {p["id"]: p for p in products}
    slugs = {p["slug"] for p in products}

    for ref, items in data["complements"].items():
        p = by_id[ref]
        skus = {i["sku"] for i in items}
        p["variants"] = [v for v in p["variants"] if v["sku"] not in skus] + [variant(i, p["name"], True) for i in items]
        refresh(p)

    fresh = []
    for f in data["fiches"]:
        cat = cats[f["category"]]
        path, node = [], cat
        while node:
            path.insert(0, node["name"]); node = cats.get(node["parent"])
        blocks = [{"type": "p", "text": f["intro"]}, {"type": "h", "text": "Points forts"}, {"type": "ul", "items": f["points"]},
                  {"type": "h", "text": "Conseils d'utilisation"}, {"type": "p", "text": f["conseil"]}]
        brand = next(b for b in brands.values() if b["name"] == f["brand"])
        slug = slugify(f["name"])
        assert slug not in slugs, f"adresse déjà prise : {slug}"
        slugs.add(slug)
        p = {"id": f["id"], "slug": slug, "name": f["name"], "brand": f["brand"], "brandSlug": brand["slug"], "species": f["species"],
             "category": f["category"], "categoryPath": path, "isVet": False, "optionLabel": f["optionLabel"], "priceMin": 0, "priceMax": 0,
             "metaDescription": f["intro"], "blocks": blocks, "choices": None, "format": None,
             "tags": sorted({f["brand"], *(s.capitalize() for s in f["species"]), *re.split(r", | & ", path[-1])}),
             "image": f["variants"][0]["image"], "alt": f"{f['name']} – {f['variants'][0]['label']}" if len(f["variants"]) > 1 else f["name"],
             "gallery": [], "guides": f.get("guides", []), "attrs": {"lifeStage": [], "dogSize": [], "sterilised": False},
             "variants": [variant(i, f["name"], False) for i in f["variants"]]}
        if len(p["variants"]) == 1:
            p["variants"][0]["alt"] = f["name"]
        refresh(p)
        fresh.append(p)
    add_axes(fresh)
    products.extend(fresh)

    seen = set(files) | {v["image"] for p in products for v in p["variants"] if v["image"]}
    files[:] = sorted(seen)
    for c in cats.values():
        c["count"] = sum(p["category"] == c["path"] or p["category"].startswith(c["path"] + "/") for p in products)
    for b in brands.values():
        b["count"] = sum(p["brandSlug"] == b["slug"] for p in products)
    eans = [v["ean"] for p in products for v in p["variants"] if v["ean"]]
    skus = [v["sku"] for p in products for v in p["variants"]]
    assert len(skus) == len(set(skus)), "SKU en double"
    added = {v["ean"] for p in fresh for v in p["variants"] if v["ean"]} | {i["ean"] for l in data["complements"].values() for i in l if i["ean"]}
    assert all(eans.count(e) == 1 for e in added), "code-barres déjà au catalogue"
    print(f"articles ajoutés : {len(fresh)} fiches nouvelles, {sum(len(l) for l in data['complements'].values())} formats sur des fiches existantes")


def main():
    from build_catalog import corriger_fiches, ship_class, write_public
    path = ROOT / "data/catalog.json"
    c = json.loads(path.read_text(encoding="utf-8"))
    merge(c["products"], cats := {x["path"]: x for x in c["categories"]}, brands := {b["slug"]: b for b in c["brands"]}, c["imageFiles"])
    corriger_fiches(c["products"])
    c["categories"], c["brands"] = list(cats.values()), sorted(brands.values(), key=lambda b: -b["count"])
    c["counts"] = {"products": len(c["products"]), "variants": sum(len(p["variants"]) for p in c["products"])}
    for p in c["products"]:
        cls = ship_class(p)
        if cls:
            p["shipClass"] = cls
        else:
            p.pop("shipClass", None)
    path.write_text(json.dumps(c, ensure_ascii=False), encoding="utf-8")
    write_public(c["products"])
    print(c["counts"])


if __name__ == "__main__":
    main()
