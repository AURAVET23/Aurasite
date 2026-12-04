import data from "../../data/image-twins.json";
import { hasImage } from "./media";

/** Photos d'une même fiche qui montrent la même image (`twins`) ou le même modèle dans une autre mesure (`thumbs`).
 *  Produit par `scripts/build_image_twins.py`. Sert à ne pas répéter la même vignette sous la grande photo. */
const twins = data.twins as Record<string, string>;
const thumbs = data.thumbs as Record<string, string>;

/** Vignettes à montrer sous la grande photo : une par image réellement différente, et une seule par couleur ou par modèle. */
export function galleryThumbs(gallery: string[]): string[] {
  return [...new Set(gallery.filter(hasImage).filter((f) => !(f in twins) && !(f in thumbs)))];
}
/** Pour une fiche : photo à afficher quand un format est choisi (`shown`) et vignette qui la représente (`thumb`). */
export function galleryMaps(gallery: string[]): { shown: Record<string, string>; thumb: Record<string, string> } {
  const shown: Record<string, string> = {}, thumb: Record<string, string> = {};
  for (const f of gallery) {
    const kept = twins[f] ?? f;
    if (kept !== f) shown[f] = kept;
    const t = thumbs[kept] ?? kept;
    if (t !== f) thumb[f] = t;
    if (t !== kept) thumb[kept] = t;
  }
  return { shown, thumb };
}
