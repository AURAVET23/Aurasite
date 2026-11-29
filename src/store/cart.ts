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
  setOpen: (open: boolean) => void;
}
export const MAX_QTY = 20;

export const useCart = create<CartState>()(
  persist(
    (set) => ({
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
      setOpen: (open) => set({ open }),
    }),
    { name: "aura-cart", partialize: (s) => ({ lines: s.lines }) },
  ),
);
