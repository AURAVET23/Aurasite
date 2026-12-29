/** Paramètres de la boutique. Les valeurs « à confirmer » ne sont jamais inventées :
 *  tant qu'elles valent null, l'interface n'affiche pas l'information correspondante. */
export const site = {
  name: "AURA PET SHOP",
  tagline: "L'animalerie en ligne des chats et des chiens en Tunisie",
  url: (process.env.NEXT_PUBLIC_SITE_URL || "").replace(/\/$/, ""),
  noindex: process.env.NEXT_PUBLIC_NOINDEX !== "false",
  locale: "fr-TN",
  pickupCity: "Hammamet",
  /** Le retrait se fait à la clinique : c'est le nom à écrire, plutôt que la ville (demande du propriétaire). */
  pickupName: "Clinique vétérinaire AURA",
  /** Rappel affiché sur la gamme vétérinaire. */
  // Mention obligatoire de la gamme vétérinaire : à reprendre telle quelle, sans la reformuler.
  vetMention: "Nutrition vétérinaire – sous l’accompagnement d’AURA Clinique Vétérinaire Hammamet.",
  /** Conseil vétérinaire : la clinique qui accompagne la gamme vétérinaire. Citée seulement là où il est question
   *  de cette gamme ou d'un sujet de santé (voir `VetAdvice`), jamais sur l'accueil. */
  vetAdvisor: { name: "AURA Clinique Vétérinaire Hammamet", phone: "28 741 717" },
  whatsapp: process.env.NEXT_PUBLIC_WHATSAPP || null, // ex. 216XXXXXXXX
  /** Téléphone de la boutique. */
  phone: process.env.NEXT_PUBLIC_PHONE || "28 741 717",
  email: process.env.NEXT_PUBLIC_EMAIL || null,
  /** Adresse du point de retrait. */
  address: process.env.NEXT_PUBLIC_ADDRESS || "avenue Assad Ibn El Fourat, route touristique, 8050 Hammamet",
  /** Repère : plus parlant qu'un numéro de rue. */
  landmark: process.env.NEXT_PUBLIC_LANDMARK || "en face du Radisson Blu",
  /** Horaires du point de retrait et du téléphone. */
  hours: "7j/7, de 9h à 20h",
  /** Itinéraire : fiche Google Maps de la clinique, où se fait le retrait (ouvre l'application sur téléphone). */
  mapsUrl: process.env.NEXT_PUBLIC_MAPS_URL || "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent("AURA Clinique Vétérinaire Hammamet"),
  /** Identité légale de l'exploitant. Chaque ligne n'apparaît sur le site que si elle est renseignée. */
  legal: {
    name: process.env.NEXT_PUBLIC_LEGAL_NAME || null,
    form: process.env.NEXT_PUBLIC_LEGAL_FORM || null,
    rne: process.env.NEXT_PUBLIC_LEGAL_RNE || null,
    taxId: process.env.NEXT_PUBLIC_LEGAL_TAX_ID || null,
    publisher: process.env.NEXT_PUBLIC_LEGAL_PUBLISHER || null,
    /** Siège social : il peut différer de l'adresse du point de retrait, il n'est donc jamais déduit d'elle. */
    address: process.env.NEXT_PUBLIC_LEGAL_ADDRESS || null,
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
  /** Grille de livraison, la même que dans la base (shipping_rates). Au-dessus de 5 kg : tarif provisoire,
   *  repris du tarif public d'un transporteur tunisien en attendant le contrat du propriétaire. */
  tiers: [
    { maxGrams: 5000, millimes: 9000 },
    { maxGrams: 20000, millimes: 10700 },
    { maxGrams: 50000, millimes: 16050 },
  ],
  /** La grille en une phrase, pour les textes du site (mêmes montants que `tiers`). */
  summary: "9 DT jusqu'à 5 kg, 10,700 DT de 5 à 20 kg, 16,050 DT de 20 à 50 kg",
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

/** Lien d'appel : un numéro tunisien à 8 chiffres reçoit l'indicatif +216. */
export function telHref(phone: string): string {
  const d = phone.replace(/[^\d+]/g, "");
  return `tel:${/^\d{8}$/.test(d) ? "+216" + d : d}`;
}

export function whatsappLink(text: string): string | null {
  return site.whatsapp ? `https://wa.me/${site.whatsapp}?text=${encodeURIComponent(text)}` : null;
}
