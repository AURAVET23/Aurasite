#!/usr/bin/env python3
"""Normalise les bases produits AURA (xlsx) en JSON pour le site et pour l'import Supabase.

Entrées :
  data/source/AURA_Base_Produits_COMPLETE.xlsx   base 1 (fiches AURA-0001…)
  data/source/AURA_Base2_*.xlsx                  base 2 (fiches AURA-N0001…), facultative ; un seul fichier
                                                 (son nom complet n'est pas écrit ici : il nomme le fournisseur)
Sorties :
  data/catalog.json                      -> données publiques (site)
  data/private/supplier.json             -> données fournisseurs (jamais publiées)
  data/private/base2_non_integre.json    -> variantes de la base 2 écartées (doublons), avec leurs données fournisseur
  data/audit.json                        -> anomalies détectées (aucune donnée fournisseur)

Règles : aucune donnée inventée. Les poids, âges, tailles ne sont déduits que
lorsqu'ils figurent explicitement dans le nom du produit ou de la variante.

Fusion de la base 2 (voir integrate_base2) :
  * la base 1 est d'abord construite exactement comme avant : ses SKU, ses slugs et ses fiches
    scindées croquettes / humide sont figés ;
  * une fiche « complément » (colonne « À fusionner avec (base 1) ») ajoute ses variantes à la fiche
    indiquée, numérotées À LA SUITE du plus grand numéro de la fiche d'origine (partie « H » comprise) ;
  * une fiche nouvelle garde son identifiant AURA-N… ; ses SKU en dérivent ;
  * une variante déjà présente (même code-barres, même référence fournisseur) n'est pas dupliquée ;
  * un garde-fou compare le résultat au catalogue précédent : aucun SKU ni aucune adresse de fiche
    ne peut changer ou disparaître sans l'option --force.
"""
import argparse, json, re, sys, unicodedata, warnings
from collections import Counter, defaultdict, OrderedDict
from pathlib import Path
import openpyxl

warnings.filterwarnings("ignore")
ROOT = Path(__file__).resolve().parent.parent
# Photos que la base ne référence pas mais que la fiche du fournisseur affiche : relevées format par format et
# contrôlées à l'œil (data/photos_complement.json : SKU -> fichier ; les adresses d'origine restent dans data/private).
PHOTO_COMPLEMENT = json.loads((ROOT / "data/photos_complement.json").read_text()) if (ROOT / "data/photos_complement.json").exists() else {}
# Classe d'expédition des articles sans poids connu (proposition à valider par le propriétaire) : voir le fichier.
SHIPPING = json.loads((ROOT / "data/shipping-classes.json").read_text())
# Corrections établies par une preuve présente dans le projet (marques, indicateur vétérinaire) : voir le fichier.
CORRECTIONS = json.loads((ROOT / "data/corrections.json").read_text())
LABEL_FIXES = json.loads((ROOT / "data/label-fixes.json").read_text())
ALNUM = "A-Za-zÀ-ÿ0-9"


def corriger_fiches(products):
    """Corrections de data/corrections.json qui portent sur une fiche déjà construite : nom, filtres, prix au kilo.
    Rejouable ; appelée ici et par add_items.py. L'adresse de la fiche et ses SKU ne changent pas."""
    by_id = {p["id"]: p for p in products}
    for pid, name in CORRECTIONS["noms"].items():
        p = by_id[pid]
        p["name"] = name
        for v in p["variants"]:
            v["alt"] = f"{name} – {v['label']}"
        p["alt"] = next(v["alt"] for v in p["variants"] if v["image"] == p["image"])
    for pid, attrs in CORRECTIONS["attributs"].items():
        by_id[pid]["attrs"].update(attrs)
    for p in products:
        for v in p["variants"]:
            if v["sku"] in CORRECTIONS["sans_prix_unitaire"]:
                v.pop("unitPrice", None)


def fix_label(label):
    """Fautes de frappe sûres et espaces manquants (data/label-fixes.json). Même règle que dans la base."""
    for wrong, right in LABEL_FIXES["mots"].items():
        label = re.sub(rf"(^|[^{ALNUM}]){re.escape(wrong)}(?![{ALNUM}])", lambda m: m.group(1) + right, label)
    for pattern, repl in LABEL_FIXES["collages"]:
        label = re.sub(pattern, repl, label)
    return re.sub(r"\s+", " ", label).strip()
SUPPLIER_LINE = re.compile(r"^\s*(Référence fournisseur|EAN)\s*:", re.I)
SUPPLIER_TAIL = re.compile(r"\s*—\s*Réf\.\s*\S+(\s*—\s*EAN\s*\d+)?|\s*—\s*EAN\s*\d+")


def scrub_supplier(blocks):
    """Retire des descriptions publiques les références d'achat et codes-barres recopiés du fournisseur."""
    out = []
    for b in blocks:
        b = dict(b)
        if b["type"] == "ul":
            items = [re.sub(r"\s+indiquée? par le fournisseur", "", SUPPLIER_TAIL.sub("", it)).strip() for it in b["items"] if not SUPPLIER_LINE.match(it)]
            if not items:
                # liste vidée : son intertitre (« Caractéristiques ») part avec elle
                if out and (out[-1]["type"] == "h" or out[-1].get("text", "").rstrip().endswith(":")):
                    out.pop()
                continue
            b["items"] = items
        else:
            if SUPPLIER_LINE.match(b.get("text", "")):
                continue
            b["text"] = SUPPLIER_TAIL.sub("", b["text"]).strip()
        out.append(b)
    return out


def ship_class(p):
    """« standard » : petit colis ordinaire ; « bulky » : exception dans un rayon standard ; None : frais à confirmer."""
    if p["slug"] in SHIPPING["fiches_encombrantes"]:
        return "bulky"
    if p["slug"] in SHIPPING["fiches_standard"] or p["category"] in SHIPPING["rayons_standard"]:
        return "standard"
    return None
SRC = ROOT / "data/source/AURA_Base_Produits_COMPLETE.xlsx"
SRC2_GLOB = "AURA_Base2_*.xlsx"   # base 2 : le nom exact du fichier reste hors du dépôt public
PLACEHOLDER = "aura-photo-a-venir.png"
# Espèces reconnues dans la colonne « Animal » (le singulier est cherché dans le texte : « Oiseaux », « Rongeurs »).
SPECIES = ("chien", "chat", "oiseau", "rongeur")
# Aliments humides que leur libellé ne permet pas de reconnaître (« 195 g »), vérifiés un par un sur la photo
# du fournisseur. Clé : code-barres. Sert uniquement à ranger une variante ajoutée du bon côté d'une fiche
# déjà scindée croquettes / humide.
WET_CHECKED = {"9003579029633": "boîte « Loaf » 195 g (Royal Canin Mini Adult)"}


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
    # « 4 x 405 g + 1 gratuite » : le lot contient plus que ce qui est écrit, on ne devine pas son poids
    if re.search(r"\+\s*\d+\s*(?:bo[iî]tes?|pi[eè]ces?|pcs?|sachets?)?\s*gratuit", t):
        return None
    m = re.search(rf"(\d+)\s*[x×]\s*{NUM}\s*(kg|gr|g|ml|cl|lt|l)\b", t)
    if m:
        n = int(m.group(1)); q = float(m.group(2).replace(",", ".")); u, k = UNIT[m.group(3)]
        return round(n * q * k), u, n
    # Sac bonus écrit en entier : « 12,5 kg + 2,5 kg gratuit » : le client reçoit la somme des deux.
    m = re.search(rf"{NUM}\s*kg\s*\+\s*{NUM}\s*kg\s*gratuit", t)
    if m:
        return round((float(m.group(1).replace(",", ".")) + float(m.group(2).replace(",", "."))) * 1000), "g", 1
    # Sac bonus : « 10+2 kg », « 15 +3 kg ». Avec une espace après le « + », c'est une tranche d'âge
    # (« Sterilized 7+ 1,5 kg », « Mini Adult 8+ 2 kg ») : le poids est alors le seul nombre suivi d'une unité.
    m = re.search(rf"{NUM}\s*\+{NUM}\s*(kg|g)\b", t)
    if m:
        u, k = UNIT[m.group(3)]
        return round((float(m.group(1).replace(",", ".")) + float(m.group(2).replace(",", "."))) * k), u, 1
    # Un nombre précédé de « / » (« 3mm/56cm/ 40 kg » : poids du chien) ou d'un tiret de plage collé à un
    # chiffre (« 4-7 kg ») n'est pas un poids de produit. Un tiret de séparation (« au lapin -80 g ») en est un.
    ms = re.findall(rf"(?<![\d/~])(?<!/ )(?<!\d-){NUM}\s*(kg|gr|g|ml|cl|lt|l)\b(?!\s*[-–/])", t)
    if len(ms) == 1:
        q = float(ms[0][0].replace(",", ".")); u, k = UNIT[ms[0][1]]
        return round(q * k), u, 1
    return None


# Garde-fou exécuté à chaque génération : cas réels du fichier qui ont déjà été mal lus.
for _label, _grams in [("10+2 kg", 12000), ("15 +3 kg", 18000), ("Sterilized 7+ 1,5 kg", 1500), ("8+ 2 kg", 2000),
                       ("12x 85 g", 1020), ("Crunchy Rolls 85 g", 85), ("Sac 10 kg", 10000),
                       # base 2 : poids du chien, plages, tiret de séparation, lot avec unité gratuite
                       ("3mm/56cm/ 40 kg", None), ("Ultra Plus Noir 4mm/63cm/ 70 kg", None), ("Collier 3mm/50cm/50 kg", None),
                       ("Size 0 Gris 58-76cm, 14-25 kg", None), ("10-20 kg", None), ("Universel 2in 1- 250 ml", 250),
                       ("Lamelles de lapin -80 g", 80), ("Os noué avec poulet (2p)11cm-70 g", 70),
                       ("Migliorcane 4 x 405 g + 1 Gratuite", None), ("Sac à dos pour chiens jusqu'à 12 kg- gris", None)]:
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


# La boutique et la clinique sont deux maisons distinctes (décision du propriétaire, 03/12/2026) : aucune fiche
# publiée ne nomme la clinique. Les bases Excel d'origine la citent encore ; ces mentions sont neutralisées ici.
SANS_CLINIQUE = (
    (re.compile(r"retrait à AURA Clinique Vétérinaire Hammamet", re.I), "retrait à la clinique vétérinaire AURA"),
    (re.compile(r"Disponible à la clinique, nos vétérinaires vous(?:…| indiquent s'il est adapté à votre animal et à quelle dose\.)"),
     "Demandez à votre vétérinaire s'il est adapté à votre animal et à quelle dose."),
    (re.compile(r"Conseil personnalisé à la clinique\."), "À utiliser sur le conseil de votre vétérinaire."),
)
TAGS_CLINIQUE = {"Vendu par Aura Clinique Vétérinaire"}


def sans_clinique(o):
    """Parcourt une fiche (textes, listes, blocs) et retire toute mention de la clinique."""
    if isinstance(o, str):
        for motif, neutre in SANS_CLINIQUE:
            o = motif.sub(neutre, o)
        return o
    if isinstance(o, list):
        return [sans_clinique(x) for x in o if not (isinstance(x, str) and x in TAGS_CLINIQUE)]
    if isinstance(o, dict):
        return {k: sans_clinique(v) for k, v in o.items()}
    return o


def parse_description(text):
    """Découpe la description en blocs (paragraphes, titres, listes) et extrait les mentions techniques."""
    blocks, choices, fmt = [], None, None
    lines = [l.strip() for l in (text or "").replace("\r", "").split("\n")]
    lines = [l for l in lines if l]
    cur_list = None
    for i, l in enumerate(lines):
        if l.startswith("Disponibilité :") or l.startswith("Gamme vétérinaire :"):
            continue  # rendu par le site (statut de disponibilité), pas dans le texte
        if re.fullmatch(r"Livraison en Tunisie et retrait à (?:AURA Clinique Vétérinaire )?Hammamet\.?", l):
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


def is_wet(label):
    return bool(re.search(WET_RX, _ascii(label)))


def is_dry(label):
    return not is_wet(label) and bool(re.search(DRY_RX, _ascii(label)))


def split_dry_wet(products, audit, slugs):
    """Cahier des charges §7 : ne pas regrouper des formulations différentes.
    Une fiche d'alimentation qui mêle croquettes et aliment humide est scindée en deux fiches ;
    les variantes gardent leur SKU, la fiche « croquettes » garde l'identifiant et l'URL d'origine.
    Une fiche déjà rangée dans une rubrique « Pâtées » n'est jamais scindée : tout y est humide par définition,
    même quand un libellé (« Poulet 405 g ») ressemble à un poids de sac de croquettes."""
    out = []
    for p in products:
        if "alimentation" not in p["category"] or p["category"].endswith("/patees"):
            out.append(p); continue
        wet = [v for v in p["variants"] if is_wet(v["label"])]
        dry = [v for v in p["variants"] if is_dry(v["label"])]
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
        wet_slug = slugify(wet_name)
        if wet_slug in slugs:  # adresse déjà prise : on la distingue par l'identifiant, sans toucher à l'existante
            wet_slug = f"{wet_slug}-{p['id'].lower()}h"
        slugs.add(wet_slug)
        out.append(part(dry, dry_name, p["id"], p["slug"], p["category"], p["categoryPath"]))
        out.append(part(wet, wet_name, p["id"] + "H", wet_slug, wet_cat, wet_path))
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


def gtin_key(ean):
    """Clé de comparaison d'un code-barres : un UPC à 12 chiffres et le même code écrit en EAN-13
    avec un zéro devant désignent le même article."""
    return ean.lstrip("0") if ean else None


def build_variant(sku, pid, v, name, alone, food, audit, private, extra=None):
    """Une ligne de la feuille « Variantes » -> variante publique + ligne fournisseur privée.
    `alone` : la fiche source n'a qu'une variante (le poids peut alors être lu dans le nom du produit)."""
    exact, rounded = price_millimes(v["Prix public conseillé (TND)"])
    if exact != rounded:
        audit["prix_arrondi"].append({"sku": sku, "source": exact / 1000, "affiche": rounded / 1000})
    ean = v["EAN"]
    if not ean:
        audit["ean_manquant"].append({"sku": sku, "produit": name, "variante": v["Variante"]})
    elif not ean_valid(ean):
        audit["ean_invalide"].append({"sku": sku, "ean": ean, "produit": name, "variante": v["Variante"]})
    photo = v["Photo (fichier)"]
    if not photo or photo == PLACEHOLDER:  # photo absente de la base : on prend celle retrouvée chez le fournisseur
        photo = PHOTO_COMPLEMENT.get(sku) or PLACEHOLDER
    has_photo = photo != PLACEHOLDER
    if not has_photo:
        audit["photo_manquante"].append({"sku": sku, "produit": name, "variante": v["Variante"]})
    elif (v["Qualité photo"] or "").startswith("Basse"):
        audit["photo_basse_resolution"].append({"sku": sku, "fichier": photo})
    label = fix_label(re.sub(r"\s+", " ", v["Variante"] or "Format unique").strip())
    qty = parse_quantity(label) or (parse_quantity(name) if alone else None)
    color = next((c for c in COLORS if re.search(rf"\b{c}\b", label.lower())), None)
    var = {
        "sku": sku, "label": label, "ean": ean if ean and ean_valid(ean) else None,
        "price": rounded, "image": photo if has_photo else None,
        "alt": fix_label(v["Texte alternatif (alt)"]) if v["Texte alternatif (alt)"] else v["Texte alternatif (alt)"],
    }
    if qty:
        var["qty"] = {"value": qty[0], "unit": qty[1], "count": qty[2]}
        if food and qty[0] >= 50:
            var["unitPrice"] = round(rounded * 1000 / qty[0])  # millimes par kg ou par litre
    if color:
        var["color"] = COLORS[color]
    if (v["Fiabilité rapprochement"] or "").startswith("À vérifier"):
        audit["rapprochement_a_verifier"].append({"sku": sku, "produit": name, "variante": label})
    row = {
        "sku": sku, "product_id": pid, "supplier": v["Fournisseur"], "supplier_ref": v["Réf. fournisseur"],
        "supplier_product_id": v["ID fournisseur"], "supplier_label": v["Désignation fournisseur"],
        "supplier_url": v["Lien fiche fournisseur"], "pack_size": v["PCB (colisage)"],
        "match_quality": v["Fiabilité rapprochement"], "photo_quality": v["Qualité photo"],
        "photo_source_url": v["Source de la photo (URL)"], "price_source": exact / 1000, "ean_source": ean,
    }
    if extra:
        row.update(extra)
    private.append(row)
    return var


def is_food(category):
    return any(k in category for k in ("Alimentation", "Friandises", "Litières"))


def register(p, cats, brands):
    """Inscrit la rubrique (et ses parents) et la marque d'une ligne « Produits », dans l'ordre de lecture :
    cet ordre fixe la position des rubriques, les nouvelles se placent donc après les anciennes."""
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
    return path, cslugs, brand, bslug


def species_of(p, audit):
    animal = (p["Animal"] or "").lower()
    species = [s for s in SPECIES if s in animal]
    if not species:
        audit["espece_inconnue"].append({"produit": p["ID produit"], "animal": p["Animal"]})
    return species


def build_product(p, rows, cats, brands, slugs, audit, private, extra=None):
    """Une ligne « Produits » et ses lignes « Variantes » -> fiche complète (SKU numérotés à partir de 01)."""
    pid = p["ID produit"]
    name = re.sub(r"\s+", " ", p["Nom du produit"]).strip()
    slug = slugify(name)
    if slug in slugs:
        slug = f"{slug}-{pid.lower()}"
    slugs.add(slug)
    path, cslugs, brand, bslug = register(p, cats, brands)
    species = species_of(p, audit)
    is_vet = p["Gamme vétérinaire (vendu par Aura Clinique)"].upper() == "OUI"
    blocks, choices, fmt = parse_description(p["Description complète"])
    low = name.lower()
    life = [k for k, rx in LIFE if re.search(rx, low)]
    dogsize = [k for k, rx in DOGSIZE if re.search(rx, low)] if "chien" in species and "alimentation" in p["Catégorie"].lower() else []
    sterilised = bool(re.search(r"st[eé]rilis", low))
    food = is_food(p["Catégorie"])

    variants = [build_variant(f"{pid}-{i:02d}", pid, v, name, len(rows) == 1, food, audit, private, extra)
                for i, v in enumerate(rows, 1)]

    main_img = p["Photo principale (fichier)"]
    if not main_img or main_img == PLACEHOLDER:
        main_img = next((x["image"] for x in variants if x["image"]), None)
    gallery = []
    for x in ([main_img] if main_img else []) + [x["image"] for x in variants if x["image"]]:
        if x and x not in gallery:
            gallery.append(x)
    prices = [x["price"] for x in variants]
    return {
        "id": pid, "slug": slug, "name": name, "brand": None if brand == "Générique" else brand, "brandSlug": bslug,
        "species": species, "category": "/".join(cslugs), "categoryPath": path, "isVet": is_vet,
        "optionLabel": p["Option de variante"], "priceMin": min(prices), "priceMax": max(prices),
        "metaDescription": p["Meta description (SEO)"], "blocks": blocks, "choices": choices, "format": fmt,
        "tags": sorted({t.strip() for t in (p["Mots-clés / tags"] or "").split(",") if t.strip()}),
        "image": main_img, "alt": p["Texte alternatif photo principale"], "gallery": gallery,
        "guides": [g.strip() for g in (p["Visuel guide associé"] or "").split(",") if g.strip()],
        "attrs": {"lifeStage": life, "dogSize": dogsize, "sterilised": sterilised},
        "variants": variants,
    }


def sku_number(sku):
    return int(sku.rsplit("-", 1)[1])


def integrate_base2(src2, products, cats, brands, slugs, audit, private):
    """Ajoute la base 2 au catalogue de la base 1 déjà construit (et déjà scindé croquettes / humide).

    `products` est modifié sur place pour les fiches complétées ; les fiches nouvelles sont renvoyées
    à part, pour être scindées puis ajoutées à la suite. Rien de ce qui existe n'est renuméroté."""
    wb = openpyxl.load_workbook(src2, data_only=True)
    P, V = sheet(wb, "Produits"), sheet(wb, "Variantes")
    rows_of = defaultdict(list)
    for v in V:
        rows_of[v["ID produit"]].append(v)

    # Photos : le site sert « <nom sans extension>.webp ». Deux fichiers qui ne diffèrent que par l'extension
    # (« x.png » en base 1, « x.jpg » en base 2) afficheraient donc la même image. La photo de la base 2 reçoit
    # alors un nom public distinct (« x-jpg.jpg ») ; les noms déjà en ligne ne changent pas.
    stem = lambda name: name.rsplit(".", 1)[0]
    taken = {}
    for q in products:
        for name in q["gallery"] + [v["image"] for v in q["variants"] if v["image"]]:
            taken.setdefault(stem(name), name)
    renamed = {}
    for v in V:
        name = v["Photo (fichier)"]
        if not name or name == PLACEHOLDER or name in renamed:
            continue
        if taken.setdefault(stem(name), name) != name:
            ext = name.rsplit(".", 1)[1].lower()
            new = f"{stem(name)}-{ext}.{ext}"
            if taken.setdefault(stem(new), new) != new:
                sys.exit(f"build_catalog: ERREUR — nom de photo impossible à départager : {name}")
            renamed[name] = new
    for row in V:
        if row["Photo (fichier)"] in renamed:
            audit["base2_photo_renommee"].append({"base2": row["ID produit"], "variante": row["Variante"], "fichier_excel": row["Photo (fichier)"],
                                                  "fichier_site": renamed[row["Photo (fichier)"]], "deja_pris_par": taken[stem(row["Photo (fichier)"])]})
            row["Photo (fichier)"] = renamed[row["Photo (fichier)"]]
    for row in P:
        row["Photo principale (fichier)"] = renamed.get(row["Photo principale (fichier)"], row["Photo principale (fichier)"])

    by_id = {p["id"]: p for p in products}
    origin_of = {}        # SKU -> identifiant de la fiche d'origine (sans le « H » des fiches scindées)
    for p in products:
        for v in p["variants"]:
            origin_of[v["sku"]] = p["id"].removesuffix("H")
    # Index des articles déjà connus : code-barres d'origine (même invalide) et référence fournisseur.
    by_gtin, by_ref = {}, {}
    def index_row(r):
        if r.get("ean_source"):
            by_gtin.setdefault(gtin_key(r["ean_source"]), r["sku"])
        if r.get("supplier_ref"):
            by_ref.setdefault((r["supplier"], r["supplier_ref"].upper()), r["sku"])
    for r in private:
        index_row(r)

    skipped, new_products, touched = [], [], OrderedDict()

    def duplicate_of(v, origin):
        """SKU déjà présent pour cet article, et motif ; None si l'article est inconnu."""
        sku = by_gtin.get(gtin_key(v["EAN"])) if v["EAN"] else None
        if sku:
            same = origin_of[sku] == origin
            return sku, "même code-barres, " + ("déjà dans cette fiche" if same else f"déjà vendu dans la fiche {origin_of[sku]}")
        sku = by_ref.get((v["Fournisseur"], v["Réf. fournisseur"].upper())) if v["Réf. fournisseur"] else None
        if sku:
            same = origin_of[sku] == origin
            return sku, "même référence fournisseur, " + ("déjà dans cette fiche" if same else f"déjà vendue dans la fiche {origin_of[sku]}")
        return None

    def skip(pid2, v, origin, sku, why):
        audit["base2_doublon_non_integre"].append({
            "base2": pid2, "fiche": origin, "variante": v["Variante"], "ean": v["EAN"],
            "prix_base2": float(v["Prix public conseillé (TND)"]), "sku_existant": sku, "motif": why})
        skipped.append({"base2_id": pid2, "fiche": origin, "sku_existant": sku, "motif": why, **v})

    for p in P:
        pid2 = p["ID produit"]
        rows = rows_of[pid2]
        extra = {"base": 2, "base2_id": pid2}
        fusion = p["À fusionner avec (base 1)"]
        m = re.match(r"(AURA-\d+)\b", fusion or "")
        target = by_id.get(m.group(1)) if m else None
        if fusion and not target:
            # cible introuvable : la fiche est publiée comme une fiche nouvelle, et signalée
            audit["base2_fusion_cible_introuvable"].append({"base2": pid2, "produit": p["Nom du produit"], "indication": fusion})

        if not target:  # ---------------------------------------------------------- fiche nouvelle
            keep = []
            for v in rows:
                dup = duplicate_of(v, pid2)
                if dup:
                    skip(pid2, v, pid2, *dup)
                else:
                    keep.append(v)
                    # un même article répété dans la base 2 elle-même n'est repris qu'une fois
                    sku = f"{pid2}-{len(keep):02d}"   # numéro que build_product donnera à cette ligne
                    origin_of[sku] = pid2
                    if v["EAN"]: by_gtin.setdefault(gtin_key(v["EAN"]), sku)
                    if v["Réf. fournisseur"]: by_ref.setdefault((v["Fournisseur"], v["Réf. fournisseur"].upper()), sku)
            if not keep:
                audit["base2_fiche_sans_variante"].append({"base2": pid2, "produit": p["Nom du produit"]})
                continue
            new_products.append(build_product(p, keep, cats, brands, slugs, audit, private, extra))
            continue

        # ------------------------------------------------------------------ fiche complément
        origin = target["id"]
        wet_part = by_id.get(origin + "H")
        parts = [x for x in (target, wet_part) if x]
        # une fiche complément décrit le même produit : on vérifie qu'elle ne contredit pas la fiche d'origine
        for key, mine, theirs in (
            ("marque", target["brand"] or "Générique", p["Marque"]),
            ("animal", target["species"], [s for s in SPECIES if s in (p["Animal"] or "").lower()]),
            ("categorie", target["categoryPath"], [s.strip() for s in p["Catégorie"].split(">")]),
            ("gamme_veterinaire", target["isVet"], p["Gamme vétérinaire (vendu par Aura Clinique)"].upper() == "OUI"),
        ):
            if mine != theirs:
                audit["base2_complement_divergent"].append({"base2": pid2, "fiche": origin, "champ": key, "base1": mine, "base2_valeur": theirs})
        n = max(sku_number(v["sku"]) for x in parts for v in x["variants"])
        food = is_food(" > ".join(target["categoryPath"]))
        added = []
        for v in rows:
            dup = duplicate_of(v, origin)
            if dup:
                skip(pid2, v, origin, *dup); continue
            n += 1
            sku = f"{origin}-{n:02d}"
            # poids lu dans le libellé seulement : le nom de la fiche décrit la variante d'origine, pas celle-ci
            var = build_variant(sku, origin, v, target["name"], False, food, audit, private, extra)
            index_row(private[-1])
            origin_of[sku] = origin
            wet = is_wet(var["label"]) or v["EAN"] in WET_CHECKED
            dest = wet_part if wet_part and wet else target
            if wet_part and v["EAN"] in WET_CHECKED and not is_wet(var["label"]):
                audit["base2_humide_verifie_sur_photo"].append({"sku": sku, "fiche": dest["id"], "variante": var["label"], "constat": WET_CHECKED[v["EAN"]]})
            elif wet_part and not wet and not is_dry(var["label"]):
                audit["base2_sec_ou_humide_indetermine"].append({"sku": sku, "fiche": dest["id"], "variante": var["label"]})
            dest["variants"].append(var)
            added.append({"sku": sku, "fiche": dest["id"]})
            touched[dest["id"]] = dest
        if not target["optionLabel"] and p["Option de variante"]:
            for x in parts:
                x["optionLabel"] = p["Option de variante"]
        audit["base2_fusion"].append({"base2": pid2, "fiche": origin, "variantes_ajoutees": [a["sku"] for a in added],
                                      "fiches": sorted({a["fiche"] for a in added})})

    # Fiches complétées : prix, galerie et liste des choix recalculés ; l'image principale ne change pas.
    for q in touched.values():
        vs = q["variants"]
        q["priceMin"], q["priceMax"] = min(v["price"] for v in vs), max(v["price"] for v in vs)
        for img in [v["image"] for v in vs if v["image"]]:
            if img not in q["gallery"]:
                q["gallery"].append(img)
        if not q["image"] and q["gallery"]:
            q["image"] = q["gallery"][0]
        if len(vs) > 1:
            q["choices"], q["format"] = " · ".join(v["label"] for v in vs), None
        labels = Counter(v["label"].lower() for v in vs)
        for v in vs:
            if labels[v["label"].lower()] > 1:
                audit["libelle_en_double"].append({"sku": v["sku"], "fiche": q["id"], "produit": q["name"], "variante": v["label"], "prix": v["price"] / 1000})
        if len(vs) > 1:
            for v in vs:
                if v["label"] == "Format unique":
                    audit["libelle_format_unique_a_preciser"].append({"sku": v["sku"], "fiche": q["id"], "produit": q["name"], "nb_variantes": len(vs)})
        # une fiche de la base 1 n'est jamais scindée après coup (ses SKU changeraient de fiche) : on signale seulement
        if "alimentation" in q["category"] and not q["category"].endswith("/patees") and not q["id"].endswith("H") and q["id"] + "H" not in by_id:
            wet = [v for v in vs if is_wet(v["label"])]; dry = [v for v in vs if is_dry(v["label"])]
            if wet and dry and len(wet) + len(dry) == len(vs):
                audit["base2_melange_sec_humide_non_scinde"].append({"fiche": q["id"], "produit": q["name"], "variantes_humides": [v["sku"] for v in wet]})

    (ROOT / "data/private").mkdir(parents=True, exist_ok=True)
    (ROOT / "data/private/base2_non_integre.json").write_text(json.dumps(skipped, ensure_ascii=False, indent=1))
    return new_products, {"fiches": len(P), "variantes": len(V), "fiches_nouvelles": len(new_products),
                          "fiches_completees": len(audit["base2_fusion"]), "variantes_ecartees": len(skipped)}


def stability_issues(previous, products):
    """Garde-fou : ce qui est déjà en ligne (SKU dans les paniers et la base, adresses des fiches) ne bouge pas.
    Le prix n'est pas contrôlé ici : il peut légitimement suivre le tarif du fournisseur (voir check_stability.py)."""
    now_v = {v["sku"]: (p["id"], v) for p in products for v in p["variants"]}
    now_p = {p["id"]: p for p in products}
    out = []
    for p in previous["products"]:
        q = now_p.get(p["id"])
        if not q:
            out.append(f"fiche {p['id']} disparue ({p['slug']})")
        elif q["slug"] != p["slug"]:
            out.append(f"fiche {p['id']} : adresse {p['slug']} -> {q['slug']}")
        for v in p["variants"]:
            pid, w = now_v.get(v["sku"], (None, None))
            if not w:
                out.append(f"SKU {v['sku']} disparu ({p['name']} — {v['label']})")
            elif pid != p["id"]:
                out.append(f"SKU {v['sku']} : fiche {p['id']} -> {pid}")
            elif w["label"] != v["label"] or w["ean"] != v["ean"]:
                out.append(f"SKU {v['sku']} : « {v['label']} » / {v['ean']} -> « {w['label']} » / {w['ean']}")
    return out


def write_public(products):
    """Index publics chargés à la demande par le navigateur (recherche, panier)."""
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
            # Sans poids connu mais rangé « colis ordinaire » : les frais se calculent quand même (l'article compte pour 0 g).
            if w is None and p.get("shipClass") == "standard":
                vindex[v["sku"]]["st"] = True
            # Format sans photo à lui, dans une fiche à plusieurs formats : le panier montre la photo de la fiche et le dit.
            if img and v["image"] not in available and len(p["variants"]) > 1:
                vindex[v["sku"]]["o"] = True
    (pub / "variants.json").write_text(json.dumps(vindex, ensure_ascii=False, separators=(",", ":")))


def main():
    ap = argparse.ArgumentParser(description="Génère le catalogue AURA PET SHOP à partir des fichiers Excel.")
    ap.add_argument("--force", action="store_true",
                    help="écrire le catalogue même si un SKU ou une adresse de fiche déjà publiés change ou disparaît")
    args = ap.parse_args()

    wb = openpyxl.load_workbook(SRC, data_only=True)
    P, V = sheet(wb, "Produits"), sheet(wb, "Variantes")
    vp = defaultdict(list)
    for v in V:
        vp[v["ID produit"]].append(v)

    audit = defaultdict(list)
    cats, brands = OrderedDict(), OrderedDict()
    private, slugs = [], set()

    # 1. Base 1, exactement comme avant l'arrivée de la base 2 (numérotation et adresses figées).
    products = [build_product(p, vp[p["ID produit"]], cats, brands, slugs, audit, private) for p in P]
    products = split_dry_wet(products, audit, slugs)
    base1 = {"fiches": len(products), "variantes": sum(len(p["variants"]) for p in products)}

    # 2. Base 2 : compléments ajoutés aux fiches existantes, fiches nouvelles à la suite.
    sources, base2 = [SRC.name], None
    found = sorted(SRC.parent.glob(SRC2_GLOB))
    if len(found) > 1:
        sys.exit(f"build_catalog: ERREUR — plusieurs fichiers {SRC2_GLOB} dans data/source/ : un seul attendu")
    if found:
        cats1 = set(cats)
        new_products, base2 = integrate_base2(found[0], products, cats, brands, slugs, audit, private)
        products += split_dry_wet(new_products, audit, slugs)
        sources.append("base 2 (compléments et nouveautés)")
    else:
        print(f"ATTENTION : aucun fichier {SRC2_GLOB} dans data/source/, catalogue construit avec la base 1 seule")

    print("fiches à deux axes couleur × taille :", add_axes(products))
    # corrections prouvées (data/corrections.json) et nettoyage des descriptions, avant de recompter les marques
    known = {p_["id"] for p_ in products}
    for pid in list(CORRECTIONS["marques"]) + CORRECTIONS["gamme_veterinaire"]:
        if pid not in known:
            sys.exit(f"corrections.json : fiche inconnue {pid}")
    for p_ in products:
        fixed = CORRECTIONS["marques"].get(p_["id"])
        if fixed and not p_["brand"]:
            p_["brand"], p_["brandSlug"] = fixed, slugify(fixed)
            brands.setdefault(p_["brandSlug"], {"slug": p_["brandSlug"], "name": fixed, "count": 0, "generic": False})
        if p_["id"] in CORRECTIONS["gamme_veterinaire"]:
            p_["isVet"] = True
        # filtre « Chat stérilisé » : une fiche pour chat qui vend au moins un format « Sterilised » y figure
        if p_["category"].startswith("chat/") and any(re.search(r"st[eé]rili[sz]", v_["label"], re.I) for v_ in p_["variants"]):
            p_["attrs"]["sterilised"] = True
        if p_.get("choices"):
            # la liste « choix » recopie les libellés : elle reçoit les mêmes corrections qu'eux
            p_["choices"] = " · ".join(fix_label(x) for x in p_["choices"].split(" · "))
        p_["blocks"] = scrub_supplier(p_["blocks"])
        public_text = json.dumps(p_["blocks"], ensure_ascii=False) + " " + (p_.get("metaDescription") or "")
        if re.search(r"fournisseur|\bRéf\.\s*[A-Z]{1,3}\d", public_text, re.I):
            sys.exit(f"{p_['id']} : une mention du fournisseur reste dans un texte public")
    # compteurs des rubriques et des marques recalculés après scission et fusion
    for c_ in cats.values(): c_["count"] = 0
    for b_ in brands.values(): b_["count"] = 0
    for p_ in products:
        parts = p_["category"].split("/")
        for d in range(len(parts)):
            key = "/".join(parts[: d + 1])
            cats.setdefault(key, {"path": key, "slug": parts[d], "name": p_["categoryPath"][d], "parent": "/".join(parts[:d]) or None, "depth": d, "count": 0})
            cats[key]["count"] += 1
        brands[p_["brandSlug"]]["count"] += 1
    if base2:
        for key, c_ in cats.items():
            if key not in cats1:
                audit["base2_rubrique_nouvelle"].append({"path": key, "nom": " > ".join(x["name"] for k, x in cats.items() if key == k or key.startswith(k + "/")), "fiches": c_["count"]})

    # contrôles globaux : un code-barres ne désigne qu'un article (12 chiffres et 13 chiffres avec zéro initial confondus)
    eans = Counter(gtin_key(x["ean"]) for p in products for x in p["variants"] if x["ean"])
    for e, n in eans.items():
        if n > 1:
            audit["ean_doublon"].append({"ean": e, "n": n})
    for key, n in Counter(p["slug"] for p in products).items():
        if n > 1:
            audit["slug_doublon"].append({"slug": key, "n": n})
    for key, n in Counter(x["sku"] for p in products for x in p["variants"]).items():
        if n > 1:
            audit["sku_doublon"].append({"sku": key, "n": n})
    # Libellés publics qui reprennent la référence ou l'identifiant fournisseur de l'article (« Modèle réf. … ») :
    # ils sont publiés tels que l'Excel les donne ; la liste permet à AURA de décider de les réécrire.
    label_of = {x["sku"]: (p["id"], x["label"]) for p in products for x in p["variants"]}
    for r in private:
        pid, label = label_of[r["sku"]]
        ref, low = (r.get("supplier_ref") or ""), label.lower()
        if (len(ref) >= 4 and ref.lower() in low) or re.search(rf"r[ée]f\. id {re.escape(r.get('supplier_product_id') or '?')}\b", low):
            audit["reference_fournisseur_dans_libelle"].append({"sku": r["sku"], "fiche": pid, "variante": label, "base": r.get("base", 1)})
    # Photos distinctes qui partagent le même nom sans extension : une seule des deux s'affiche (cas hérités de la base 1).
    by_stem = defaultdict(dict)
    for p in products:
        for x in p["variants"]:
            if x["image"]:
                by_stem[x["image"].rsplit(".", 1)[0]].setdefault(x["image"], x["sku"])
    for key, names in by_stem.items():
        if len(names) > 1:
            audit["photo_nom_en_collision"].append({"nom": key, "fichiers": names})
    blocking = [k for k in ("ean_doublon", "slug_doublon", "sku_doublon", "espece_inconnue") if audit.get(k)]
    if blocking:
        sys.exit("build_catalog: ERREUR — " + " ; ".join(f"{k} : {audit[k][:5]}" for k in blocking))
    files = sorted({f for p in products for f in p["gallery"]} | {g for p in products for g in p["guides"]})

    products = [sans_clinique(p) for p in products]
    # Seule exception : le lieu du retrait, que le propriétaire veut nommé « la clinique vétérinaire AURA ».
    reste = [p["id"] for p in products if re.search(r"clini", json.dumps(p, ensure_ascii=False).replace("retrait à la clinique vétérinaire AURA", ""), re.I)]
    if reste:
        sys.exit(f"build_catalog: ERREUR — la clinique est encore citée dans {len(reste)} fiche(s) : {', '.join(reste[:10])}")

    # Articles ajoutés après les deux fichiers Excel (data/ajouts.json)
    import add_items
    add_items.merge(products, cats, brands, files)
    corriger_fiches(products)

    # Friandises : pas de prix au kilo (demande du propriétaire). Il reste sur les croquettes, pâtées et litières.
    for p in products:
        if "friandises" in p["category"]:
            for v in p["variants"]:
                v.pop("unitPrice", None)

    # garde-fou : rien de ce qui est déjà publié ne change (sauf --force)
    try:
        previous = json.loads((ROOT / "data/catalog.json").read_text())
    except FileNotFoundError:
        previous = None
    if previous:
        issues = stability_issues(previous, products)
        if issues:
            print(f"\n{len(issues)} changement(s) sur des SKU ou des adresses déjà publiés :")
            for line in issues[:40]: print("  -", line)
            if not args.force:
                sys.exit("build_catalog: ARRÊT — rien n'a été écrit. Corrigez la source, ou relancez avec --force si le changement est voulu.")
        else:
            n_prev = sum(len(p["variants"]) for p in previous["products"])
            print(f"stabilité : {len(previous['products'])} fiches et {n_prev} SKU du catalogue précédent retrouvés à l'identique (fiche, libellé, code-barres, adresse)")

    out = {
        "generatedFrom": " + ".join(sources), "counts": {"products": len(products), "variants": sum(len(p["variants"]) for p in products)},
        "categories": list(cats.values()), "brands": sorted(brands.values(), key=lambda b: -b["count"]),
        "products": products, "imageFiles": files,
    }
    for p in products:
        cls = ship_class(p)
        if cls:
            p["shipClass"] = cls
        else:
            p.pop("shipClass", None)
    (ROOT / "data/private").mkdir(parents=True, exist_ok=True)
    (ROOT / "data/catalog.json").write_text(json.dumps(out, ensure_ascii=False))
    (ROOT / "data/private/supplier.json").write_text(json.dumps(private, ensure_ascii=False, indent=0))
    (ROOT / "data/audit.json").write_text(json.dumps(audit, ensure_ascii=False, indent=1))
    write_public(products)
    print("base 1 :", base1, "| base 2 :", base2)
    print("produits", len(products), "variantes", out["counts"]["variants"], "catégories", len(cats), "marques", len(brands), "images", len(files))
    for k, v in audit.items():
        print(f"  audit {k}: {len(v)}")
    return out


if __name__ == "__main__":
    main()
