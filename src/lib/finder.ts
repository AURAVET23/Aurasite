/** Choix d'un aliment selon le profil de l'animal : règles partagées par l'assistant (« Trouver la bonne alimentation »)
 *  et par les suggestions personnalisées. On ne retient que ce que la fiche produit dit explicitement. */
import type { ProductCardData } from "./types";
import type { Pet } from "./backend/types";

export type FinderAnswers = { animal?: "chat" | "chien"; age?: string; taille?: string; sterilise?: string; type?: string };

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
 *  passent avant ceux qui conviennent simplement à un adulte. */
export function matchFoods<T extends ProductCardData>(cards: T[], a: FinderAnswers): T[] {
  if (!a.animal) return [];
  const type = a.type ?? "tout";
  return cards
    .filter((c) => !c.isVet && c.species.includes(a.animal!) && c.category.startsWith(`${a.animal}/alimentation/`) && (type === "tout" || c.category.endsWith(`/${type}`)))
    .map((c) => {
      let score = 0, ok = true;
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

export const FINDER_KEYS: (keyof FinderAnswers)[] = ["animal", "age", "taille", "sterilise", "type"];
export function finderQuery(a: FinderAnswers): string {
  const q = new URLSearchParams();
  for (const k of FINDER_KEYS) if (a[k]) q.set(k, a[k] as string);
  const s = q.toString();
  return s ? `?${s}` : "";
}
