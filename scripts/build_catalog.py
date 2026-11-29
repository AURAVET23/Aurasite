#!/usr/bin/env python3
"""Normalise la base produits AURA (xlsx) en JSON pour le site et pour l'import Supabase.

Entrée : data/source/AURA_Base_Produits_COMPLETE.xlsx
Sorties :
  data/catalog.json          -> données publiques (site)
  data/private/supplier.json -> données fournisseurs (jamais publiées)
  data/audit.json            -> anomalies détectées

Règles : aucune donnée inventée. Les poids, âges, tailles ne sont déduits que
lorsqu'ils figurent explicitement dans le nom du produit ou de la variante.
"""
import json, re, sys, unicodedata, warnings
from collections import Counter, defaultdict, OrderedDict
from pathlib import Path
import openpyxl

warnings.filterwarnings("ignore")
ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "data/source/AURA_Base_Produits_COMPLETE.xlsx"
PLACEHOLDER = "aura-photo-a-venir.png"


def slugify(s, maxlen=90):
    s = s.replace("œ", "oe").replace("Œ", "oe").replace("&", " et ")
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode()
    s = re.sub(r"[^a-zA-Z0-9]+", "-", s).strip("-").lower()
    if len(s) > maxlen:
        s = s[:maxlen].rsplit("-", 1)[0]
    return s


def sheet(wb, name):
    rows = list(wb[name].iter_rows(values_only=True))
    hdr = [str(h).strip() for h in rows[0]]
    out = []
    for r in rows[1:]:
        if all(c is None or str(c).strip() == "" for c in r):
            continue
        out.append({h: (str(c).strip() if c is not None else None) for h, c in zip(hdr, r)})
    return out


def ean_valid(e):
    if not e or not re.fullmatch(r"\d{8}|\d{12,14}", e):
        return False
    d = [int(x) for x in e]
    body = d[:-1][::-1]
    s = sum(x * 3 if i % 2 == 0 else x for i, x in enumerate(body))
    return (10 - s % 10) % 10 == d[-1]


def price_millimes(raw):
    """Prix source -> millimes, sans aucun arrondi : le site affiche exactement le prix de la base."""
    exact = round(float(raw) * 1000)
    return exact, exact


UNIT = {"kg": ("g", 1000), "g": ("g", 1), "gr": ("g", 1), "l": ("ml", 1000), "lt": ("ml", 1000), "ml": ("ml", 1), "cl": ("ml", 10)}
NUM = r"(\d+(?:[.,]\d+)?)"


def parse_quantity(label):
    """Retourne (quantité, unité de base 'g'|'ml', nb unités) si le libellé contient un poids/volume explicite."""
    t = label.lower().replace(" ", " ").replace("\xa0", " ")
    m = re.search(rf"(\d+)\s*[x×]\s*{NUM}\s*(kg|gr|g|ml|cl|lt|l)\b", t)
    if m:
        n = int(m.group(1)); q = float(m.group(2).replace(",", ".")); u, k = UNIT[m.group(3)]
        return round(n * q * k), u, n
    # Sac bonus : « 10+2 kg », « 15 +3 kg ». Avec une espace après le « + », c'est une tranche d'âge
    # (« Sterilized 7+ 1,5 kg », « Mini Adult 8+ 2 kg ») : le poids est alors le seul nombre suivi d'une unité.
    m = re.search(rf"{NUM}\s*\+{NUM}\s*(kg|g)\b", t)
    if m:
        u, k = UNIT[m.group(3)]
        return round((float(m.group(1).replace(",", ".")) + float(m.group(2).replace(",", "."))) * k), u, 1
    ms = re.findall(rf"(?<![\d/~-]){NUM}\s*(kg|gr|g|ml|cl|lt|l)\b(?!\s*[-–/])", t)
    if len(ms) == 1:
        q = float(ms[0][0].replace(",", ".")); u, k = UNIT[ms[0][1]]
        return round(q * k), u, 1
    return None


# Garde-fou exécuté à chaque génération : cas réels du fichier qui ont déjà été mal lus.
for _label, _grams in [("10+2 kg", 12000), ("15 +3 kg", 18000), ("Sterilized 7+ 1,5 kg", 1500), ("8+ 2 kg", 2000),
                       ("12x 85 g", 1020), ("Crunchy Rolls 85 g", 85), ("Sac 10 kg", 10000)]:
    assert (parse_quantity(_label) or (None,))[0] == _grams, f"parse_quantity({_label!r}) = {parse_quantity(_label)}"


LIFE = [
    ("chaton", r"\b(kitten|chaton|chatons|babycat|mother)\b"),
    ("chiot", r"\b(puppy|chiot|chiots|junior|starter|kids)\b"),
    ("senior", r"\b(senior|mature|ageing|aging|7\+|8\+|10\+|11\+|12\+)"),
    ("adulte", r"\b(adult|adulte|adultes)\b"),
]
DOGSIZE = [("mini", r"\b(mini|x-small|xsmall|small|petit chien|petits chiens|petite race)\b"),
           ("medium", r"\b(medium|moyen|moyens)\b"),
           ("maxi", r"\b(maxi|large|giant|grand chien|grands chiens|grande race)\b")]
COLORS = OrderedDict([
    ("noir", "#1F2430"), ("blanc", "#FFFFFF"), ("gris", "#9AA3AE"), ("rouge", "#D43F3A"), ("rose", "#F2A7B8"),
    ("fuchsia", "#D6307E"), ("orange", "#F28C38"), ("orangé", "#F28C38"), ("jaune", "#F4C83F"), ("moutarde", "#C99A2E"),
    ("vert", "#4E9A6A"), ("verte", "#4E9A6A"), ("bleu", "#3B74C4"), ("bleue", "#3B74C4"), ("turquoise", "#2BB3B1"),
    ("violet", "#7C5BB0"), ("marron", "#7A5238"), ("moka", "#7A5238"), ("beige", "#D9C3A5"), ("crème", "#EFE3CC"),
    ("camouflage", "#6B7350"), ("jean", "#5B7BA6"),
])


def parse_description(text):
    """Découpe la description en blocs (paragraphes, titres, listes) et extrait les mentions techniques."""
    blocks, choices, fmt = [], None, None
    lines = [l.strip() for l in (text or "").replace("\r", "").split("\n")]
    lines = [l for l in lines if l]
    cur_list = None
    for i, l in enumerate(lines):
        if l.startswith("Disponibilité :") or l.startswith("Gamme vétérinaire :"):
            continue  # rendu par le site (statut de disponibilité), pas dans le texte
        if re.fullmatch(r"Livraison en Tunisie et retrait à AURA Clinique Vétérinaire Hammamet\.?", l):
            continue  # information portée par le bloc livraison de la fiche
        m = re.match(r"Choix disponibles?\s*(?:\(([^)]*)\))?\s*:\s*(.+)", l)
        if m:
            choices = m.group(2).rstrip(".").strip(); continue
        m = re.match(r"Format\s*:\s*(.+)", l)
        if m:
            fmt = m.group(1).rstrip(".").strip(); continue
        if l[0] in "•-–✔✓*" and len(l) > 2:
            item = l.lstrip("•-–✔✓* ").strip()
            if cur_list is None:
                cur_list = {"type": "ul", "items": []}; blocks.append(cur_list)
            cur_list["items"].append(item); continue
        cur_list = None
        nxt = lines[i + 1] if i + 1 < len(lines) else ""
        known = l in ("Points forts", "Conseils d'utilisation", "Composition", "Constituants analytiques")
        shortish = len(l) <= 70 and " : " not in l and not re.search(r"\d\s*(%|cm|kg|g|ml)\b", l)
        is_heading = known or (i > 0 and nxt and shortish and (l[-1] == "?" or l[-1] not in ".!:;,…"))
        blocks.append({"type": "h" if is_heading else "p", "text": l})
    # une suite de lignes courtes sous un titre = liste à puces
    out, i = [], 0
    while i < len(blocks):
        b = blocks[i]; out.append(b); i += 1
        if b["type"] != "h":
            continue
        j = i
        while j < len(blocks) and blocks[j]["type"] == "p":
            j += 1
        run = blocks[i:j]
        if len(run) >= 2 and all(len(x["text"]) <= 170 for x in run):
            out.append({"type": "ul", "items": [x["text"] for x in run]}); i = j
    return out, choices, fmt

WET_RX = r"\b(patee|pate|mousse|sachets?|boite|barquette|bouchees|gravy|jelly|loaf|liquide|\d+ ?x ?\d+)\b"
DRY_RX = r"\b(croquettes?|\d+(?:[.,]\d+)?(?:\+\d+)? ?kg|\d{3,} ?g)\b"


def _ascii(s):
    return unicodedata.normalize("NFKD", s.lower()).encode("ascii", "ignore").decode()


def split_dry_wet(products, audit):
    """Cahier des charges §7 : ne pas regrouper des formulations différentes.
    Une fiche d'alimentation qui mêle croquettes et aliment humide est scindée en deux fiches ;
    les variantes gardent leur SKU, la fiche « croquettes » garde l'identifiant et l'URL d'origine."""
    out = []
    for p in products:
        if "alimentation" not in p["category"]:
            out.append(p); continue
        wet = [v for v in p["variants"] if re.search(WET_RX, _ascii(v["label"]))]
        dry = [v for v in p["variants"] if v not in wet and re.search(DRY_RX, _ascii(v["label"]))]
        if not wet or not dry or len(wet) + len(dry) != len(p["variants"]):
            out.append(p); continue
        wet_word = "Mousse" if all("mousse" in _ascii(v["label"]) for v in wet) else "Pâtée"
        name = p["name"]
        m = re.search(r"Croquettes\s*&\s*(pâtée|mousse)", name, flags=re.I)
        if m:
            dry_name = name[: m.start()] + "Croquettes" + name[m.end():]
            wet_name = name[: m.start()] + wet_word + name[m.end():]
        else:
            dry_name, wet_name = f"{name} – Croquettes", f"{name} – {wet_word}"

        def part(variants, new_name, pid, slug, category, path):
            imgs = []
            for x in [v["image"] for v in variants if v["image"]]:
                if x not in imgs: imgs.append(x)
            q = dict(p)
            q.update({
                "id": pid, "slug": slug, "name": new_name, "variants": variants, "category": category, "categoryPath": path,
                "priceMin": min(v["price"] for v in variants), "priceMax": max(v["price"] for v in variants),
                "image": imgs[0] if imgs else p["image"], "gallery": imgs or p["gallery"][:1],
                "choices": " · ".join(v["label"] for v in variants) if len(variants) > 1 else None,
                "format": variants[0]["label"] if len(variants) == 1 else None,
                "alt": new_name,
            })
            return q

        wet_cat, wet_path = p["category"], p["categoryPath"]
        if p["category"].endswith("/croquettes"):
            wet_cat, wet_path = p["category"][: -len("croquettes")] + "patees", p["categoryPath"][:-1] + ["Pâtées"]
        out.append(part(dry, dry_name, p["id"], p["slug"], p["category"], p["categoryPath"]))
        out.append(part(wet, wet_name, p["id"] + "H", slugify(wet_name), wet_cat, wet_path))
        audit["fiche_scindee_sec_humide"].append({"origine": p["id"], "croquettes": dry_name, "humide": wet_name,
                                                  "variantes_humides": [v["sku"] for v in wet]})
    return out

COLOR_LABEL = {"orangé": "Orange", "verte": "Vert", "bleue": "Bleu"}


def add_axes(products):
    """Variantes à deux axes (couleur × taille) : quand CHAQUE libellé contient une couleur connue et que
    les couples (couleur, taille) sont uniques, on expose les deux axes pour un choix par pastilles + tailles."""
    n = 0
    for p in products:
        vs = p["variants"]
        if len(vs) < 4:
            continue
        parsed = []
        for v in vs:
            low = v["label"].lower()
            hits = [c for c in COLORS if re.search(rf"(?<![\w/]){re.escape(c)}(?![\w/])", low)]
            if len(hits) != 1 or re.search(r"\w/\w", low):  # bicolore (Rouge/Bleu) : on ne découpe pas
                parsed = None; break
            c = hits[0]
            rest = re.sub(rf"(?i)(?<![\w/]){re.escape(c)}(?![\w/])", " ", v["label"])
            rest = re.sub(r"(?i)(\d)\s*(cm|mm|kg|m)\b", lambda m: f"{m.group(1)} {m.group(2).lower()}", rest)
            rest = re.sub(r"\s+", " ", rest).strip(" -–,")
            parsed.append((COLOR_LABEL.get(c, c.capitalize()), rest, COLORS[c]))
        if not parsed:
            continue
        colors = {c for c, _, _ in parsed}; sizes = {r for _, r, _ in parsed}
        if len(colors) < 2 or len(sizes) < 2 or "" in sizes or len({(c, r) for c, r, _ in parsed}) != len(vs):
            continue
        for v, (c, r, hexa) in zip(vs, parsed):
            v["axes"] = {"color": c, "size": r}; v["color"] = hexa
        p["axes"] = True; n += 1
    return n


def main():
    wb = openpyxl.load_workbook(SRC, data_only=True)
    P, V = sheet(wb, "Produits"), sheet(wb, "Variantes")
    vp = defaultdict(list)
    for v in V:
        vp[v["ID produit"]].append(v)

    audit = defaultdict(list)
    cats, brands = OrderedDict(), OrderedDict()
    products, private, slugs = [], [], set()

    for p in P:
        pid = p["ID produit"]
        name = re.sub(r"\s+", " ", p["Nom du produit"]).strip()
        slug = slugify(name)
        if slug in slugs:
            slug = f"{slug}-{pid.lower()}"
        slugs.add(slug)
        path = [s.strip() for s in p["Catégorie"].split(">")]
        cslugs = [slugify(s) for s in path]
        for d in range(len(path)):
            key = "/".join(cslugs[: d + 1])
            cats.setdefault(key, {"path": key, "slug": cslugs[d], "name": path[d], "parent": "/".join(cslugs[:d]) or None, "depth": d, "count": 0})
            cats[key]["count"] += 1
        brand = p["Marque"]
        bslug = slugify(brand)
        brands.setdefault(bslug, {"slug": bslug, "name": brand, "count": 0, "generic": brand == "Générique"})
        brands[bslug]["count"] += 1
        species = [s for s in ("chien", "chat") if s in p["Animal"].lower()]
        is_vet = p["Gamme vétérinaire (vendu par Aura Clinique)"].upper() == "OUI"
        blocks, choices, fmt = parse_description(p["Description complète"])
        low = name.lower()
        life = [k for k, rx in LIFE if re.search(rx, low)]
        dogsize = [k for k, rx in DOGSIZE if re.search(rx, low)] if "chien" in species and "alimentation" in p["Catégorie"].lower() else []
        sterilised = bool(re.search(r"st[eé]rilis", low))
        food = any(k in p["Catégorie"] for k in ("Alimentation", "Friandises", "Litières"))

        variants = []
        for i, v in enumerate(vp[pid], 1):
            sku = f"{pid}-{i:02d}"
            exact, rounded = price_millimes(v["Prix public conseillé (TND)"])
            if exact != rounded:
                audit["prix_arrondi"].append({"sku": sku, "source": exact / 1000, "affiche": rounded / 1000})
            ean = v["EAN"]
            if not ean:
                audit["ean_manquant"].append({"sku": sku, "produit": name, "variante": v["Variante"]})
            elif not ean_valid(ean):
                audit["ean_invalide"].append({"sku": sku, "ean": ean, "produit": name, "variante": v["Variante"]})
            photo = v["Photo (fichier)"] or PLACEHOLDER
            has_photo = photo != PLACEHOLDER
            if not has_photo:
                audit["photo_manquante"].append({"sku": sku, "produit": name, "variante": v["Variante"]})
            elif (v["Qualité photo"] or "").startswith("Basse"):
                audit["photo_basse_resolution"].append({"sku": sku, "fichier": photo})
            label = re.sub(r"\s+", " ", v["Variante"] or "Format unique").strip()
            qty = parse_quantity(label) or (parse_quantity(name) if len(vp[pid]) == 1 else None)
            color = next((c for c in COLORS if re.search(rf"\b{c}\b", label.lower())), None)
            var = {
                "sku": sku, "label": label, "ean": ean if ean and ean_valid(ean) else None,
                "price": rounded, "image": photo if has_photo else None,
                "alt": v["Texte alternatif (alt)"],
            }
            if qty:
                var["qty"] = {"value": qty[0], "unit": qty[1], "count": qty[2]}
                if food and qty[0] >= 50:
                    var["unitPrice"] = round(rounded * 1000 / qty[0])  # millimes par kg ou par litre
            if color:
                var["color"] = COLORS[color]
            if (v["Fiabilité rapprochement"] or "").startswith("À vérifier"):
                audit["rapprochement_a_verifier"].append({"sku": sku, "produit": name, "variante": label})
            variants.append(var)
            private.append({
                "sku": sku, "product_id": pid, "supplier": v["Fournisseur"], "supplier_ref": v["Réf. fournisseur"],
                "supplier_product_id": v["ID fournisseur"], "supplier_label": v["Désignation fournisseur"],
                "supplier_url": v["Lien fiche fournisseur"], "pack_size": v["PCB (colisage)"],
                "match_quality": v["Fiabilité rapprochement"], "photo_quality": v["Qualité photo"],
                "photo_source_url": v["Source de la photo (URL)"], "price_source": exact / 1000, "ean_source": ean,
            })

        main_img = p["Photo principale (fichier)"]
        if not main_img or main_img == PLACEHOLDER:
            main_img = next((x["image"] for x in variants if x["image"]), None)
        gallery = []
        for x in ([main_img] if main_img else []) + [x["image"] for x in variants if x["image"]]:
            if x and x not in gallery:
                gallery.append(x)
        prices = [x["price"] for x in variants]
        products.append({
            "id": pid, "slug": slug, "name": name, "brand": None if brand == "Générique" else brand, "brandSlug": bslug,
            "species": species, "category": "/".join(cslugs), "categoryPath": path, "isVet": is_vet,
            "optionLabel": p["Option de variante"], "priceMin": min(prices), "priceMax": max(prices),
            "metaDescription": p["Meta description (SEO)"], "blocks": blocks, "choices": choices, "format": fmt,
            "tags": sorted({t.strip() for t in (p["Mots-clés / tags"] or "").split(",") if t.strip()}),
            "image": main_img, "alt": p["Texte alternatif photo principale"], "gallery": gallery,
            "guides": [g.strip() for g in (p["Visuel guide associé"] or "").split(",") if g.strip()],
            "attrs": {"lifeStage": life, "dogSize": dogsize, "sterilised": sterilised},
            "variants": variants,
        })

    products = split_dry_wet(products, audit)
    print("fiches à deux axes couleur × taille :", add_axes(products))
    # compteurs des rubriques et des marques recalculés après scission
    for c_ in cats.values(): c_["count"] = 0
    for b_ in brands.values(): b_["count"] = 0
    for p_ in products:
        parts = p_["category"].split("/")
        for d in range(len(parts)):
            key = "/".join(parts[: d + 1])
            cats.setdefault(key, {"path": key, "slug": parts[d], "name": p_["categoryPath"][d], "parent": "/".join(parts[:d]) or None, "depth": d, "count": 0})
            cats[key]["count"] += 1
        brands[p_["brandSlug"]]["count"] += 1

    # contrôles globaux
    eans = Counter(x["ean"] for p in products for x in p["variants"] if x["ean"])
    for e, n in eans.items():
        if n > 1:
            audit["ean_doublon"].append({"ean": e, "n": n})
    files = sorted({f for p in products for f in p["gallery"]} | {g for p in products for g in p["guides"]})

    out = {
        "generatedFrom": SRC.name, "counts": {"products": len(products), "variants": sum(len(p["variants"]) for p in products)},
        "categories": list(cats.values()), "brands": sorted(brands.values(), key=lambda b: -b["count"]),
        "products": products, "imageFiles": files,
    }
    (ROOT / "data/private").mkdir(parents=True, exist_ok=True)
    (ROOT / "data/catalog.json").write_text(json.dumps(out, ensure_ascii=False))
    (ROOT / "data/private/supplier.json").write_text(json.dumps(private, ensure_ascii=False, indent=0))
    (ROOT / "data/audit.json").write_text(json.dumps(audit, ensure_ascii=False, indent=1))
    # index publics chargés à la demande par le navigateur
    try:
        available = set(json.loads((ROOT / "data/images.json").read_text()))
    except FileNotFoundError:
        available = set()
    pub = ROOT / "public/data"; pub.mkdir(parents=True, exist_ok=True)
    search = [{
        "i": p["id"], "s": p["slug"], "n": p["name"], "b": p["brand"] or "", "c": " ".join(p["categoryPath"]),
        "sp": " ".join(p["species"]), "e": " ".join(v["ean"] for v in p["variants"] if v["ean"]),
        "k": " ".join(v["sku"] for v in p["variants"]), "l": " ".join(v["label"] for v in p["variants"])[:300],
        "img": p["image"] if p["image"] in available else None, "p": p["priceMin"], "pm": p["priceMax"], "v": p["isVet"],
    } for p in products]
    (pub / "search.json").write_text(json.dumps(search, ensure_ascii=False, separators=(",", ":")))
    vindex = {}
    for p in products:
        for v in p["variants"]:
            img = v["image"] if v["image"] in available else (p["image"] if p["image"] in available else None)
            w = v["qty"]["value"] if v.get("qty") and v["qty"]["unit"] == "g" else None
            vindex[v["sku"]] = {"s": p["slug"], "n": p["name"], "l": v["label"], "p": v["price"], "i": img, "w": w, "b": p["brand"], "v": p["isVet"]}
    (pub / "variants.json").write_text(json.dumps(vindex, ensure_ascii=False, separators=(",", ":")))
    print("produits", len(products), "variantes", out["counts"]["variants"], "catégories", len(cats), "marques", len(brands), "images", len(files))
    for k, v in audit.items():
        print(f"  audit {k}: {len(v)}")
    return out


if __name__ == "__main__":
    main()
