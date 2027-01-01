import { asset } from "@/lib/config";

/** Le chat et le chien de la boutique, détourés (fond transparent), en deux tailles. Photos d'origine : design/photos-origine.
 *  `data-carte` : la profondeur de la photo (clair = près), pour tourner la tête (lib/relief). */
export type Animal = "chat" | "chien";
/** `cou` : axe du cou (x), où il commence sous la tête et où il finit (y), et profondeur de l'axe ; en parts de la photo. */
const CUTOUTS = { chat: { w: 557, s: 390, cou: "0.5 0.32 0.47 0.55" }, chien: { w: 606, s: 424, cou: "0.69 0.27 0.42 0.5" } } as const;
export function petCutout(animal: Animal) {
  const { w, s, cou } = CUTOUTS[animal], file = (x: string) => asset(`/media/site/${animal}-porte${x}.webp`);
  return { src: file(""), srcSet: `${file("-s")} ${s}w, ${file("")} ${w}w`, width: w, height: 1000, "data-carte": asset(`/media/site/${animal}-relief.webp`), "data-cou": cou };
}
