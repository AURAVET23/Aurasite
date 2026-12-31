"use client";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { keepIn, keepTogether } from "./storage";

export interface CartLine { sku: string; qty: number }
interface CartState {
  lines: CartLine[];
  open: boolean;
  lastAdded: string | null;
  /** Clé de l'achat, créée au premier envoi de la commande : quel que soit l'onglet, un nouvel essai retrouve la même
   *  commande. Elle est rangée avec les articles et disparaît avec eux. */
  orderKey: string | null;
  /** Compte et date du dernier échange avec le panier enregistré dans le compte (voir CartSync). */
  synced: { account: string; at: string | null } | null;
  /** Heure du dernier changement fait ici et pas encore enregistré dans le compte. */
  changedAt: number | null;
  add: (sku: string, qty?: number) => void;
  setQty: (sku: string, qty: number) => void;
  remove: (sku: string) => void;
  /** Panier commandé : les articles et la clé de l'achat partent d'un seul geste. */
  clear: () => void;
  /** Reprend des articles (lien d'un e-mail, « commander à nouveau ») sans jamais doubler les quantités. */
  restore: (lines: CartLine[]) => void;
  setOpen: (open: boolean) => void;
  /** Retire les articles qui n'existent plus au catalogue (panier ancien) ; `dropped` en garde le nombre pour l'annoncer. */
  dropUnknown: (known: (sku: string) => boolean) => void;
  dropped: number;
  /** Donne la clé de l'achat en cours. */
  takeKey: () => string;
  dropKey: () => void;
}
export const MAX_QTY = 20;
// crypto.randomUUID n'existe que sur une adresse en https ; sinon, l'adresse d'un blob se termine elle aussi par un UUID.
const uuid = () => crypto.randomUUID?.() ?? URL.createObjectURL(new Blob()).slice(-36);
/** Transition, à retirer en février 2027 : clé d'un envoi resté sans réponse sur une page ouverte avant la mise à jour du
 *  31/12/2026. Lue une seule fois, sinon l'achat suivant passerait pour celui-là. */
const earlierKey = () => {
  try { const key = sessionStorage.getItem("aura-order-key"); sessionStorage.removeItem("aura-order-key"); return key; } catch { return null; }
};
const changed = (lines: CartLine[]) => ({ lines, changedAt: Date.now() });

export const useCart = create<CartState>()(
  persist(
    (set, get) => ({
      lines: [],
      open: false,
      lastAdded: null,
      orderKey: null,
      synced: null,
      changedAt: null,
      add: (sku, qty = 1) =>
        set((s) => {
          const found = s.lines.find((l) => l.sku === sku);
          const lines = found
            ? s.lines.map((l) => (l.sku === sku ? { ...l, qty: Math.min(MAX_QTY, l.qty + qty) } : l))
            : [...s.lines, { sku, qty: Math.min(MAX_QTY, qty) }];
          return { ...changed(lines), open: true, lastAdded: sku };
        }),
      setQty: (sku, qty) =>
        set((s) => changed(qty <= 0 ? s.lines.filter((l) => l.sku !== sku) : s.lines.map((l) => (l.sku === sku ? { ...l, qty: Math.min(MAX_QTY, qty) } : l)))),
      remove: (sku) => set((s) => changed(s.lines.filter((l) => l.sku !== sku))),
      clear: () => set({ ...changed([]), lastAdded: null, orderKey: null }),
      restore: (incoming) =>
        set((s) => {
          const lines = [...s.lines];
          for (const n of incoming) {
            const qty = Math.min(MAX_QTY, Math.max(1, Math.floor(n.qty)));
            const i = lines.findIndex((l) => l.sku === n.sku);
            if (i >= 0) lines[i] = { ...lines[i], qty: Math.max(lines[i].qty, qty) };
            else lines.push({ sku: n.sku, qty });
          }
          return changed(lines);
        }),
      setOpen: (open) => { if (open !== get().open) set({ open }); },   // rien ne change : rien n'est réécrit
      dropUnknown: (known) => {
        // Rien à retirer : on n'écrit rien (une écriture inutile réenregistrerait le panier et réveillerait les autres onglets).
        const before = get().lines, lines = before.filter((l) => known(l.sku));
        if (lines.length !== before.length) set((s) => ({ ...changed(s.lines.filter((l) => known(l.sku))), dropped: s.dropped + (before.length - lines.length) }));
      },
      dropped: 0,
      takeKey: () => { const earlier = earlierKey(), key = get().orderKey ?? earlier ?? uuid(); set({ orderKey: key }); return key; },
      dropKey: () => { earlierKey(); set({ orderKey: null }); },
    }),
    { name: "aura-cart", storage: keepIn(() => localStorage), partialize: (s) => ({ lines: s.lines, orderKey: s.orderKey, synced: s.synced, changedAt: s.changedAt }) },
  ),
);
keepTogether(useCart);
