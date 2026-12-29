import { shipping } from "./config";
import type { VariantIndexEntry } from "./types";
import type { CartLine } from "@/store/cart";

export interface CartTotals {
  lines: { sku: string; qty: number; entry: VariantIndexEntry; total: number }[];
  count: number;
  subtotal: number;
  /** Poids compté pour la livraison, en grammes ; null si un article sans poids n'est pas un petit colis ordinaire. */
  weight: number | null;
  /** Faux quand un article sans poids (petit colis ordinaire) compte pour 0 g : le poids affiché serait trompeur. */
  weightExact: boolean;
}

export function computeCart(lines: CartLine[], index: Record<string, VariantIndexEntry>): CartTotals {
  const out: CartTotals = { lines: [], count: 0, subtotal: 0, weight: 0, weightExact: true };
  for (const l of lines) {
    const entry = index[l.sku];
    if (!entry) continue;
    out.lines.push({ sku: l.sku, qty: l.qty, entry, total: entry.p * l.qty });
    out.count += l.qty;
    out.subtotal += entry.p * l.qty;
    // Sans poids connu : petit colis ordinaire (0 g, rien n'est inventé) ou, sinon, frais à confirmer.
    if (entry.w == null && entry.st) out.weightExact = false;
    out.weight = out.weight == null || (entry.w == null && !entry.st) ? null : out.weight + (entry.w ?? 0) * l.qty;
  }
  return out;
}

export type ShippingQuote =
  | { kind: "pickup"; amount: 0 }
  | { kind: "fixed"; amount: number }
  | { kind: "free"; amount: 0 }
  | { kind: "to-confirm"; amount: null; reason: "heavy" | "unknown-weight" };

/** Même règle que la fonction SQL quote_cart : grille au poids, sinon frais confirmés par l'équipe.
 *  La livraison n'est offerte (seuil d'achat) que si un tarif de la grille s'applique. */
export function quoteShipping(method: "delivery" | "pickup", totals: CartTotals): ShippingQuote {
  if (method === "pickup") return { kind: "pickup", amount: 0 };
  const weight = totals.weight;
  if (weight == null) return { kind: "to-confirm", amount: null, reason: "unknown-weight" };
  const tier = shipping.tiers.find((t) => weight <= t.maxGrams);
  if (!tier) return { kind: "to-confirm", amount: null, reason: "heavy" };
  if (shipping.freeThresholdMillimes != null && totals.subtotal >= shipping.freeThresholdMillimes) return { kind: "free", amount: 0 };
  return { kind: "fixed", amount: tier.millimes };
}
