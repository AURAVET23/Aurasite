import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import raw from "../../data/catalog.json";
import type { Brand, Category, Product, ProductCardData } from "./types";
import { hasImage } from "./media";
import { COMPLEMENTS } from "./complements";
import { foodFormats, foodTags, type FoodFormat } from "./finder";
import { offLabel, orderable, type Availability } from "./availability";

const data = raw as unknown as { categories: Category[]; brands: Brand[]; products: Product[] };

export const products: Product[] = data.products;
export const categories: Category[] = data.categories;
export const brands: Brand[] = data.brands;

/** Disponibilité de chaque format, lue dans la base juste avant la construction (scripts/etat_du_moment.mjs). Sans elle, tout
 *  est présenté comme disponible. Dans les deux cas, la page se met à jour à l'ouverture. */
const STATE = path.join(process.cwd(), "data", "etat.json");
const state: Record<string, [number, number | null, Availability]> | null = existsSync(STATE) ? JSON.parse(readFileSync(STATE, "utf8")) : null;
/** Ce que la page construite dit d'un format : « En stock », « Disponible », ou ce qui empêche de le commander. */
export function builtState(sku: string): Availability | undefined {
  if (!state) return undefined;
  const a = state[sku]?.[2] ?? "discontinued";   // absent de la lecture publique : retiré de la vente, comme à l'écran
  return orderable(a) && a !== "on_order" ? "in_stock" : a;
}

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

/** Carte de la boutique : ce que les listes affichent d'un produit, et de quoi le remettre à jour avec les prix du moment. */
export interface ShopCard extends ProductCardData {
  /** Contenance (g ou ml) des formats qui ont un prix au kilo ou au litre. */
  units?: [string, number][];
  /** Formats d'un aliment, lus un par un pour l'assistant de choix. */
  f?: FoodFormat[];
  /** À la construction, plus aucun format ne pouvait être commandé, ou seulement quelques-uns (leur nombre). */
  off?: "En rupture" | "Indisponible";
  choices?: number;
  /** Suggestion de l'assistant : les seuls formats qui conviennent à l'animal, quand la fiche en vend aussi d'autres. */
  fits?: FoodFormat[];
}

export function toCard(p: Product): ShopCard {
  // Un prix au kilo ne se compare pas à un prix au litre : une fiche qui vend les deux annonce le prix au kilo.
  const priced = p.variants.filter((v) => v.unitPrice != null);
  const kind = priced.some((v) => v.qty!.unit === "g") ? "g" : "ml";
  const units = priced.filter((v) => v.qty!.unit === kind);
  // Prix annoncés : ceux des formats qui peuvent être commandés, comme `cardNow` quand la base a répondu.
  const states = p.variants.map((v) => builtState(v.sku));
  const off = states.every((a) => a !== undefined) ? offLabel(states) : null;
  const open = off ? p.variants : p.variants.filter((_, i) => states[i] === undefined || orderable(states[i]));
  const openUnits = units.filter((v) => open.includes(v));
  const food = !p.isVet && /^(chat|chien)\/alimentation\//.test(p.category);
  const readFormats = () => foodFormats(p).map((f): FoodFormat => { const a = builtState(f.s); return a === undefined || orderable(a) ? f : { ...f, off: true }; });
  return {
    id: p.id, slug: p.slug, name: p.name, brand: p.brand, brandSlug: p.brandSlug, species: p.species,
    category: p.category, categoryName: p.categoryPath[p.categoryPath.length - 1], isVet: p.isVet,
    priceMin: Math.min(...open.map((v) => v.price)), priceMax: Math.max(...open.map((v) => v.price)), image: hasImage(p.image) ? p.image : null, alt: p.alt,
    variantCount: p.variants.length, singleSku: p.variants.length === 1 && !p.isVet ? p.variants[0].sku : null, // gamme vétérinaire : confirmation requise sur la fiche
    unitPriceMin: openUnits.length ? Math.min(...openUnits.map((v) => v.unitPrice!)) : null, unitLabel: !units.length ? null : kind === "ml" ? "L" : "kg",
    ...(units.length ? { units: units.map((v): [string, number] => [v.sku, v.qty!.value]) } : {}),
    ...(food ? { ...foodTags(p), f: readFormats() } : { lifeStage: p.attrs.lifeStage, dogSize: p.attrs.dogSize }),
    sterilised: p.attrs.sterilised && p.species.includes("chat"), // le filtre s'appelle « Chat stérilisé »
    rank: rank(p),
    ...(off ? { off } : open.length < p.variants.length ? { choices: open.length } : {}),
  };
}
/** Carte d'une page : sans les formats lus pour l'assistant, qui ne servent que dans cards.json. */
export const listCard = (p: Product): ShopCard => { const c = toCard(p); delete c.f; return c; };

/** Cartes d'une liste : notre sélection, puis les articles qu'on ne pouvait pas commander à la construction. */
export const cards = (list: Product[]) => list.map(listCard).sort((a, b) => Number(!!a.off) - Number(!!b.off) || b.rank - a.rank || a.name.localeCompare(b.name, "fr"));

export function complementsFor(p: Product, limit = 8): ShopCard[] {
  const targets = COMPLEMENTS[p.category] ?? [];
  const pool = products.filter(
    (x) => x.id !== p.id && targets.includes(x.category) && x.species.some((s) => p.species.includes(s)) && hasImage(x.image),
  );
  const perCat = new Map<string, ShopCard[]>();
  for (const c of cards(pool)) perCat.set(c.category, [...(perCat.get(c.category) ?? []), c]);
  const out: ShopCard[] = [];
  for (let i = 0; out.length < limit && i < 6; i++) for (const t of targets) { const x = perCat.get(t)?.[i]; if (x && out.length < limit) out.push(x); }
  return out;
}

/** Alternatives : même catégorie, même espèce (comparaison de gammes et de formats). */
export function alternativesFor(p: Product, limit = 8): ShopCard[] {
  return cards(products.filter((x) => x.id !== p.id && x.category === p.category && hasImage(x.image))).slice(0, limit);
}
