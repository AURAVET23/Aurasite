// Optimise les photos produits : originaux (data/photos-originales) -> WebP (public/media).
//   public/media/p/<nom>.webp    900 px max (fiche produit)
//   public/media/p/s/<nom>.webp  420 px max (cartes produit)
// Écrit data/images.json (manifeste : dimensions de chaque image disponible).
import sharp from "sharp";
import { mkdir, readdir, writeFile, stat } from "node:fs/promises";
import path from "node:path";

const SRC = "data/photos-originales";
const OUT = "public/media/p";
await mkdir(path.join(OUT, "s"), { recursive: true });
await mkdir("public/media/guides", { recursive: true });

const files = (await readdir(SRC)).filter((f) => /\.(jpe?g|png|webp)$/i.test(f)).sort();
const manifest = {};
let done = 0, skipped = 0;
const queue = [...files];
async function worker() {
  for (;;) {
    const f = queue.shift();
    if (!f) return;
    const base = f.replace(/\.[^.]+$/, "");
    const isGuide = base.startsWith("guide-");
    const big = isGuide ? `public/media/guides/${base}.webp` : `${OUT}/${base}.webp`;
    const small = `${OUT}/s/${base}.webp`;
    try {
      const img = sharp(path.join(SRC, f), { failOn: "none" }).rotate().flatten({ background: "#ffffff" });
      const meta = await img.metadata();
      const fresh = await stat(big).then(() => true, () => false);
      if (!fresh) {
        await img.clone().resize({ width: isGuide ? 1200 : 900, height: isGuide ? 1200 : 900, fit: "inside", withoutEnlargement: true })
          .webp({ quality: 82 }).toFile(big);
        if (!isGuide)
          await img.clone().resize({ width: 420, height: 420, fit: "inside", withoutEnlargement: true })
            .webp({ quality: 78 }).toFile(small);
        done++;
      } else skipped++;
      manifest[f] = { w: meta.width, h: meta.height };
    } catch (e) {
      console.error("ERREUR", f, e.message);
    }
  }
}
await Promise.all(Array.from({ length: 4 }, worker));
await writeFile("data/images.json", JSON.stringify(manifest));
console.log(`images: ${files.length} sources, ${done} converties, ${skipped} déjà à jour`);
