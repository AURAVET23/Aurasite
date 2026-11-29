"use client";
import { create } from "zustand";
import { persist } from "zustand/middleware";

interface PrefsState {
  favorites: string[]; // identifiants produit
  recent: string[]; // identifiants produit, du plus récent au plus ancien
  toggleFavorite: (id: string) => void;
  setFavorites: (ids: string[]) => void;
  pushRecent: (id: string) => void;
}
export const usePrefs = create<PrefsState>()(
  persist(
    (set) => ({
      favorites: [],
      recent: [],
      toggleFavorite: (id) => set((s) => ({ favorites: s.favorites.includes(id) ? s.favorites.filter((x) => x !== id) : [id, ...s.favorites] })),
      setFavorites: (ids) => set({ favorites: ids }),
      pushRecent: (id) => set((s) => ({ recent: [id, ...s.recent.filter((x) => x !== id)].slice(0, 12) })),
    }),
    { name: "aura-prefs" },
  ),
);
