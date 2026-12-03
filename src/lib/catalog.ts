import raw from "../../data/catalog.json";
import type { Brand, Category, Product, ProductCardData } from "./types";
import { hasImage } from "./media";
import { COMPLEMENTS } from "./complements";

const data = raw as unknown as { categories: Category[]; brands: Brand[]; products: Product[] };

export const products: Product[] = data.products;
export const categories: Category[] = data.categories;
export const brands: Brand[] = data.brands;

const bySlug = new Map(products.map((p) => [p.slug, p]));
const byId = new Map(products.map((p) => [p.id, p]));
const catByPath = new Map(categories.map((c) => [c.path, c]));

export const getProduct = (slug: string) => bySlug.get(slug);
export const getProductById = (id: string) => byId.get(id);
export const getCategory = (path: string) => catByPath.get(path);
export const childCategories = (path: string | null) =>
  categories.filter((c) => c.parent === path).sort((a, b) => b.count - a.count);
/** Rayons de premier niveau, lus dans le catalogue : les rayons historiques gardent leur ordre, tout nouveau
 *  rayon racine (« Oiseaux & rongeurs »…) apparaît à la suite sans qu'il faille le déclarer ici. */
const ROOT_ORDER = ["chat", "chien", "oiseaux-et-rongeurs", "hygiene-et-soins", "sante", "transport"];
export const rootCategories = () => {
  const rank = (path: string) => { const i = ROOT_ORDER.indexOf(path); return i === -1 ? ROOT_ORDER.length : i; };
  return categories.filter((c) => c.depth === 0).sort((a, b) => rank(a.path) - rank(b.path));
};

export function categoryTrail(path: string): Category[] {
  const parts = path.split("/");
  return parts.map((_, i) => catByPath.get(parts.slice(0, i + 1).join("/"))!).filter(Boolean);
}

export const productsInCategory = (path: string) =>
  products.filter((p) => p.category === path || p.category.startsWith(path + "/"));

export const productsOfBrand = (slug: string) => products.filter((p) => p.brandSlug === slug);

/** Classement merchandising par défaut : produits avec photo d'abord, marques phares,
 *  puis alimentation et consommables (achats récurrents) avant les accessoires. Aucune donnée de vente inventée. */
const BRAND_WEIGHT: Record<string, number> = { "royal-canin": 9, josera: 8, virbac: 7, inaba: 7, beaphar: 6, "morando-miglior": 6, flexi: 6, "julius-k9": 6, camon: 5, felican: 4 };
/** Aliments réservés à une race : utiles à peu de clients, ils passent après les aliments qui conviennent à tous. */
const BREED = /\b(Persan|Maine Coon|British Shorthair|Siamois|Sphynx|Bengal|Ragdoll|Bouledogue|Berger Allemand|Golden Retriever|Labrador|Jack Russell|Carlin|Rottweiler|Chihuahua|Yorkshire|Caniche|Shih Tzu|Teckel|Boxer|Cocker|Beagle|Bichon|Cavalier King|Westie|Schnauzer|Spitz|Poméranien|Pomeranian|West Highland|Maltais)\b/i;
function rank(p: Product): number {
  let r = 0;
  if (hasImage(p.image)) r += 100;
  r += BRAND_WEIGHT[p.brandSlug] ?? 2;
  if (p.category.includes("alimentation")) r += 6;
  if (p.category.includes("litieres") || p.category.includes("friandises")) r += 4;
  if (p.variants.length > 1) r += 1;
  if (BREED.test(p.name)) r -= 4;
  return r;
}

export function toCard(p: Product): ProductCardData {
  const units = p.variants.filter((v) => v.unitPrice != null);
  const unitMin = units.length ? Math.min(...units.map((v) => v.unitPrice!)) : null;
  return {
    id: p.id, slug: p.slug, name: p.name, brand: p.brand, brandSlug: p.brandSlug, species: p.species,
    category: p.category, categoryName: p.categoryPath[p.categoryPath.length - 1], isVet: p.isVet,
    priceMin: p.priceMin, priceMax: p.priceMax, image: hasImage(p.image) ? p.image : null, alt: p.alt,
    variantCount: p.variants.length, singleSku: p.variants.length === 1 && !p.isVet ? p.variants[0].sku : null, // gamme vétérinaire : confirmation requise sur la fiche
    unitPriceMin: unitMin, unitLabel: unitMin == null ? null : units[0].qty!.unit === "ml" ? "L" : "kg",
    lifeStage: p.attrs.lifeStage, dogSize: p.attrs.dogSize, sterilised: p.attrs.sterilised, rank: rank(p),
  };
}

export const cards = (list: Product[]) => list.map(toCard).sort((a, b) => b.rank - a.rank || a.name.localeCompare(b.name, "fr"));

export function complementsFor(p: Product, limit = 8): ProductCardData[] {
  const targets = COMPLEMENTS[p.category] ?? [];
  const pool = products.filter(
    (x) => x.id !== p.id && targets.includes(x.category) && x.species.some((s) => p.species.includes(s)) && hasImage(x.image),
  );
  const perCat = new Map<string, ProductCardData[]>();
  for (const c of cards(pool)) perCat.set(c.category, [...(perCat.get(c.category) ?? []), c]);
  const out: ProductCardData[] = [];
  for (let i = 0; out.length < limit && i < 6; i++) for (const t of targets) { const x = perCat.get(t)?.[i]; if (x && out.length < limit) out.push(x); }
  return out;
}

/** Alternatives : même catégorie, même espèce (comparaison de gammes et de formats). */
export function alternativesFor(p: Product, limit = 8): ProductCardData[] {
  return cards(products.filter((x) => x.id !== p.id && x.category === p.category && hasImage(x.image))).slice(0, limit);
}
