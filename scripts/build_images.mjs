// Optimise les photos produits : originaux (data/photos-originales) -> WebP (public/media).
//   public/media/p/<nom>.webp    1200 px max (fiche produit, écrans haute densité compris)
//   public/media/p/s/<nom>.webp  560 px max (cartes produit) ; le produit y occupe toujours la même place : d'un fabricant à l'autre,
//                                la marge blanche laissait de 25 à 95 % du cadre au produit, et les cartes semblaient inégales
// Une photo trop petite à l'origine peut avoir une version agrandie et nettoyée dans data/photos-ameliorees
// (tools/photos/ameliorer.py) : c'est alors elle qui est convertie. Sans elle, l'original n'est jamais agrandi.
// Complète data/images.json (manifeste : dimensions d'origine de chaque image disponible). Les originaux ne sont pas dans
// le dépôt : une image dont l'original n'est pas sur ce poste garde sa ligne, sinon sa photo quitterait la boutique.
//   node scripts/build_images.mjs             ne refait que les images absentes ou dont la source est plus récente
//   node scripts/build_images.mjs --force     refait tout (après un changement de taille ou de qualité)
//   node scripts/build_images.mjs --vignettes [début du nom…]   recadre les vignettes à partir des photos du dépôt, sans les originaux
//   node scripts/build_images.mjs --retirer   enlève du manifeste les images sans original : seulement si tous les originaux sont là
import sharp from "sharp";
import { mkdir, readdir, readFile, rename, stat, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

const SRC = "data/photos-originales";
const BETTER = "data/photos-ameliorees";
const OUT = "public/media/p";
const MANIFEST = "data/images.json";
const FORCE = process.argv.includes("--force"), REMOVE = process.argv.includes("--retirer");
const BIG = 1200, SMALL = 560;
const FILL = 0.86, LEAVE = 0.8; // part du cadre que le produit occupe ; au-dessus de LEAVE, la photo est déjà bien cadrée
await mkdir(path.join(OUT, "s"), { recursive: true });

/** Cadre du contenu d'une photo : tout ce qui est plus sombre que `limit` (moins de trois points sur mille par ligne : une poussière). */
function content({ data, info: { width: W, height: H, channels: C } }, limit) {
  const rows = new Uint32Array(H), cols = new Uint32Array(W);
  for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i += C) if (Math.min(data[i], data[i + 1], data[i + 2]) < limit) { rows[y]++; cols[x]++; }
  const span = (a, n) => { const k = Math.max(2, n * 0.003); let s = 0, e = a.length - 1; while (s < e && a[s] < k) s++; while (e > s && a[e] < k) e--; return [s, e + 1]; };
  return [...span(cols, H), ...span(rows, W)]; // gauche, droite, haut, bas
}
/** Écrit la vignette d'une photo. Une photo d'ambiance, ou un produit qui touche le bord, n'a pas de marge : elle reste entière. */
async function thumbnail(source, out) {
  const img = sharp(source, { failOn: "none" }).rotate().flatten({ background: "#ffffff" });
  const big = await img.resize({ width: BIG, height: BIG, fit: "inside", withoutEnlargement: true }).raw().toBuffer({ resolveWithObject: true });
  const { width: W, height: H, channels } = big.info, raw = { raw: { width: W, height: H, channels } }, [l, r, t, b] = content(big, 240);
  const size = Math.max(r - l, b - t), framed = l >= W * 0.01 && r <= W * 0.99 && t >= H * 0.01 && b <= H * 0.99 && size < Math.max(W, H) * LEAVE;
  let photo = sharp(big.data, raw);
  if (framed) {
    // Ce qui est presque blanc (bord d'un objet clair, ombre légère) ne doit pas être coupé : le cadre s'élargit s'il le faut.
    const [l2, r2, t2, b2] = content(big, 250), cx = (l + r) / 2, cy = (t + b) / 2;
    const side = Math.ceil(Math.max(size / FILL, 2 * (cx - l2), 2 * (r2 - cx), 2 * (cy - t2), 2 * (b2 - cy))), L = Math.round(cx - side / 2), T = Math.round(cy - side / 2);
    const left = Math.max(0, L), top = Math.max(0, T), width = Math.min(W, L + side) - left, height = Math.min(H, T + side) - top;
    photo = sharp(await photo.extract({ left, top, width, height }).extend({ left: left - L, top: top - T, right: L + side - left - width, bottom: T + side - top - height, background: "#ffffff" }).png({ compressionLevel: 1 }).toBuffer());
  }
  await photo.resize({ width: SMALL, height: SMALL, fit: "inside", withoutEnlargement: true }).webp({ quality: 80 }).toFile(out);
  return framed;
}
/** Quatre photos à la fois. */
const each = async (list, job) => { const queue = [...list]; await Promise.all(Array.from({ length: 4 }, async () => { for (let f; (f = queue.shift()); ) await job(f); })); };

if (process.argv.includes("--vignettes")) {
  const names = process.argv.slice(process.argv.indexOf("--vignettes") + 1);
  const photos = (await readdir(OUT)).filter((f) => f.endsWith(".webp") && (!names.length || names.some((n) => f.startsWith(n)))); let framed = 0, kept = 0; sharp.concurrency(1);
  await each(photos, async (f) => {
    const out = path.join(OUT, "s", f), draft = `${out}.tmp`;
    if (await thumbnail(path.join(OUT, f), draft)) { await rename(draft, out); framed++; } else { await unlink(draft); kept++; } // déjà bien cadrée : on n'y touche pas
  });
  console.log(`vignettes : ${photos.length} photos, ${framed} recadrées, ${kept} gardées telles quelles`);
  process.exit();
}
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
        await img.resize({ width: BIG, height: BIG, fit: "inside", withoutEnlargement: true })
          .webp({ quality: 84 }).toFile(big);
        await thumbnail(source, small);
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
