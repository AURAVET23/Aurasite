export type Species = "chien" | "chat";

export type Block =
  | { type: "p" | "h"; text: string }
  | { type: "ul"; items: string[] };

export interface Variant {
  sku: string;
  label: string;
  ean: string | null;
  /** Prix en millimes (1 DT = 1000 millimes). */
  price: number;
  image: string | null;
  alt: string;
  qty?: { value: number; unit: "g" | "ml"; count: number };
  /** Prix au kg ou au litre, en millimes. */
  unitPrice?: number;
  color?: string;
  /** Présent quand le produit se choisit sur deux axes (couleur × taille). */
  axes?: { color: string; size: string };
}

export interface Product {
  id: string;
  slug: string;
  name: string;
  brand: string | null;
  brandSlug: string;
  species: Species[];
  category: string;
  categoryPath: string[];
  isVet: boolean;
  optionLabel: string | null;
  priceMin: number;
  priceMax: number;
  metaDescription: string;
  blocks: Block[];
  choices: string | null;
  format: string | null;
  tags: string[];
  image: string | null;
  alt: string;
  gallery: string[];
  guides: string[];
  attrs: { lifeStage: string[]; dogSize: string[]; sterilised: boolean };
  variants: Variant[];
}

export interface Category {
  path: string;
  slug: string;
  name: string;
  parent: string | null;
  depth: number;
  count: number;
}

export interface Brand {
  slug: string;
  name: string;
  count: number;
  generic: boolean;
}

/** Projection légère d'un produit pour les listes et la recherche. */
export interface ProductCardData {
  id: string;
  slug: string;
  name: string;
  brand: string | null;
  brandSlug: string;
  species: Species[];
  category: string;
  categoryName: string;
  isVet: boolean;
  priceMin: number;
  priceMax: number;
  image: string | null;
  alt: string;
  variantCount: number;
  /** SKU unique si le produit n'a qu'une variante (ajout rapide au panier). */
  singleSku: string | null;
  unitPriceMin: number | null;
  unitLabel: "kg" | "L" | null;
  lifeStage: string[];
  dogSize: string[];
  sterilised: boolean;
  rank: number;
}

/** Ligne d'index variantes (panier) : public/data/variants.json */
export interface VariantIndexEntry {
  s: string; // slug produit
  n: string; // nom produit
  l: string; // libellé variante
  p: number; // prix millimes
  i: string | null; // image
  w: number | null; // poids en g (null = inconnu)
  b: string | null; // marque
  v: boolean; // gamme vétérinaire
  c?: number | null; // prix barré (promotion en cours), lu en direct
  off?: boolean; // variante non commandable actuellement, lu en direct
}
