import { cards, getCategory, products, toCard, brands } from "./catalog";
import { hasImage } from "./media";
import type { Product, ProductCardData } from "./types";

const withPhoto = (list: Product[]) => list.filter((p) => hasImage(p.image));
const inCat = (path: string) => products.filter((p) => p.category === path || p.category.startsWith(path + "/"));

/** Mélange les catégories pour qu'une rangée ne montre pas dix fois le même rayon. */
function diversify(list: ProductCardData[], limit: number, perBrand = 2): ProductCardData[] {
  const byCat = new Map<string, ProductCardData[]>();
  for (const c of list) byCat.set(c.category, [...(byCat.get(c.category) ?? []), c]);
  const out: ProductCardData[] = [];
  const brandCount = new Map<string, number>();
  for (let i = 0; out.length < limit && i < 8; i++)
    for (const group of byCat.values()) {
      const c = group[i];
      if (!c || out.length >= limit) continue;
      const n = brandCount.get(c.brandSlug) ?? 0;
      if (n >= perBrand + i) continue;
      brandCount.set(c.brandSlug, n + 1);
      out.push(c);
    }
  return out;
}

export function homeData() {
  const cat = diversify(cards(withPhoto(products.filter((p) => p.species.includes("chat") && !p.isVet && p.category.startsWith("chat/")))), 10);
  const dog = diversify(cards(withPhoto(products.filter((p) => p.species.includes("chien") && !p.isVet && p.category.startsWith("chien/")))), 10);
  const vet = diversify(cards(withPhoto(products.filter((p) => p.isVet))), 4, 2);

  const pick = (pred: (p: Product) => boolean) => { const p = cards(withPhoto(products.filter(pred)))[0]; return p ?? null; };
  const hero = [
    pick((p) => p.brandSlug === "royal-canin" && p.category === "chat/alimentation/croquettes"),
    pick((p) => p.brandSlug === "josera" && p.category === "chien/alimentation/croquettes"),
    pick((p) => p.brandSlug === "inaba"),
  ].filter(Boolean) as ProductCardData[];

  const popular = [
    ["chat/alimentation/croquettes", "Croquettes chat"],
    ["chien/alimentation/croquettes", "Croquettes chien"],
    ["chat/litieres-et-accessoires", "Litières"],
    ["chat/arbres-a-chat-et-griffoirs", "Arbres à chat"],
    ["chien/friandises-et-os-a-macher", "Friandises chien"],
    ["chien/colliers-harnais-et-laisses", "Harnais & laisses"],
    ["chat/alimentation/patees", "Pâtées chat"],
    ["chien/couchage", "Couchages"],
  ].map(([path, label]) => {
    const first = cards(withPhoto(inCat(path)))[0];
    return { path, label, count: getCategory(path)?.count ?? 0, image: first?.image ?? null };
  }).filter((c) => c.count > 0);

  const selection = diversify(cards(withPhoto(products.filter((p) => !p.isVet))), 10, 1);
  const topBrands = brands.filter((b) => !b.generic).slice(0, 12);
  return { cat, dog, vet, hero, popular, selection, topBrands, total: products.length, toCard };
}
