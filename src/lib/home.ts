import { cards, getCategory, products, listCard, brands, type ShopCard } from "./catalog";
import { hasImage } from "./media";
import type { Product } from "./types";

const withPhoto = (list: Product[]) => list.filter((p) => hasImage(p.image));
const inCat = (path: string) => products.filter((p) => p.category === path || p.category.startsWith(path + "/"));

/** Mélange les catégories pour qu'une rangée ne montre pas dix fois le même rayon. */
function diversify(list: ShopCard[], limit: number, perBrand = 2): ShopCard[] {
  const byCat = new Map<string, ShopCard[]>();
  for (const c of list) byCat.set(c.category, [...(byCat.get(c.category) ?? []), c]);
  const out: ShopCard[] = [];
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

/** Rangées de l'accueil : composées à la main, besoin par besoin, et non tirées d'un classement automatique.
 *  Règles suivies : des produits qui conviennent au plus grand nombre (ni aliment de race, ni aliment diététique,
 *  ni matériel de dressage), une seule fiche par besoin, les marques de référence du rayon, et des prix d'entrée
 *  à côté des produits phares. Aucune donnée de vente n'est supposée : ce n'est pas un palmarès.
 *  Une fiche retirée du catalogue ou sans photo est sautée ; la rangée se complète alors avec le classement du rayon. */
const SELECTION = [
  "royal-canin-sterilised-croquettes-et-patee-pour-chat-sterilise", // le repas du chat adulte
  "josera-adult-poulet-et-riz-croquettes-pour-chien-adulte", // le repas du chien adulte
  "vancat-compact-litiere-agglomerante-pour-chat", // la litière, l'achat qui revient le plus souvent
  "julius-k9-harnais-idc-pour-chien", // la sortie : le harnais de référence
  "inaba-churu-friandises-cremeuses-pour-chat-4-tubes", // la friandise du chat
  "beaphar-hygiene-dentaire-sticks-et-friandises-haleine-fraiche-pour-chien", // la friandise utile du chien
  "felican-basico-arbre-a-chat-compact", // griffer et grimper, à prix d'entrée
  "flexi-new-classic-laisse-retractable-pour-chien", // la laisse de tous les jours
  "miglior-gatto-patee-en-barquette-pour-chat-100-g", // la pâtée à petit prix
  "beaphar-shampooing-doux-chien-et-chat-250-ml", // l'hygiène, pour les deux
  "felican-sleeper-coussin-pour-chien-et-chat", // en réserve : le couchage
  "felican-gipsy-cage-de-transport-pour-chat-et-petit-chien", // en réserve : le transport
];
/** Le parcours d'un chat : manger, la litière, griffer, jouer, boire, dormir. Sans redite avec « Notre sélection ». */
const CAT_ROW = [
  "royal-canin-kitten-croquettes-pour-chaton",
  "royal-canin-patee-pour-chat-adulte-sachets-12-x-85-g",
  "felicat-super-white-litiere-agglomerante-pour-chat",
  "felican-birba-bac-a-litiere-pour-chat-et-kit-chaton",
  "inaba-churu-bites-friandises-fourrees-pour-chat",
  "felican-grey-line-arbre-a-chat-design-gris",
  "felican-canne-a-peche-pour-chat-jouet-plumeau-interactif",
  "felican-fontaine-a-eau-pour-chat-tulipe-1-7-l",
  "charlotte-littlenest-coussin-tapis-et-tipi",
  "felican-gipsy-cage-de-transport-pour-chat-et-petit-chien",
];
/** Le parcours d'un chien : manger, récompenser, sortir, jouer, dormir, laver. Sans redite avec « Notre sélection ». */
const DOG_ROW = [
  "royal-canin-mini-adult-croquettes-et-patee-pour-petit-chien",
  "royal-canin-medium-puppy-croquettes-pour-chiot-de-taille-moyenne",
  "miglior-cane-patee-en-boite-pour-chien-405-g",
  "inaba-churu-friandises-cremeuses-pour-chien-8-tubes",
  "felican-os-a-macher-pour-chien",
  "camon-harnais-ajustable-doublepremium-pour-chien",
  "julius-k9-collier-color-et-gray-pour-chien",
  "felican-go-fetch-jouets-corde-et-balle-pour-chien",
  "felican-sleeper-coussin-pour-chien-et-chat",
  "beaphar-shampooing-pour-chien-250-ml",
];
const bySlug = new Map(products.map((p) => [p.slug, p]));
/** Cartes montrées par rangée, et cartes de réserve : elles prennent la place des articles qui ne sont plus en stock. */
export const ROW = 10, SPARE = 3, VET = 4;
function composed(slugs: string[], fallback: ShopCard[], limit = ROW + SPARE): ShopCard[] {
  const out = slugs.map((s) => bySlug.get(s)).filter((p): p is Product => !!p && !p.isVet && hasImage(p.image)).slice(0, limit).map(listCard);
  for (const c of fallback) { if (out.length >= limit) break; if (!out.some((x) => x.id === c.id)) out.push(c); }
  return out;
}

export function homeData() {
  const cat = composed(CAT_ROW, diversify(cards(withPhoto(products.filter((p) => p.species.includes("chat") && !p.isVet && p.category.startsWith("chat/")))), ROW + SPARE));
  const dog = composed(DOG_ROW, diversify(cards(withPhoto(products.filter((p) => p.species.includes("chien") && !p.isVet && p.category.startsWith("chien/")))), ROW + SPARE));
  const vet = diversify(cards(withPhoto(products.filter((p) => p.isVet))), VET + SPARE, 2);

  const pick = (pred: (p: Product) => boolean) => { const p = cards(withPhoto(products.filter(pred)))[0]; return p ?? null; };
  const hero = [
    pick((p) => p.brandSlug === "royal-canin" && p.category === "chat/alimentation/croquettes"),
    pick((p) => p.brandSlug === "josera" && p.category === "chien/alimentation/croquettes"),
    pick((p) => p.brandSlug === "inaba"),
  ].filter(Boolean) as ShopCard[];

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

  // « Acheter par besoin » : entrées vers les rayons d'alimentation déjà filtrés. Un besoin n'apparaît
  // que si au moins trois fiches du catalogue y répondent explicitement.
  const food = (species: "chat" | "chien") => cards(products.filter((p) => !p.isVet && p.category.startsWith(`${species}/alimentation/`)));
  const needs = ([
    ["Chaton", "/chat/alimentation/?life=chaton", food("chat").filter((p) => p.lifeStage.includes("chaton"))],
    ["Chat stérilisé", "/chat/alimentation/?flags=sterilise", food("chat").filter((p) => p.sterilised)],
    ["Chiot", "/chien/alimentation/?life=chiot", food("chien").filter((p) => p.lifeStage.includes("chiot"))],
    ["Petit chien", "/chien/alimentation/?size=mini", food("chien").filter((p) => p.dogSize.includes("mini"))],
    ["Grand chien", "/chien/alimentation/?size=maxi", food("chien").filter((p) => p.dogSize.includes("maxi"))],
    ["Chien senior", "/chien/alimentation/?life=senior", food("chien").filter((p) => p.lifeStage.includes("senior"))],
    ["Chat senior", "/chat/alimentation/?life=senior", food("chat").filter((p) => p.lifeStage.includes("senior"))],
  ] as [string, string, ShopCard[]][]).filter(([, , list]) => list.length >= 3).map(([label, href, list]) => ({ label, href, count: list.length }));

  const selection = composed(SELECTION, diversify(cards(withPhoto(products.filter((p) => !p.isVet))), ROW + SPARE, 1));
  const topBrands = brands.filter((b) => !b.generic).slice(0, 12);
  return { cat, dog, vet, hero, popular, needs, selection, topBrands, total: products.length };
}
