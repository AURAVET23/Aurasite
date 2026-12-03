import fs from "node:fs";
import path from "node:path";

/** Ce que le site affirme sur la clinique. Tout vient du dossier de présentation rédigé par la clinique elle-même
 *  (« Cahier des charges site web », mars 2026) et de sa plaque (horaires, téléphone) : rien n'est ajouté pour
 *  « faire bien ». Toute modification (horaires, équipements, équipe) doit venir de la clinique. */
export const clinic = {
  name: "AURA Clinique Vétérinaire Hammamet",
  city: "Hammamet",
  /** Lus sur la plaque de la clinique. */
  hours: "7j/7, de 9h à 20h",
  phone: "28 741 717",
  address: "avenue Assad Ibn El Fourat, route touristique, 8050 Hammamet",
  landmark: "en face du Radisson Blu",
  /** Fiche Google Maps de la clinique : la recherche par nom ouvre la fiche à jour. */
  mapsUrl: "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent("AURA Clinique Vétérinaire Hammamet"),
  vetMention: "Nutrition vétérinaire – sous l’accompagnement d’AURA Clinique Vétérinaire Hammamet.",
  tagline: "Une clinique vétérinaire moderne, humaine et bien équipée à Hammamet.",
  intro:
    "Aura Clinique Vétérinaire Hammamet a été pensée pour offrir aux animaux une médecine vétérinaire de qualité dans un environnement propre, moderne et rassurant. L'équipe accorde autant d'importance à la rigueur des soins qu'à la manière de les apporter : avec calme, clarté et attention.",
  /** Repères que la clinique met elle-même en avant. */
  proofs: [
    "Ouvert 7j/7, de 9h à 20h",
    "Urgences vétérinaires 24h/24 sur appel",
    "Radiographie numérique et échographie",
    "Analyses sanguines sur place – AURA Lab",
    "Chirurgie avec anesthésie gazeuse",
  ],
  services: [
    { key: "consultation", title: "Consultations et médecine préventive", text: "Médecine générale pour les chiens et les chats, suivi vaccinal, prévention antiparasitaire et bilans de santé." },
    { key: "imagerie", title: "Imagerie médicale", text: "Radiographie numérique et échographie, pour compléter l'examen clinique quand c'est nécessaire." },
    { key: "labo", title: "Analyses sur place – AURA Lab", text: "Hématologie et biochimie réalisées à la clinique, pour décider plus vite." },
    { key: "chirurgie", title: "Chirurgie et anesthésie gazeuse", text: "Des interventions menées avec une attention particulière à la sécurité anesthésique et au suivi post-opératoire." },
    { key: "hospitalisation", title: "Hospitalisation et suivi médical", text: "Surveillance, soins répétés et réévaluation régulière quand l'état de l'animal le demande." },
    { key: "urgences", title: "Urgences vétérinaires", text: "Une organisation qui permet d'évaluer, de stabiliser et d'orienter la prise en charge selon l'urgence." },
    { key: "identification", title: "Identification et voyage", text: "Identification électronique par puce et accompagnement pour certaines démarches liées au voyage." },
    { key: "dentisterie", title: "Dentisterie", text: "Évaluation de l'état bucco-dentaire, qui fait partie de la santé générale de l'animal." },
  ],
  plateau:
    "Grâce à son plateau technique, la clinique associe l'examen clinique à des analyses sur place, à la radiographie numérique et à l'échographie, afin d'orienter la prise en charge plus vite et avec plus de précision.",
  vet: {
    name: "Docteur Rania Labiadh",
    text: "Le Docteur Rania Labiadh assure une prise en charge fondée sur l'écoute, la qualité des soins et une réelle attention au confort de l'animal comme à la compréhension du propriétaire.",
  },
};

export type ClinicPhoto = { src: string; alt: string };

/** Photos de la clinique : tout fichier image déposé dans public/media/clinique/, dans l'ordre des noms.
 *  Le texte de remplacement de chaque photo se lit dans legendes.json (même dossier). Dossier vide : pas de diaporama.
 *  Seules de vraies photos de la clinique y ont leur place. */
export function clinicPhotos(): ClinicPhoto[] {
  const dir = path.join(process.cwd(), "public/media/clinique");
  if (!fs.existsSync(dir)) return [];
  const captions: Record<string, string> = fs.existsSync(path.join(dir, "legendes.json")) ? JSON.parse(fs.readFileSync(path.join(dir, "legendes.json"), "utf8")) : {};
  return fs.readdirSync(dir).filter((f) => /\.(webp|jpe?g|png)$/i.test(f) && !/-s\.webp$/i.test(f)).sort()
    .map((f) => ({ src: `/media/clinique/${f}`, alt: captions[f] ?? "AURA Clinique Vétérinaire Hammamet" }));
}

/** Vidéo de présentation de la clinique, si elle a été déposée (public/media/clinique/clinique.mp4 + affiche clinique-affiche.webp). */
export function clinicVideo(): { src: string; poster: string | null } | null {
  const dir = path.join(process.cwd(), "public/media/clinique");
  if (!fs.existsSync(path.join(dir, "video/clinique.mp4"))) return null;
  return { src: "/media/clinique/video/clinique.mp4", poster: fs.existsSync(path.join(dir, "video/affiche.webp")) ? "/media/clinique/video/affiche.webp" : null };
}
