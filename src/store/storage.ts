import { createJSONStorage } from "zustand/middleware";

/** Rangement d'un état dans le navigateur. Bloqué (cookies refusés) ou plein, il n'empêche rien : l'état continue en mémoire.
 *  Plein, l'ancienne copie est retirée : relue plus tard, elle remplacerait l'état du moment. */
export const keepIn = <S>(area: () => Storage) =>
  createJSONStorage<S>(() => {
    const s = area();
    return { getItem: (k) => s.getItem(k), removeItem: (k) => s.removeItem(k), setItem: (k, v) => { try { s.setItem(k, v); } catch { s.removeItem(k); } } };
  });

/** Deux onglets ouverts : ce que l'un range, l'autre le reprend. Écouté dès la création de l'état, et non une fois la page
 *  affichée : une fiche qui s'ouvre dans un second onglet ne remet pas le panier d'avant l'ajout fait dans le premier. */
export const keepTogether = (store: { persist?: { getOptions: () => { name?: string }; rehydrate: () => unknown } }) => {
  if (typeof window === "undefined") return;
  window.addEventListener("storage", (e) => { if (e.key && e.key === store.persist?.getOptions().name) store.persist.rehydrate(); });
};
