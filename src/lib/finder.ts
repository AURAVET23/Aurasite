/** Choix d'un aliment selon le profil de l'animal : règles partagées par l'assistant (« Trouver la bonne alimentation »)
 *  et par les suggestions personnalisées. On ne retient que ce que la fiche ou le libellé du format dit explicitement ;
 *  dans le doute, un format n'est pas proposé. */
import type { Product, ProductCardData } from "./types";
import { sells, unitPrice } from "./availability";
import type { Live } from "./live";
import type { ShopCard } from "./catalog";
import type { Pet } from "./backend/types";

export type FinderAnswers = { animal?: "chat" | "chien"; age?: string; taille?: string; sterilise?: string; type?: string; besoin?: string };

/** Un format d'aliment et l'animal auquel il s'adresse. */
export interface FoodFormat {
  s: string; // SKU
  l: string; // libellé
  p: number; // prix, en millimes
  a: string[]; // âges ; aucun = l'aliment n'en dit rien, il s'adresse à l'adulte
  t: string[]; // tailles de chien ; aucune = l'aliment n'en dit rien, il va à toutes
  n: string[]; // besoins particuliers
  st: boolean; // réservé à l'animal stérilisé
  off?: true; // ne pouvait pas être commandé à la construction du site
}

type Rules = [string, RegExp][];
const said = (rules: Rules, text: string): string[] => rules.filter(([, rx]) => rx.test(text)).map(([k]) => k);

/** Aliments conçus pour une seule race : ils ne conviennent qu'à elle, donc jamais proposés à un autre animal.
 *  Le chien géant (plus de 45 kg) suit la même règle : l'assistant ne distingue pas les géants des grands chiens. */
const BREEDS: Rules = [
  ["Chihuahua", /chihuahua/i], ["Yorkshire", /yorkshire/i], ["Bouledogue français", /bouledogue|bulldog/i], ["Berger allemand", /berger allemand|german shepherd/i],
  ["Golden retriever", /golden retriever/i], ["Labrador", /labrador/i], ["Rottweiler", /rottweiler/i], ["Carlin", /carlin|\bpug\b/i], ["Bichon maltais", /bichon|maltais/i],
  ["Spitz nain", /pomeranian|spitz/i], ["West Highland", /west highland|westie/i], ["Jack Russell", /jack russell/i], ["Shih Tzu", /shih ?tzu/i], ["Caniche", /caniche|poodle/i],
  ["Chien géant", /\bgiant\b|g[ée]ant/i],
  ["Teckel", /teckel|dachshund/i], ["Boxer", /\bboxer\b/i], ["Beagle", /beagle/i], ["Cocker", /cocker/i], ["Cavalier King Charles", /cavalier/i],
  ["Persan", /persan|persian/i], ["Maine Coon", /maine coon/i], ["British Shorthair", /british/i], ["Siamois", /siamois|siamese/i], ["Ragdoll", /ragdoll/i], ["Sphynx", /sphynx/i], ["Bengal", /bengal/i], ["Norvégien", /norv[ée]gien|norwegian/i],
];
const breedOf = (name: string): string | null => said(BREEDS, name)[0] ?? null;

/** Formules répondant à un besoin particulier. Elles ne sont proposées que si ce besoin est choisi. */
const NEEDS: Rules = [
  ["digestion", /digest|sensible|\bsensi\b|sensitive/i],
  ["poids", /\blight(ness)?\b|\bl[ée]ger\b|weight|surpoids|appetite control|satiety/i],
  ["pelage", /\bhair\b|\bskin\b|pelage|\bpeau\b/i],
  ["appetit", /exigent|difficile|savour|fussy/i],
  ["urinaire", /urinary|urinaire/i],
];
/** « ALL Sizes » et « All Breeds » valent pour les trois tailles. « Robusto » : la recette Ciuffi pour grands chiens. */
const SIZES: Rules = [
  ["mini", /\b(mini|small|all (sizes|breeds))\b/i], ["medium", /\b(medium|moyen|all (sizes|breeds))\b/i], ["maxi", /\b(maxi|large|robusto|all (sizes|breeds))\b/i],
];
const STERILISED: Rules = [["oui", /st[ée]rili[sz]/i]];
/** « 7+ » et « 8+ » sont des âges ; « 10+2 kg » est un poids. */
const ages = (young: string): Rules => [
  [young, /\b(kitten|chatons?|puppy|chiots?|junior|kids|starter|babycat|babydog)\b/i],
  ["adulte", /\badulte?s?\b/i],
  ["senior", /\b(senior|mature|ageing)\b|(^|\D)([789]|1[0-2])\+(?!\d)/i],
];
/** Jamais suggérés : les aliments diététiques, à donner sur avis vétérinaire, et ceux du sevrage (quelques semaines de la
 *  vie d'un petit, ou sa mère), que la question sur l'âge ne permet pas de reconnaître. */
const NEVER = /di[ée]t[ée]tique|\bhelp\b|kidney|starter|babycat|babydog/i;

/** Lecture d'un aliment, format par format : ce que dit le libellé, sinon ce que dit le nom de la fiche. */
function readFood(p: Product): (FoodFormat & { sure: boolean })[] {
  // Un nom qui énumère ses formules (« Digestive, Light ou Exigent ») : un mot repris par un libellé ne vaut que pour lui.
  const listed = /&|,| ou /.test(p.name);
  const read = (rules: Rules, label: string, named: string[]) => {
    const own = said(rules, label);
    if (own.length) return own;
    return listed ? named.filter((k) => !p.variants.some((v) => said(rules, v.label).includes(k))) : named;
  };
  const AGES = ages(p.category.startsWith("chat/") ? "chaton" : "chiot");
  return p.variants.map((v) => {
    const age = said(AGES, v.label);
    return {
      s: v.sku, l: v.label, p: v.price, a: age.length ? age : p.attrs.lifeStage,
      t: read(SIZES, v.label, p.attrs.dogSize), n: read(NEEDS, v.label, said(NEEDS, p.name)), st: read(STERILISED, v.label, said(STERILISED, p.name)).length > 0,
      // Le nom cite plusieurs âges et le libellé aucun : on ne sait pas auquel le format s'adresse.
      sure: (age.length > 0 || p.attrs.lifeStage.length < 2) && !NEVER.test(`${p.name} ${v.label}`),
    };
  });
}
/** Formats que l'assistant peut proposer (aucun pour un aliment de race). */
export const foodFormats = (p: Product): FoodFormat[] => (breedOf(p.name) ? [] : readFood(p).flatMap(({ sure, ...f }) => (sure ? [f] : [])));
/** Âges et tailles d'une fiche d'aliment, pour les filtres du rayon : il suffit qu'un format y réponde. */
export function foodTags(p: Product): { lifeStage: string[]; dogSize: string[] } {
  const formats = readFood(p), any = (order: string[], key: "a" | "t") => order.filter((k) => formats.some((f) => f[key].includes(k)));
  return { lifeStage: any(["chaton", "chiot", "adulte", "senior"], "a"), dogSize: any(["mini", "medium", "maxi"], "t") };
}
/** Besoins proposés pour chaque animal (ceux pour lesquels le catalogue a des aliments). */
export const NEED_OPTIONS: Record<"chat" | "chien", [string, string][]> = {
  chat: [["aucun", "Non, aucun"], ["digestion", "Digestion sensible"], ["poids", "Tendance au surpoids"], ["pelage", "Peau et pelage"], ["appetit", "Appétit difficile"], ["urinaire", "Confort urinaire"]],
  chien: [["aucun", "Non, aucun"], ["digestion", "Digestion sensible"], ["poids", "Tendance au surpoids"], ["appetit", "Appétit difficile"]],
};
/** Races pour lesquelles le catalogue propose un aliment dédié (pour orienter le client, pas pour le lui imposer). */
export function breedsWithFood(cards: ProductCardData[], animal: "chat" | "chien"): string[] {
  const out = new Set<string>();
  for (const c of cards) if (!c.isVet && c.category.startsWith(`${animal}/alimentation/`)) { const b = breedOf(c.name); if (b) out.add(b); }
  return [...out].sort((x, y) => x.localeCompare(y, "fr"));
}

/** Tranche d'âge d'un animal d'après sa date de naissance (adulte si elle n'est pas renseignée). */
export function ageOf(pet: Pick<Pet, "birthDate" | "species">, now = Date.now()): string {
  if (!pet.birthDate) return "adulte";
  const years = (now - new Date(pet.birthDate).getTime()) / (365.25 * 24 * 3600 * 1000);
  return years < 1 ? (pet.species === "chat" ? "chaton" : "chiot") : years >= 7 ? "senior" : "adulte";
}

/** Réponses déduites de la fiche d'un animal enregistré dans le compte. Ce qu'elle ne dit pas n'est pas supposé : la question
 *  reste ouverte. Le poids donne la taille d'un chien adulte ; celui d'un chiot ne dit rien de sa taille adulte. */
export function petAnswers(pet: Pick<Pet, "birthDate" | "species" | "sterilised" | "weightKg">): FinderAnswers {
  const a: FinderAnswers = { animal: pet.species };
  if (pet.birthDate) a.age = ageOf(pet);
  if (pet.species === "chat") { if (pet.sterilised != null) a.sterilise = pet.sterilised ? "oui" : "non"; }
  else if (a.age && a.age !== "chiot" && pet.weightKg) a.taille = pet.weightKg < 10 ? "mini" : pet.weightKg <= 25 ? "medium" : "maxi";
  return a;
}

/** Aliments du rayon (hors gamme vétérinaire) compatibles avec le profil, les plus précisément adaptés d'abord.
 *  Ce que le client a répondu explicitement pèse le plus : pour un chat stérilisé, les aliments « stérilisé »
 *  passent avant ceux qui conviennent simplement à un adulte.
 *  Une fiche est retenue si un format commandable convient : d'après `live` ou, tant que la base n'a pas répondu, d'après
 *  l'état du moment de la construction. Si elle en vend d'autres qui conviennent moins bien, ou pas du tout, la carte est
 *  resserrée sur les formats les mieux adaptés (`fits`).
 *  Jamais proposés : les aliments d'une race précise, les aliments diététiques, les formules de soin (surpoids,
 *  digestion…) quand le client n'a pas indiqué ce besoin, et ce qui vise une taille ou une stérilisation qu'on ignore. */
export function matchFoods<T extends ShopCard>(cards: T[], a: FinderAnswers, live: Live | null = null): T[] {
  if (!a.animal) return [];
  const type = a.type ?? "tout", age = a.age ?? "adulte";
  const need = a.besoin && a.besoin !== "aucun" ? a.besoin : null;
  const size = a.taille && a.taille !== "tous" ? a.taille : null;
  const open = (f: FoodFormat) => (live ? sells(live, f.s) : !f.off);
  /** Points d'un format, ou -1 s'il ne convient pas. */
  const score = (f: FoodFormat): number => {
    if (need ? !f.n.includes(need) : f.n.length) return -1;
    if (f.a.length ? !f.a.includes(age) : age !== "adulte") return -1;
    if (f.t.length && (size ? !f.t.includes(size) : f.t.length < SIZES.length)) return -1;
    if (f.st && a.sterilise !== "oui") return -1;
    return (f.a.length ? (age === "adulte" ? 1 : 3) : 0) + (size && f.t.length ? 4 : 0) + (f.st ? 4 : 0);
  };
  return cards
    .filter((c) => !c.isVet && c.category.startsWith(`${a.animal}/alimentation/`) && (type === "tout" || c.category.endsWith(`/${type}`)))
    .flatMap((c) => {
      const formats = (c.f ?? []).map((f) => ({ f, n: score(f) }));
      const n = Math.max(-1, ...formats.filter((x) => open(x.f)).map((x) => x.n));
      if (n < 0) return [];
      if (formats.length === c.variantCount && formats.every((x) => x.n === n)) return [{ c, n }];
      const fits = formats.filter((x) => x.n === n && open(x.f)).map((x) => x.f), prices = fits.map((f) => f.p);
      return [{ c: { ...c, fits, priceMin: Math.min(...prices), priceMax: Math.max(...prices), unitPriceMin: unitPrice(c, fits.map((f) => [f.s, f.p])) }, n }];
    })
    .sort((x, y) => y.n - x.n || y.c.rank - x.c.rank)
    .map((x) => x.c);
}

export const FINDER_KEYS: (keyof FinderAnswers)[] = ["animal", "age", "taille", "sterilise", "type", "besoin"];
export function finderQuery(a: FinderAnswers): string {
  const q = new URLSearchParams();
  for (const k of FINDER_KEYS) if (a[k]) q.set(k, a[k] as string);
  const s = q.toString();
  return s ? `?${s}` : "";
}
