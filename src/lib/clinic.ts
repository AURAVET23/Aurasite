import fs from "node:fs";
import path from "node:path";
import { site } from "./config";

/** Ce que le site affirme sur la clinique. Tout vient d'une source vérifiable : rien n'est ajouté pour « faire bien ».
 *  Pour enrichir (équipe, horaires, équipements), compléter ici une fois les informations confirmées par la clinique. */
export const clinic = {
  name: site.clinic,
  city: "Hammamet",
  /** Activités que la clinique décrit elle-même dans ses offres d'emploi publiques. */
  services: ["Consultations", "Soins", "Chirurgie"],
};

/** Photos de la clinique à faire défiler sur l'accueil : tout fichier image déposé dans public/media/clinique/.
 *  Dossier vide ou absent : la section s'affiche sans diaporama. Seules de vraies photos de la clinique y ont leur place. */
export function clinicPhotos(): string[] {
  const dir = path.join(process.cwd(), "public/media/clinique");
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => /\.(webp|jpe?g|png)$/i.test(f)).sort().map((f) => `/media/clinique/${f}`);
}
