#!/usr/bin/env python3
"""Monte le petit film de la clinique à partir des photos publiées.

Entrées : data/clinique.json (ordre, titres) et public/media/clinique/NN-nom.webp
Sorties : public/media/clinique/video/clinique.mp4 (H.264, muet, 720 x 960) et affiche.webp
Chaque photo reste 3,6 s avec un zoom lent, son titre en bas à gauche, puis fond dans la suivante.
Dépendances : Pillow, imageio-ffmpeg (fournit ffmpeg) et une police grasse (option --police).
Usage : python3 tools/clinique/film.py [--photos 8] [--police chemin.ttf]
"""
import argparse, json, subprocess, tempfile
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
import imageio_ffmpeg

ROOT = Path(__file__).resolve().parents[2]
MEDIA = ROOT / "public/media/clinique"
W, H, FPS = 720, 960, 30
DUREE, FONDU = 3.6, 0.7
NAVY, CORAL = (15, 42, 77), (232, 112, 95)
POLICES = ["/mnt/skills/examples/canvas-design/canvas-fonts/BricolageGrotesque-Bold.ttf",
           "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"]


def titre_png(texte: str, police: str, sortie: Path):
    """Étiquette : pastille bleu nuit, point corail, texte blanc, en bas à gauche."""
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    f = ImageFont.truetype(police, 34)
    l, t, r, b = d.textbbox((0, 0), texte, font=f)
    tw, th = r - l, b - t
    x, y, px, py = 36, H - 36 - 64, 26, 15
    d.rounded_rectangle((x, y, x + px * 2 + 26 + tw, y + 64), radius=32, fill=NAVY + (235,))
    d.ellipse((x + px, y + 25, x + px + 14, y + 39), fill=CORAL + (255,))
    d.text((x + px + 26 - l, y + (64 - th) / 2 - t), texte, font=f, fill=(255, 255, 255, 255))
    im.save(sortie)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--photos", type=int, default=8)
    ap.add_argument("--police", default=next((p for p in POLICES if Path(p).exists()), None))
    a = ap.parse_args()
    conf = json.loads((ROOT / "data/clinique.json").read_text())
    par_nom = {p["nom"]: p for p in conf["photos"]}
    photos = [par_nom[n] for n in conf.get("film", list(par_nom))][: a.photos]
    ff = imageio_ffmpeg.get_ffmpeg_exe()
    out = MEDIA / "video"
    out.mkdir(parents=True, exist_ok=True)
    n = len(photos)
    frames = round(DUREE * FPS)
    with tempfile.TemporaryDirectory() as tmp:
        cmd, filtres = [ff, "-y", "-hide_banner", "-loglevel", "error"], []
        for k, p in enumerate(photos):
            titre_png(p["titre"], a.police, Path(tmp) / f"t{k}.png")
            cmd += ["-loop", "1", "-t", str(DUREE), "-i", str(MEDIA / f"{p['nom']}.webp")]
        for k in range(n):
            cmd += ["-loop", "1", "-t", str(DUREE), "-i", str(Path(tmp) / f"t{k}.png")]
        for k in range(n):
            # zoom lent, alternativement avant / arrière ; l'image est agrandie 4x avant pour éviter les à-coups
            z = "1+0.07*on/%d" % frames if k % 2 == 0 else "1.07-0.07*on/%d" % frames
            filtres.append(
                f"[{k}:v]scale={W * 4}:{H * 4}:flags=lanczos,zoompan=z='{z}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)'"
                f":d={frames}:s={W}x{H}:fps={FPS},setsar=1[p{k}]")
            filtres.append(
                f"[{n + k}:v]format=rgba,fade=t=in:st=0.6:d=0.5:alpha=1,fade=t=out:st={DUREE - 1.2}:d=0.4:alpha=1[t{k}]")
            filtres.append(f"[p{k}][t{k}]overlay=0:0:shortest=1,format=yuv420p[s{k}]")
        prec = "s0"
        for k in range(1, n):
            filtres.append(f"[{prec}][s{k}]xfade=transition=fade:duration={FONDU}:offset={k * (DUREE - FONDU):.3f}[x{k}]")
            prec = f"x{k}"
        cmd += ["-filter_complex", ";".join(filtres), "-map", f"[{prec}]", "-an", "-c:v", "libx264", "-preset", "slow",
                "-crf", "27", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-r", str(FPS), str(out / "clinique.mp4")]
        subprocess.run(cmd, check=True)
    # Affiche : la première photo avec son titre
    aff = Image.open(MEDIA / f"{photos[0]['nom']}.webp").convert("RGB").resize((W, H), Image.LANCZOS)
    aff.save(out / "affiche.webp", "WEBP", quality=80, method=6)
    total = n * DUREE - (n - 1) * FONDU
    print(f"film : {n} photos, {total:.1f} s, {(out / 'clinique.mp4').stat().st_size // 1024} Ko")


if __name__ == "__main__":
    main()
