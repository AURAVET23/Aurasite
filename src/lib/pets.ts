import { asset } from "@/lib/config";

/** Le chat et le chien de la boutique, détourés (fond transparent), en deux tailles. Photos d'origine : design/photos-origine.
 *  `data-carte` : la profondeur de la photo (clair = près), pour le relief au défilement (lib/relief). */
export type Animal = "chat" | "chien";
const CUTOUTS = { chat: { w: 557, s: 390 }, chien: { w: 606, s: 424 } } as const;
export function petCutout(animal: Animal) {
  const { w, s } = CUTOUTS[animal], file = (x: string) => asset(`/media/site/${animal}-porte${x}.webp`);
  return { src: file(""), srcSet: `${file("-s")} ${s}w, ${file("")} ${w}w`, width: w, height: 1000, "data-carte": asset(`/media/site/${animal}-relief.webp`) };
}
