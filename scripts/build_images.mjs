// Optimise les photos produits : originaux (data/photos-originales) -> WebP (public/media).
//   public/media/p/<nom>.webp    1200 px max (fiche produit, écrans haute densité compris)
//   public/media/p/s/<nom>.webp  560 px max (cartes produit)
// Une photo trop petite à l'origine peut avoir une version agrandie et nettoyée dans data/photos-ameliorees
// (tools/photos/ameliorer.py) : c'est alors elle qui est convertie. Sans elle, l'original n'est jamais agrandi.
// Complète data/images.json (manifeste : dimensions d'origine de chaque image disponible). Les originaux ne sont pas dans
// le dépôt : une image dont l'original n'est pas sur ce poste garde sa ligne, sinon sa photo quitterait la boutique.
//   node scripts/build_images.mjs             ne refait que les images absentes ou dont la source est plus récente
//   node scripts/build_images.mjs --force     refait tout (après un changement de taille ou de qualité)
//   node scripts/build_images.mjs --retirer   enlève du manifeste les images sans original : seulement si tous les originaux sont là
import sharp from "sharp";
import { mkdir, readdir, readFile, writeFile, stat } from "node:fs/promises";
import path from "node:path";

const SRC = "data/photos-originales";
const BETTER = "data/photos-ameliorees";
const OUT = "public/media/p";
const MANIFEST = "data/images.json";
const FORCE = process.argv.includes("--force"), REMOVE = process.argv.includes("--retirer");
const BIG = 1200, SMALL = 560;
await mkdir(path.join(OUT, "s"), { recursive: true });
const mtime = (f) => stat(f).then((s) => s.mtimeMs, () => 0);

const files = (await readdir(SRC)).filter((f) => /\.(jpe?g|png|webp)$/i.test(f)).sort();
const manifest = JSON.parse(await readFile(MANIFEST, "utf8"));
const orphans = Object.keys(manifest).filter((f) => !files.includes(f));
if (REMOVE) for (const f of orphans) delete manifest[f];
let done = 0, skipped = 0, improved = 0;
const queue = [...files];
async function worker() {
  for (;;) {
    const f = queue.shift();
    if (!f) return;
    const base = f.replace(/\.[^.]+$/, "");
    // Les visuels « guide-… » de la base sont des dessins : ils ne sont plus publiés. Les guides s'illustrent avec
    // des photos réelles (tools/guides/couvertures.py). Le nom reste au manifeste : il relie une fiche à son guide.
    const isGuide = base.startsWith("guide-");
    const big = `${OUT}/${base}.webp`;
    const small = `${OUT}/s/${base}.webp`;
    try {
      const meta = await sharp(path.join(SRC, f), { failOn: "none" }).metadata();
      manifest[f] = { w: meta.width, h: meta.height };
      if (isGuide) { skipped++; continue; }
      const better = path.join(BETTER, `${base}.png`);
      const betterAt = await mtime(better);
      const source = betterAt ? better : path.join(SRC, f);
      const [sourceAt, bigAt, smallAt] = [betterAt || (await mtime(source)), await mtime(big), await mtime(small)];
      if (FORCE || !bigAt || !smallAt || sourceAt > Math.min(bigAt, smallAt)) {
        const img = sharp(source, { failOn: "none" }).rotate().flatten({ background: "#ffffff" });
        await img.clone().resize({ width: BIG, height: BIG, fit: "inside", withoutEnlargement: true })
          .webp({ quality: 84 }).toFile(big);
        await img.clone().resize({ width: SMALL, height: SMALL, fit: "inside", withoutEnlargement: true })
          .webp({ quality: 80 }).toFile(small);
        done++;
        if (betterAt) improved++;
      } else skipped++;
    } catch (e) {
      console.error("ERREUR", f, e.message);
    }
  }
}
await Promise.all(Array.from({ length: 4 }, worker));
await writeFile(MANIFEST, JSON.stringify(manifest));
console.log(`images: ${files.length} sources, ${done} converties (dont ${improved} depuis une version agrandie), ${skipped} déjà à jour`);
if (orphans.length) console.log(`manifeste : ${orphans.length} images sans original sur ce poste, ${REMOVE ? "retirées" : "gardées (--retirer pour les enlever)"}`);
