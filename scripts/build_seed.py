#!/usr/bin/env python3
"""Génère supabase/seed/001_catalogue.sql à partir du catalogue normalisé.

Entrées (lecture seule) :
  data/catalog.json            catalogue public (produits, variantes, catégories, marques)
  data/private/supplier.json   données fournisseurs privées (1 ligne par SKU)
Sortie :
  supabase/seed/001_catalogue.sql

Python 3, bibliothèque standard uniquement. Sortie déterministe (même entrée =
même fichier, octet pour octet).

Règles :
  * aucune donnée inventée : ce qui est absent de la source reste NULL
    (meta_title, coût d'achat, poids des articles vendus au volume ou à l'unité…) ;
  * weight_g = qty.value uniquement quand qty.unit = 'g', sinon NULL ;
  * produits créés « published », variantes créées « on_order » (les fiches disent :
    « produit proposé sur commande, sous réserve de disponibilité chez notre fournisseur ») ;
  * upserts idempotents sur les clés naturelles (slug, path, ref, sku, name) ;
  * rejouer le seed réaligne le CONTENU (noms, descriptions, EAN, images) sur la source
    mais ne touche jamais aux champs pilotés par l'admin : price_millimes, status,
    merch_rank, availability, stock_qty, is_active, compare_at_price_millimes, cost_millimes.
    Le prix de la source n'est écrit qu'à la CRÉATION d'une variante : un prix modifié
    dans l'administration n'est donc jamais écrasé (et aucun e-mail « baisse de prix »
    ne part à cause d'un rejeu).
    Option --realign-prices : réécrire aussi les prix des variantes existantes, à réserver
    à un changement de tarif voulu (elle efface les prix saisis dans l'administration).
    L'ancienne option --keep-prices reste acceptée : c'est désormais le comportement normal.

Usage :
  python3 scripts/build_seed.py [--realign-prices] [--output CHEMIN]
"""
import argparse
import json
import re
import sys
from collections import Counter
from decimal import Decimal
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CATALOG = ROOT / "data" / "catalog.json"
SUPPLIER = ROOT / "data" / "private" / "supplier.json"
OUTPUT = ROOT / "supabase" / "seed" / "001_catalogue.sql"

SLUG_RE = re.compile(r"^[a-z0-9]+(-[a-z0-9]+)*$")
EAN_RE = re.compile(r"^[0-9]{8,14}$")
COLOR_RE = re.compile(r"^#[0-9A-Fa-f]{6}$")
SPECIES = {"chien", "chat", "oiseau", "rongeur"}   # mêmes valeurs que la contrainte products_species_check


# --------------------------------------------------------------------------- #
# Littéraux SQL
# --------------------------------------------------------------------------- #
def q(value):
    """Chaîne SQL (standard_conforming_strings = on) : seules les apostrophes sont doublées."""
    if value is None:
        return "NULL"
    text = str(value)
    if "\x00" in text:
        raise ValueError("caractère NUL interdit dans une chaîne SQL")
    return "'" + text.replace("'", "''") + "'"


def qi(value):
    """Entier SQL."""
    if value is None:
        return "NULL"
    if isinstance(value, bool) or not isinstance(value, int):
        raise ValueError(f"entier attendu, reçu {value!r}")
    return str(value)


def qb(value):
    return "true" if value else "false"


def qarr(values):
    """Tableau text[] toujours typé (y compris vide)."""
    if not values:
        return "'{}'::text[]"
    return "array[" + ", ".join(q(v) for v in values) + "]::text[]"


def qjson(value):
    """Littéral jsonb : JSON compact UTF-8, apostrophes doublées."""
    return q(json.dumps(value, ensure_ascii=False, separators=(",", ":"))) + "::jsonb"


def values_block(rows, indent="  "):
    return ",\n".join(indent + "(" + ", ".join(r) + ")" for r in rows)


def chunks(rows, size):
    for i in range(0, len(rows), size):
        yield rows[i:i + size]


def distinct_clause(table_alias, cols):
    """(t.a, t.b) is distinct from (excluded.a, excluded.b) : pas d'écriture si rien ne change."""
    left = ", ".join(f"{table_alias}.{c}" for c in cols)
    right = ", ".join(f"excluded.{c}" for c in cols)
    return f"({left}) is distinct from ({right})"


def set_clause(cols, indent="    "):
    return (",\n" + indent).join(f"{c} = excluded.{c}" for c in cols)


# --------------------------------------------------------------------------- #
# Chargement et contrôles
# --------------------------------------------------------------------------- #
def fail(message):
    sys.exit(f"build_seed: ERREUR — {message}")


def load():
    catalog = json.loads(CATALOG.read_text(encoding="utf-8"))
    # Machine sans les données privées : le catalogue public se génère quand même, sans fichier fournisseurs.
    supplier = json.loads(SUPPLIER.read_text(encoding="utf-8")) if SUPPLIER.exists() else []
    return catalog, supplier


def validate(catalog, supplier):
    """Arrête la génération au premier défaut de la source (plutôt qu'un seed faux)."""
    brands = {b["slug"] for b in catalog["brands"]}
    cats = {c["path"]: c for c in catalog["categories"]}
    products = catalog["products"]

    for b in catalog["brands"]:
        if not SLUG_RE.match(b["slug"]):
            fail(f"slug de marque invalide : {b['slug']!r}")
    if len(brands) != len(catalog["brands"]):
        fail("slugs de marque en double")

    for c in catalog["categories"]:
        parts = c["path"].split("/")
        if not all(SLUG_RE.match(p) for p in parts) or parts[-1] != c["slug"]:
            fail(f"chemin de catégorie invalide : {c['path']!r}")
        if c["depth"] != len(parts) - 1:
            fail(f"profondeur incohérente pour la catégorie {c['path']!r}")
        expected_parent = "/".join(parts[:-1]) or None
        if c["parent"] != expected_parent or (expected_parent and expected_parent not in cats):
            fail(f"parent incohérent pour la catégorie {c['path']!r}")
    if len(cats) != len(catalog["categories"]):
        fail("chemins de catégorie en double")

    for key, label in (("id", "référence"), ("slug", "slug")):
        dup = [k for k, n in Counter(p[key] for p in products).items() if n > 1]
        if dup:
            fail(f"{label} produit en double : {dup[:5]}")

    skus, eans = Counter(), Counter()
    for p in products:
        if not SLUG_RE.match(p["slug"]):
            fail(f"slug produit invalide : {p['slug']!r}")
        if p["brandSlug"] not in brands:
            fail(f"{p['id']} : marque inconnue {p['brandSlug']!r}")
        if p["category"] not in cats:
            fail(f"{p['id']} : catégorie inconnue {p['category']!r}")
        if not set(p["species"]) <= SPECIES:
            fail(f"{p['id']} : espèce inconnue {p['species']!r}")
        if not p["variants"]:
            fail(f"{p['id']} : produit sans variante")
        if p["image"] and p["image"] not in p["gallery"]:
            fail(f"{p['id']} : image principale absente de la galerie")
        for v in p["variants"]:
            skus[v["sku"]] += 1
            # une fiche scindée (identifiant suffixé « H » : aliment humide) garde les SKU de la fiche d'origine
            if not v["sku"].startswith(p["id"].removesuffix("H") + "-"):
                fail(f"{v['sku']} : SKU non rattaché à {p['id']}")
            if isinstance(v["price"], bool) or not isinstance(v["price"], int) or v["price"] <= 0:
                fail(f"{v['sku']} : prix invalide {v['price']!r} (millimes entiers > 0 attendus)")
            if v["ean"] is not None:
                if not EAN_RE.match(v["ean"]):
                    fail(f"{v['sku']} : EAN invalide {v['ean']!r}")
                # un UPC à 12 chiffres et le même code en EAN-13 (zéro devant) sont le même article
                eans[v["ean"].lstrip("0")] += 1
            qty = v.get("qty")
            if qty is not None:
                if qty["unit"] not in ("g", "ml"):
                    fail(f"{v['sku']} : unité inconnue {qty['unit']!r}")
                for k in ("value", "count"):
                    if isinstance(qty[k], bool) or not isinstance(qty[k], int) or qty[k] <= 0:
                        fail(f"{v['sku']} : qty.{k} invalide {qty[k]!r}")
            if v.get("color") is not None and not COLOR_RE.match(v["color"]):
                fail(f"{v['sku']} : couleur invalide {v['color']!r}")
    dup = [k for k, n in skus.items() if n > 1]
    if dup:
        fail(f"SKU en double : {dup[:5]}")
    dup = [k for k, n in eans.items() if n > 1]
    if dup:
        fail(f"EAN en double : {dup[:5]}")

    sup_skus = Counter(r["sku"] for r in supplier)
    dup = [k for k, n in sup_skus.items() if n > 1]
    if dup:
        fail(f"supplier.json : SKU en double {dup[:5]}")
    unknown = sorted(set(sup_skus) - set(skus))
    if unknown:
        fail(f"supplier.json : SKU absents du catalogue {unknown[:5]}")
    for r in supplier:
        if not r.get("supplier"):
            fail(f"supplier.json : fournisseur manquant pour {r['sku']}")
        if r.get("pack_size") is not None and not re.fullmatch(r"[0-9]+", str(r["pack_size"])):
            fail(f"supplier.json : colisage invalide pour {r['sku']} : {r['pack_size']!r}")
    return sorted(set(skus) - set(sup_skus))


def to_millimes(tnd):
    """Prix TND (flottant de la source) -> millimes entiers, sans erreur d'arrondi binaire."""
    if tnd is None:
        return None
    return int((Decimal(str(tnd)) * 1000).to_integral_value())


# --------------------------------------------------------------------------- #
# Génération
# --------------------------------------------------------------------------- #
def build(catalog, supplier, keep_prices=True):
    out = []
    w = out.append
    products = catalog["products"]
    n_variants = sum(len(p["variants"]) for p in products)

    w("-- ============================================================================")
    w("-- AURA PET SHOP — Seed 001 : catalogue")
    w("-- ----------------------------------------------------------------------------")
    w("-- FICHIER GÉNÉRÉ par scripts/build_seed.py — NE PAS MODIFIER À LA MAIN.")
    w(f"-- Source : data/catalog.json ({catalog.get('generatedFrom', '?')}) + data/private/supplier.json")
    w(f"-- Contenu : {len(catalog['brands'])} marques, {len(catalog['categories'])} catégories, "
      f"{len(products)} produits, {n_variants} variantes.")
    w("--")
    w("-- Ré-exécutable (upserts). Rejouer ce fichier réaligne le contenu sur la source")
    w("-- mais ne modifie jamais : status, merch_rank, availability, stock_qty, is_active,")
    w("-- compare_at_price_millimes, cost_millimes.")
    if keep_prices:
        w("-- Prix : écrit à la création d'une variante seulement ; le prix d'une variante")
        w("-- existante (modifiable dans l'administration) n'est jamais réécrit.")
    else:
        w("-- ATTENTION — généré avec --realign-prices : les prix des variantes existantes sont")
        w("-- réécrits d'après la source, y compris ceux modifiés dans l'administration.")
    w("-- À appliquer après les migrations et après 000_reference.sql, de préférence en")
    w("-- une transaction : psql --single-transaction -v ON_ERROR_STOP=1 -f …")
    w("-- ============================================================================")
    w("")
    w("set client_encoding = 'UTF8';")
    w("set standard_conforming_strings = on;")
    w("")

    # -- marques ---------------------------------------------------------------
    w("-- ---------------------------------------------------------------------------")
    w("-- Marques")
    w("-- ---------------------------------------------------------------------------")
    rows = [[q(b["slug"]), q(b["name"]), qb(b.get("generic", False))]
            for b in sorted(catalog["brands"], key=lambda b: b["slug"])]
    cols = ["name", "is_generic"]
    w("insert into public.brands as t (slug, name, is_generic) values")
    w(values_block(rows))
    w("on conflict (slug) do update set")
    w("    " + set_clause(cols))
    w(f"  where {distinct_clause('t', cols)};")
    w("")

    # -- catégories (niveau par niveau : le parent doit exister) -----------------
    w("-- ---------------------------------------------------------------------------")
    w("-- Catégories (arbre, niveau par niveau)")
    w("-- ---------------------------------------------------------------------------")
    sibling_rank = Counter()
    positions = {}
    for c in catalog["categories"]:           # ordre de la source = ordre d'affichage
        positions[c["path"]] = sibling_rank[c["parent"]]
        sibling_rank[c["parent"]] += 1
    cols = ["parent_id", "slug", "name", "depth", "position"]
    for depth in sorted({c["depth"] for c in catalog["categories"]}):
        rows = [[q(c["path"]), q(c["slug"]), q(c["name"]), qi(c["depth"]), qi(positions[c["path"]]), q(c["parent"])]
                for c in catalog["categories"] if c["depth"] == depth]
        w("insert into public.categories as t (parent_id, slug, path, name, depth, position)")
        w("select p.id, v.slug, v.path, v.name, v.depth::smallint, v.position::integer")
        w("from (values")
        w(values_block(rows))
        w(") as v(path, slug, name, depth, position, parent_path)")
        # left join : un parent absent donne parent_id NULL et viole la contrainte
        # categories_path_coherent (erreur franche plutôt que ligne ignorée)
        w("left join public.categories p on p.path = v.parent_path::text")
        w("on conflict (path) do update set")
        w("    " + set_clause(cols))
        w(f"  where {distinct_clause('t', cols)};")
        w("")

    # -- produits --------------------------------------------------------------
    w("-- ---------------------------------------------------------------------------")
    w("-- Produits (créés « published » ; status et merch_rank ne sont jamais réécrits)")
    w("-- meta_title : absent de la source -> NULL")
    w("-- ---------------------------------------------------------------------------")
    cols = ["slug", "name", "brand_id", "category_id", "species", "is_vet", "option_label",
            "description_blocks", "choices", "format", "meta_description", "tags", "attrs", "guides"]
    prod_rows = []
    for p in products:
        prod_rows.append([
            q(p["id"]), q(p["slug"]), q(p["name"]), q(p["brandSlug"]), q(p["category"]),
            qarr(p["species"]), qb(p["isVet"]), q(p.get("optionLabel")),
            qjson(p.get("blocks") or []), q(p.get("choices")), q(p.get("format")),
            q(p.get("metaDescription")), qarr(p.get("tags") or []),
            qjson(p.get("attrs") or {}), qarr(p.get("guides") or []),
        ])
    for part in chunks(prod_rows, 40):
        w("insert into public.products as t")
        w("  (ref, slug, name, brand_id, category_id, species, is_vet, option_label,")
        w("   description_blocks, choices, format, meta_description, tags, attrs, guides, status)")
        w("select v.ref, v.slug, v.name, b.id, c.id, v.species, v.is_vet, v.option_label::text,")
        w("       v.description_blocks, v.choices::text, v.format::text, v.meta_description::text,")
        w("       v.tags, v.attrs, v.guides, 'published'")
        w("from (values")
        w(values_block(part))
        w(") as v(ref, slug, name, brand_slug, category_path, species, is_vet, option_label,")
        w("       description_blocks, choices, format, meta_description, tags, attrs, guides)")
        w("left join public.brands b on b.slug = v.brand_slug")          # left join : une marque absente
        w("left join public.categories c on c.path = v.category_path")   # échoue (NOT NULL) au lieu d'être ignorée
        w("on conflict (ref) do update set")
        w("    " + set_clause(cols))
        w(f"  where {distinct_clause('t', cols)};")
        w("")

    # -- variantes -------------------------------------------------------------
    w("-- ---------------------------------------------------------------------------")
    w("-- Variantes (créées « on_order » ; availability, stock_qty, is_active et")
    w("-- compare_at_price_millimes ne sont jamais réécrits" + (", price_millimes non plus)" if keep_prices else ")"))
    w("-- weight_g = qty.value seulement si qty.unit = 'g', sinon NULL (poids inconnu)")
    w("-- ---------------------------------------------------------------------------")
    cols = ["product_id", "label", "ean", "price_millimes", "qty_value", "qty_unit", "qty_count",
            "weight_g", "color_hex", "position"]
    if keep_prices:
        cols.remove("price_millimes")
    var_rows = []
    for p in products:
        for pos, v in enumerate(p["variants"], 1):
            qty = v.get("qty")
            weight = qty["value"] if qty and qty["unit"] == "g" else None
            var_rows.append([
                q(p["id"]), q(v["sku"]), q(v["label"]), q(v["ean"]), qi(v["price"]),
                qi(qty["value"] if qty else None), q(qty["unit"] if qty else None),
                qi(qty["count"] if qty else None), qi(weight), q(v.get("color")), qi(pos),
            ])
    for part in chunks(var_rows, 250):
        w("insert into public.product_variants as t")
        w("  (product_id, sku, label, ean, price_millimes, qty_value, qty_unit, qty_count,")
        w("   weight_g, color_hex, position, availability)")
        w("select p.id, v.sku, v.label, v.ean::text, v.price_millimes::integer, v.qty_value::integer,")
        w("       v.qty_unit::text, v.qty_count::integer, v.weight_g::integer, v.color_hex::text,")
        w("       v.position::integer, 'on_order'")
        w("from (values")
        w(values_block(part))
        w(") as v(product_ref, sku, label, ean, price_millimes, qty_value, qty_unit, qty_count,")
        w("       weight_g, color_hex, position)")
        w("left join public.products p on p.ref = v.product_ref")
        w("on conflict (sku) do update set")
        w("    " + set_clause(cols))
        w(f"  where {distinct_clause('t', cols)};")
        w("")

    # -- images ----------------------------------------------------------------
    w("-- ---------------------------------------------------------------------------")
    w("-- Images : galerie du produit (variant_id NULL, une image principale) puis")
    w("-- image propre à chaque variante")
    w("-- ---------------------------------------------------------------------------")
    gallery_rows, main_rows, variant_img_rows = [], [], []
    for p in products:
        alt_by_file = {}
        for v in p["variants"]:
            if v.get("image"):
                alt_by_file.setdefault(v["image"], v.get("alt"))
        for pos, file_name in enumerate(p["gallery"]):
            is_main = file_name == p["image"]
            alt = p.get("alt") if is_main else alt_by_file.get(file_name) or p["name"]
            gallery_rows.append([q(p["id"]), q(file_name), q(alt), qi(pos), qb(is_main)])
            if is_main:
                main_rows.append([q(p["id"]), q(file_name)])
        for pos, v in enumerate(p["variants"], 1):
            if v.get("image"):
                variant_img_rows.append([q(v["sku"]), q(v["image"]), q(v.get("alt")), qi(pos)])

    if main_rows:
        w("-- l'ancienne image principale cède la place avant l'upsert (une seule par produit)")
        w("update public.product_images pi")
        w("   set is_main = false")
        w("  from public.products p")
        w("  join (values")
        w(values_block(main_rows))
        w("  ) as v(product_ref, file_name) on v.product_ref = p.ref")
        w(" where pi.product_id = p.id and pi.is_main and pi.file_name <> v.file_name;")
        w("")
    cols = ["alt", "position", "is_main"]
    for part in chunks(gallery_rows, 300):
        w("insert into public.product_images as t (product_id, variant_id, file_name, alt, position, is_main)")
        w("select p.id, null, v.file_name, v.alt::text, v.position::integer, v.is_main")
        w("from (values")
        w(values_block(part))
        w(") as v(product_ref, file_name, alt, position, is_main)")
        w("left join public.products p on p.ref = v.product_ref")
        w("on conflict (product_id, file_name) where variant_id is null do update set")
        w("    " + set_clause(cols))
        w(f"  where {distinct_clause('t', cols)};")
        w("")
    cols = ["alt", "position"]
    for part in chunks(variant_img_rows, 300):
        w("insert into public.product_images as t (product_id, variant_id, file_name, alt, position, is_main)")
        w("select pv.product_id, pv.id, v.file_name, v.alt::text, v.position::integer, false")
        w("from (values")
        w(values_block(part))
        w(") as v(sku, file_name, alt, position)")
        w("left join public.product_variants pv on pv.sku = v.sku")
        w("on conflict (variant_id, file_name) where variant_id is not null do update set")
        w("    " + set_clause(cols))
        w(f"  where {distinct_clause('t', cols)};")
        w("")

    # -- fournisseurs (privé) -------------------------------------------------
    w("-- ---------------------------------------------------------------------------")
    w("-- PRIVÉ — fournisseurs et rattachement variante ↔ fournisseur")
    w("-- cost_millimes : absent de la source -> NULL (jamais réécrit)")
    w("-- ---------------------------------------------------------------------------")
    names = sorted({r["supplier"] for r in supplier})
    w("insert into public.suppliers (name) values")
    w(values_block([[q(n)] for n in names]))
    w("on conflict (name) do nothing;")
    w("")
    cols = ["supplier_ref", "supplier_product_id", "supplier_label", "supplier_url", "pack_size",
            "match_quality", "photo_quality", "photo_source_url", "price_source_millimes", "ean_source"]
    sup_rows = []
    for r in sorted(supplier, key=lambda r: r["sku"]):
        sup_rows.append([
            q(r["sku"]), q(r["supplier"]), q(r.get("supplier_ref")), q(r.get("supplier_product_id")),
            q(r.get("supplier_label")), q(r.get("supplier_url")),
            qi(int(r["pack_size"]) if r.get("pack_size") is not None else None),
            q(r.get("match_quality")), q(r.get("photo_quality")), q(r.get("photo_source_url")),
            qi(to_millimes(r.get("price_source"))), q(r.get("ean_source")),
        ])
    for part in chunks(sup_rows, 250):
        w("insert into public.variant_suppliers as t")
        w("  (variant_id, supplier_id, supplier_ref, supplier_product_id, supplier_label, supplier_url,")
        w("   pack_size, match_quality, photo_quality, photo_source_url, price_source_millimes, ean_source)")
        w("select pv.id, s.id, v.supplier_ref::text, v.supplier_product_id::text, v.supplier_label::text,")
        w("       v.supplier_url::text, v.pack_size::integer, v.match_quality::text, v.photo_quality::text,")
        w("       v.photo_source_url::text, v.price_source_millimes::integer, v.ean_source::text")
        w("from (values")
        w(values_block(part))
        w(") as v(sku, supplier_name, supplier_ref, supplier_product_id, supplier_label, supplier_url,")
        w("       pack_size, match_quality, photo_quality, photo_source_url, price_source_millimes, ean_source)")
        w("left join public.product_variants pv on pv.sku = v.sku")
        w("left join public.suppliers s on s.name = v.supplier_name")
        w("on conflict (variant_id, supplier_id) do update set")
        w("    " + set_clause(cols))
        w(f"  where {distinct_clause('t', cols)};")
        w("")

    stats = {
        "marques": len(catalog["brands"]),
        "catégories": len(catalog["categories"]),
        "produits": len(products),
        "variantes": n_variants,
        "images de galerie": len(gallery_rows),
        "images de variante": len(variant_img_rows),
        "fournisseurs": len(names),
        "liens variante-fournisseur": len(sup_rows),
        "variantes avec poids (g)": sum(1 for r in var_rows if r[8] != "NULL"),
    }
    return "\n".join(out), stats


def main():
    parser = argparse.ArgumentParser(description="Génère le seed SQL du catalogue AURA PET SHOP.")
    parser.add_argument("--output", type=Path, default=OUTPUT, help=f"fichier de sortie (défaut : {OUTPUT})")
    parser.add_argument("--realign-prices", action="store_true",
                        help="réécrire aussi price_millimes des variantes déjà en base (efface les prix saisis dans l'administration)")
    parser.add_argument("--keep-prices", action="store_true",
                        help="comportement par défaut, option conservée pour compatibilité")
    args = parser.parse_args()
    if args.realign_prices and args.keep_prices:
        parser.error("--realign-prices et --keep-prices sont contradictoires")

    catalog, supplier = load()
    without_supplier = validate(catalog, supplier)
    sql, stats = build(catalog, supplier, keep_prices=not args.realign_prices)

    # Les données fournisseurs partent dans un fichier séparé, exclu du dépôt git (dépôt public).
    marker = "-- ---------------------------------------------------------------------------\n-- PRIVÉ — fournisseurs"
    head, _, tail = sql.partition(marker)
    private_path = args.output.with_name("002_fournisseurs.private.sql")
    args.output.parent.mkdir(parents=True, exist_ok=True)
    if tail:
        closing = "\ncommit;\n" if head.lstrip().lower().find("begin;") != -1 and "commit;" in tail else "\n"
        opening = "begin;\n\n" if closing.strip() else ""
        private_sql = ("-- AURA PET SHOP — Seed 002 : fournisseurs (PRIVÉ, ne pas publier)\n"
                       "-- FICHIER GÉNÉRÉ par scripts/build_seed.py. À appliquer après 001_catalogue.sql.\n\n"
                       "set client_encoding = 'UTF8';\nset standard_conforming_strings = on;\n\n"
                       + opening + marker + tail)
        if supplier:
            private_path.write_text(private_sql, encoding="utf-8", newline="\n")
        sql = head.rstrip() + closing
    args.output.write_text(sql, encoding="utf-8", newline="\n")

    # Classes d'expédition (data/shipping-classes.json) : petit fichier à part, rejouable, appliqué après le catalogue.
    ship = json.loads((ROOT / "data" / "shipping-classes.json").read_text(encoding="utf-8"))
    rayons = [(r, "standard") for r in ship["rayons_standard"]]
    fiches = [(f, "bulky") for f in ship["fiches_encombrantes"]] + [(f, "standard") for f in ship["fiches_standard"]]
    known = {p["category"] for p in catalog["products"]} | {p["slug"] for p in catalog["products"]}
    missing = [k for k, _ in rayons + fiches if k not in known]
    if missing:
        fail(f"shipping-classes.json : rayon ou fiche inconnu(e) : {missing}")

    def pairs(rows):
        return ",\n".join(f"  ({q(k)}, {q(c)})" for k, c in rows)

    def names(rows):
        return ", ".join(q(k) for k, _ in rows)

    ship_sql = (
        "-- AURA PET SHOP — Seed 003 : classes d'expédition des articles sans poids\n"
        "-- FICHIER GÉNÉRÉ par scripts/build_seed.py depuis data/shipping-classes.json. Ne pas modifier à la main.\n"
        "-- standard = petit colis ordinaire (frais calculés) ; bulky = exception dans un rayon standard ;\n"
        "-- tout le reste reste NULL (frais à confirmer). Proposition de l'équipe, à valider par le propriétaire.\n\n"
        "set client_encoding = 'UTF8';\nset standard_conforming_strings = on;\n\nbegin;\n\n"
        "update public.categories c set shipping_class = v.cls\nfrom (values\n" + pairs(rayons) + "\n) as v(path, cls)\n"
        "where c.path = v.path and c.shipping_class is distinct from v.cls;\n\n"
        "update public.categories set shipping_class = null\n"
        "where shipping_class is not null and path not in (" + names(rayons) + ");\n\n"
        "update public.products p set shipping_class = v.cls\nfrom (values\n" + pairs(fiches) + "\n) as v(slug, cls)\n"
        "where p.slug = v.slug and p.shipping_class is distinct from v.cls;\n\n"
        "update public.products set shipping_class = null\n"
        "where shipping_class is not null and slug not in (" + names(fiches) + ");\n\ncommit;\n")
    args.output.with_name("003_classes_expedition.sql").write_text(ship_sql, encoding="utf-8", newline="\n")

    print(f"build_seed: {args.output} écrit ({len(sql.encode('utf-8')) / 1024:.0f} Ko)")
    for label, n in stats.items():
        print(f"  {label:<28} {n}")
    if without_supplier:
        print(f"  ATTENTION : {len(without_supplier)} variante(s) sans ligne fournisseur : {without_supplier[:5]}")


if __name__ == "__main__":
    main()
