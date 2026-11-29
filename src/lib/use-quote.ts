"use client";
import { useEffect, useState } from "react";
import { backend, type DeliveryMethod, type Quote } from "./backend";
import type { CartLine } from "@/store/cart";

/** Devis du panier, recalculé (avec un court délai) à chaque changement de contenu, de mode ou de code promo. */
export function useQuote(lines: CartLine[], deliveryMethod: DeliveryMethod, governorate: string, promoCode: string): { quote: Quote | null; loading: boolean } {
  const [state, setState] = useState<{ quote: Quote | null; loading: boolean }>({ quote: null, loading: true });
  const key = JSON.stringify([lines.map((l) => [l.sku, l.qty]), deliveryMethod, governorate, promoCode]);
  useEffect(() => {
    if (!lines.length) { setState({ quote: null, loading: false }); return; }
    let alive = true;
    setState((s) => ({ ...s, loading: true }));
    const t = setTimeout(() => {
      backend.quote({ items: lines.map((l) => ({ sku: l.sku, qty: l.qty })), deliveryMethod, governorate, promoCode })
        .then((quote) => alive && setState({ quote, loading: false }))
        .catch(() => alive && setState({ quote: null, loading: false }));
    }, 200);
    return () => { alive = false; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return state;
}
