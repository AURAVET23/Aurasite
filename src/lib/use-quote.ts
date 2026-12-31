"use client";
import { useEffect, useState } from "react";
import { backend, BackendError, type DeliveryMethod, type Quote, type QuoteInput } from "./backend";
import type { CartTotals } from "./cart-math";
import { loadLive } from "./live";
import type { CartLine } from "@/store/cart";

/** Une réponse qui n'arrive pas compte comme un échec : l'écran ne reste jamais en attente sans rien dire. */
export function within<T>(ms: number, answer: Promise<T>): Promise<T> {
  return Promise.race([answer, new Promise<never>((_, fail) => setTimeout(() => fail(new BackendError("Le service n'a pas répondu. Vérifiez votre connexion, puis réessayez.", "network")), ms))]);
}

/** Demande un devis, trois fois au plus si le réseau fait défaut. */
export async function askQuote(input: QuoteInput): Promise<Quote> {
  for (let n = 1; ; n++) {
    try { return await within(5000, backend.quote(input)); }
    catch (e) { if (n === 3) throw e; await new Promise((next) => setTimeout(next, n * 500)); }
  }
}

/** Sous-total à montrer : celui du devis, qui fait foi. En attendant sa réponse, ou s'il a écarté un article qui bloque la
 *  commande, la somme des articles encore en vente. */
export function shownSubtotal(quote: Quote | null, totals: CartTotals): number {
  return quote && !quote.errors.length ? quote.subtotal : totals.lines.reduce((n, l) => n + (l.entry.off ? 0 : l.total), 0);
}

/** Devis du panier, recalculé (avec un court délai) à chaque changement de contenu, de mode ou de code promo.
 *  `failed` : aucune réponse, les frais ne sont pas connus ; `retry` redemande le devis. */
export function useQuote(lines: CartLine[], totals: CartTotals | null, deliveryMethod: DeliveryMethod, governorate: string, promoCode: string): { quote: Quote | null; loading: boolean; failed: boolean; retry: () => void } {
  const [state, setState] = useState<{ quote: Quote | null; loading: boolean; failed: boolean }>({ quote: null, loading: true, failed: false });
  const [turn, setTurn] = useState(0);
  const key = JSON.stringify([lines.map((l) => [l.sku, l.qty]), deliveryMethod, governorate, promoCode, turn]);
  useEffect(() => {
    if (!lines.length) { setState({ quote: null, loading: false, failed: false }); return; }
    let alive = true;
    setState((s) => ({ ...s, loading: true, failed: false }));
    const t = setTimeout(() => {
      askQuote({ items: lines.map((l) => ({ sku: l.sku, qty: l.qty })), deliveryMethod, governorate, promoCode })
        .then((quote) => alive && setState({ quote, loading: false, failed: false }))
        .catch(() => alive && setState({ quote: null, loading: false, failed: true }));
    }, 200);
    return () => { alive = false; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  // Prix ou stock changé pendant la visite : le devis le sait déjà, les lignes affichées pas encore. On relit le catalogue.
  const { quote } = state, shown = totals != null;
  useEffect(() => {
    if (quote && totals && (quote.errors.length || quote.subtotal !== shownSubtotal(null, totals))) loadLive(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quote, shown]);
  return { ...state, retry: () => setTurn((n) => n + 1) };
}
