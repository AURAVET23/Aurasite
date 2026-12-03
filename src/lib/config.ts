/** Paramètres de la boutique. Les valeurs « à confirmer » ne sont jamais inventées :
 *  tant qu'elles valent null, l'interface n'affiche pas l'information correspondante. */
export const site = {
  name: "AURA PET SHOP",
  tagline: "L'animalerie en ligne des chats et des chiens en Tunisie",
  url: (process.env.NEXT_PUBLIC_SITE_URL || "").replace(/\/$/, ""),
  noindex: process.env.NEXT_PUBLIC_NOINDEX !== "false",
  locale: "fr-TN",
  clinic: "AURA Clinique Vétérinaire Hammamet",
  pickupCity: "Hammamet",
  /** Formulation imposée pour la nutrition vétérinaire. */
  vetMention: "Nutrition vétérinaire – sous l’accompagnement d’AURA Clinique Vétérinaire Hammamet.",
  whatsapp: process.env.NEXT_PUBLIC_WHATSAPP || null, // ex. 216XXXXXXXX
  phone: process.env.NEXT_PUBLIC_PHONE || null,
  email: process.env.NEXT_PUBLIC_EMAIL || null,
  address: process.env.NEXT_PUBLIC_ADDRESS || null,
  /** Identité légale de l'exploitant. Chaque ligne n'apparaît sur le site que si elle est renseignée. */
  legal: {
    name: process.env.NEXT_PUBLIC_LEGAL_NAME || null,
    form: process.env.NEXT_PUBLIC_LEGAL_FORM || null,
    rne: process.env.NEXT_PUBLIC_LEGAL_RNE || null,
    taxId: process.env.NEXT_PUBLIC_LEGAL_TAX_ID || null,
    publisher: process.env.NEXT_PUBLIC_LEGAL_PUBLISHER || null,
  },
  social: {
    facebook: process.env.NEXT_PUBLIC_FACEBOOK || null,
    instagram: process.env.NEXT_PUBLIC_INSTAGRAM || null,
    tiktok: process.env.NEXT_PUBLIC_TIKTOK || null,
  },
};

/** Sous-dossier éventuel du site (adresse de test GitHub Pages : « /aurasite »). Vide en production. */
export const basePath = (process.env.NEXT_PUBLIC_BASE_PATH || "").replace(/\/$/, "");
/** Chemin d'un fichier statique (image, données) ou d'une page hors routeur, sous-dossier compris. */
export const asset = (path: string): string => basePath + path;

export const shipping = {
  /** Tarif de référence : 9 DT pour les colis de moins de 5 kg (à confirmer avant publication). */
  standardMillimes: 9000,
  standardMaxGrams: 5000,
  /** Seuil de livraison offerte : non défini tant que la rentabilité n'est pas validée. */
  freeThresholdMillimes: null as number | null,
};

export const supabaseConfig = {
  url: process.env.NEXT_PUBLIC_SUPABASE_URL || "",
  anonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "",
};
/** Sans clé Supabase, le site tourne en mode démonstration (commandes et comptes simulés localement). */
export const isDemo = !supabaseConfig.url || !supabaseConfig.anonKey;

export const GOVERNORATES = [
  "Ariana", "Béja", "Ben Arous", "Bizerte", "Gabès", "Gafsa", "Jendouba", "Kairouan", "Kasserine", "Kébili",
  "Le Kef", "Mahdia", "La Manouba", "Médenine", "Monastir", "Nabeul", "Sfax", "Sidi Bouzid", "Siliana", "Sousse",
  "Tataouine", "Tozeur", "Tunis", "Zaghouan",
] as const;

export function whatsappLink(text: string): string | null {
  return site.whatsapp ? `https://wa.me/${site.whatsapp}?text=${encodeURIComponent(text)}` : null;
}
