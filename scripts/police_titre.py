#!/usr/bin/env python3
"""Lettres du grand titre de l'accueil, dans leur police, écrites dans src/app/titre-accueil.css.

Le titre s'affiche ainsi tout de suite dans sa forme finale : il n'attend pas la police complète, et rien ne bouge quand
elle arrive. À relancer seulement si le texte du titre change (tests/e2e.mjs échoue alors, « Accueil : le grand titre … »).

    pip install fonttools brotli
    python3 scripts/police_titre.py BricolageGrotesque.ttf

Le fichier d'origine se trouve sur https://github.com/google/fonts (ofl/bricolagegrotesque), licence SIL OFL 1.1.
"""
import base64
import io
import re
import sys
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

ROOT = Path(__file__).resolve().parent.parent
# Réglages du titre : largeur et graisse fixes (.hero-title), taille optique de 44 à 72 px (téléphone à grand écran).
AXES = {"wdth": 86, "wght": 800, "opsz": (44, 72, 72)}
FEATURES = ["kern", "liga", "clig", "calt", "ccmp", "locl", "mark", "mkmk", "rlig"]


def title_letters() -> str:
    page = (ROOT / "src/app/page.tsx").read_text(encoding="utf-8")
    title = re.search(r'<h1 className="hero-title[^>]*>(.*?)</h1>', page, re.S).group(1)
    return "".join(sorted(set(re.sub(r"<[^>]+>|\{[^}]*\}", " ", title)) - {"\n"}))


def main(source: str) -> None:
    letters = title_letters()
    font = instancer.instantiateVariableFont(TTFont(source), AXES)
    options = subset.Options()
    options.layout_features, options.name_IDs, options.notdef_outline = FEATURES, [0, 1, 2, 13, 14], True
    cut = subset.Subsetter(options)
    cut.populate(text=letters)
    cut.subset(font)
    font.flavor = "woff2"
    out = io.BytesIO()
    font.save(out)
    data = base64.b64encode(out.getvalue()).decode()
    (ROOT / "src/app/titre-accueil.css").write_text(
        "/* Produit par scripts/police_titre.py : ne pas modifier à la main. Les seules lettres du grand titre de l'accueil\n"
        f"   ({letters.strip()}), dans leur police : Bricolage Grotesque, licence SIL OFL 1.1. */\n"
        '@font-face { font-family: "Titre accueil"; font-weight: 800; font-display: block; '
        f'src: url("data:font/woff2;base64,{data}") format("woff2"); }}\n',
        encoding="utf-8",
    )
    print(f"{len(letters)} caractères, {len(out.getvalue())} octets")


if __name__ == "__main__":
    main(sys.argv[1])
