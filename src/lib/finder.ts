/** Choix d'un aliment selon le profil de l'animal : règles partagées par l'assistant (« Trouver la bonne alimentation »)
 *  et par les suggestions personnalisées. On ne retient que ce que la fiche produit dit explicitement. */
import type { ProductCardData } from "./types";
import type { Pet } from "./backend/types";

export type FinderAnswers = { animal?: "chat" | "chien"; age?: string; taille?: string; sterilise?: string; type?: string; besoin?: string };

/** Aliments conçus pour une seule race : ils ne conviennent qu'à elle, donc jamais proposés à un autre animal. */
const BREEDS: [string, RegExp][] = [
  ["Chihuahua", /chihuahua/i], ["Yorkshire", /yorkshire/i], ["Bouledogue français", /bouledogue|bulldog/i], ["Berger allemand", /berger allemand|german shepherd/i],
  ["Golden retriever", /golden retriever/i], ["Labrador", /labrador/i], ["Rottweiler", /rottweiler/i], ["Carlin", /carlin|\bpug\b/i], ["Bichon maltais", /bichon|maltais/i],
  ["Spitz nain", /pomeranian|spitz/i], ["West Highland", /west highland|westie/i], ["Jack Russell", /jack russell/i], ["Shih Tzu", /shih ?tzu/i], ["Caniche", /caniche|poodle/i],
  ["Teckel", /teckel|dachshund/i], ["Boxer", /\bboxer\b/i], ["Beagle", /beagle/i], ["Cocker", /cocker/i], ["Cavalier King Charles", /cavalier/i],
  ["Persan", /persan|persian/i], ["Maine Coon", /maine coon/i], ["British Shorthair", /british/i], ["Siamois", /siamois|siamese/i], ["Ragdoll", /ragdoll/i], ["Sphynx", /sphynx/i], ["Bengal", /bengal/i], ["Norvégien", /norv[ée]gien|norwegian/i],
];
export const breedOf = (name: string): string | null => BREEDS.find(([, rx]) => rx.test(name))?.[0] ?? null;

/** Formules répondant à un besoin particulier, d'après le nom de la fiche. Elles ne sont proposées que si ce besoin est choisi. */
const NEEDS: Record<string, RegExp> = {
  digestion: /digest|sensible|\bsensi\b|sensitive/i,
  poids: /\blight\b|weight|surpoids|appetite control|satiety/i,
  pelage: /\bhair\b|\bskin\b|pelage|\bpeau\b/i,
  appetit: /exigent|difficile|savour|fussy/i,
  urinaire: /urinary|urinaire/i,
};
export const needsOf = (name: string): string[] => Object.keys(NEEDS).filter((k) => NEEDS[k].test(name));
/** Aliments diététiques : à donner sur avis vétérinaire, jamais suggérés par l'assistant. */
const DIETETIC = /di[ée]t[ée]tique|\bhelp\b/i;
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

/** Réponses déduites de la fiche d'un animal enregistré dans le compte. */
export function petAnswers(pet: Pick<Pet, "birthDate" | "species" | "sterilised">): FinderAnswers {
  return { animal: pet.species, age: ageOf(pet), ...(pet.species === "chat" ? { sterilise: pet.sterilised ? "oui" : "non" } : {}) };
}

/** Aliments du rayon (hors gamme vétérinaire) compatibles avec le profil, les plus précisément adaptés d'abord.
 *  Ce que le client a répondu explicitement pèse le plus : pour un chat stérilisé, les aliments « stérilisé »
 *  passent avant ceux qui conviennent simplement à un adulte.
 *  Jamais proposés : les aliments d'une race précise, les aliments diététiques, et les formules de soin
 *  (surpoids, digestion…) quand le client n'a pas indiqué ce besoin. */
export function matchFoods<T extends ProductCardData>(cards: T[], a: FinderAnswers): T[] {
  if (!a.animal) return [];
  const type = a.type ?? "tout";
  const need = a.besoin && a.besoin !== "aucun" ? a.besoin : null;
  return cards
    .filter((c) => !c.isVet && c.species.includes(a.animal!) && c.category.startsWith(`${a.animal}/alimentation/`) && (type === "tout" || c.category.endsWith(`/${type}`)))
    .filter((c) => !breedOf(c.name) && !DIETETIC.test(c.name))
    .map((c) => {
      let score = 0, ok = true;
      const special = needsOf(c.name);
      if (need) { if (special.includes(need)) score += 5; else ok = false; } else if (special.length) ok = false;
      if (a.age && a.age !== "adulte") { if (c.lifeStage.includes(a.age)) score += 3; else ok = false; }
      else if (c.lifeStage.includes("adulte")) score += 1; else if (c.lifeStage.length) ok = false;
      if (a.animal === "chien" && a.taille && a.taille !== "tous") { if (c.dogSize.includes(a.taille)) score += 4; else if (c.dogSize.length) ok = false; }
      if (a.animal === "chat") { if (a.sterilise === "oui" && c.sterilised) score += 4; if (a.sterilise === "non" && c.sterilised) ok = false; }
      return { c, score, ok };
    })
    .filter((x) => x.ok)
    .sort((x, y) => y.score - x.score || y.c.rank - x.c.rank)
    .map((x) => x.c);
}

export const FINDER_KEYS: (keyof FinderAnswers)[] = ["animal", "age", "taille", "sterilise", "type", "besoin"];
export function finderQuery(a: FinderAnswers): string {
  const q = new URLSearchParams();
  for (const k of FINDER_KEYS) if (a[k]) q.set(k, a[k] as string);
  const s = q.toString();
  return s ? `?${s}` : "";
}
