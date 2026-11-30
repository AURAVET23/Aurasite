"use client";
import { create } from "zustand";
import { persist } from "zustand/middleware";

export interface CartLine { sku: string; qty: number }
interface CartState {
  lines: CartLine[];
  open: boolean;
  lastAdded: string | null;
  add: (sku: string, qty?: number) => void;
  setQty: (sku: string, qty: number) => void;
  remove: (sku: string) => void;
  clear: () => void;
  /** Reprend des articles (lien d'un e-mail, « commander à nouveau », panier d'un autre appareil) sans jamais doubler les quantités. */
  restore: (lines: CartLine[]) => void;
  setOpen: (open: boolean) => void;
  /** Retire les articles qui n'existent plus au catalogue (panier ancien) ; `dropped` en garde le nombre pour l'annoncer. */
  dropUnknown: (known: (sku: string) => boolean) => void;
  dropped: number;
}
export const MAX_QTY = 20;

export const useCart = create<CartState>()(
  persist(
    (set, get) => ({
      lines: [],
      open: false,
      lastAdded: null,
      add: (sku, qty = 1) =>
        set((s) => {
          const found = s.lines.find((l) => l.sku === sku);
          const lines = found
            ? s.lines.map((l) => (l.sku === sku ? { ...l, qty: Math.min(MAX_QTY, l.qty + qty) } : l))
            : [...s.lines, { sku, qty: Math.min(MAX_QTY, qty) }];
          return { lines, open: true, lastAdded: sku };
        }),
      setQty: (sku, qty) =>
        set((s) => ({ lines: qty <= 0 ? s.lines.filter((l) => l.sku !== sku) : s.lines.map((l) => (l.sku === sku ? { ...l, qty: Math.min(MAX_QTY, qty) } : l)) })),
      remove: (sku) => set((s) => ({ lines: s.lines.filter((l) => l.sku !== sku) })),
      clear: () => set({ lines: [], lastAdded: null }),
      restore: (incoming) =>
        set((s) => {
          const lines = [...s.lines];
          for (const n of incoming) {
            const qty = Math.min(MAX_QTY, Math.max(1, Math.floor(n.qty)));
            const i = lines.findIndex((l) => l.sku === n.sku);
            if (i >= 0) lines[i] = { ...lines[i], qty: Math.max(lines[i].qty, qty) };
            else lines.push({ sku: n.sku, qty });
          }
          return { lines };
        }),
      setOpen: (open) => set({ open }),
      dropUnknown: (known) => {
        // Rien à retirer : on n'écrit rien (une écriture inutile réenregistrerait le panier et réveillerait les autres onglets).
        const before = get().lines, lines = before.filter((l) => known(l.sku));
        if (lines.length !== before.length) set((s) => ({ lines: s.lines.filter((l) => known(l.sku)), dropped: s.dropped + (before.length - lines.length) }));
      },
      dropped: 0,
    }),
    { name: "aura-cart", partialize: (s) => ({ lines: s.lines }) },
  ),
);
