import { shipping } from "./config";
import type { VariantIndexEntry } from "./types";
import type { CartLine } from "@/store/cart";

export interface CartTotals {
  lines: { sku: string; qty: number; entry: VariantIndexEntry; total: number }[];
  count: number;
  subtotal: number;
  /** Poids total en grammes, null si le poids d'au moins un article est inconnu. */
  weight: number | null;
}

export function computeCart(lines: CartLine[], index: Record<string, VariantIndexEntry>): CartTotals {
  const out: CartTotals = { lines: [], count: 0, subtotal: 0, weight: 0 };
  for (const l of lines) {
    const entry = index[l.sku];
    if (!entry) continue;
    out.lines.push({ sku: l.sku, qty: l.qty, entry, total: entry.p * l.qty });
    out.count += l.qty;
    out.subtotal += entry.p * l.qty;
    out.weight = out.weight == null || entry.w == null ? null : out.weight + entry.w * l.qty;
  }
  return out;
}

export type ShippingQuote =
  | { kind: "pickup"; amount: 0 }
  | { kind: "fixed"; amount: number }
  | { kind: "free"; amount: 0 }
  | { kind: "to-confirm"; amount: null; reason: "heavy" | "unknown-weight" };

/** Même règle que la fonction SQL quote_cart : 9 DT jusqu'à 5 kg, sinon frais confirmés par l'équipe. */
export function quoteShipping(method: "delivery" | "pickup", totals: CartTotals): ShippingQuote {
  if (method === "pickup") return { kind: "pickup", amount: 0 };
  if (shipping.freeThresholdMillimes != null && totals.subtotal >= shipping.freeThresholdMillimes) return { kind: "free", amount: 0 };
  if (totals.weight == null) return { kind: "to-confirm", amount: null, reason: "unknown-weight" };
  if (totals.weight > shipping.standardMaxGrams) return { kind: "to-confirm", amount: null, reason: "heavy" };
  return { kind: "fixed", amount: shipping.standardMillimes };
}
