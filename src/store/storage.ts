import { createJSONStorage } from "zustand/middleware";

/** Rangement d'un état dans le navigateur. Bloqué (cookies refusés) ou plein, il n'empêche rien : l'état continue en mémoire.
 *  Plein, l'ancienne copie est retirée : relue plus tard, elle remplacerait l'état du moment. */
export const keepIn = <S>(area: () => Storage) =>
  createJSONStorage<S>(() => {
    const s = area();
    return { getItem: (k) => s.getItem(k), removeItem: (k) => s.removeItem(k), setItem: (k, v) => { try { s.setItem(k, v); } catch { s.removeItem(k); } } };
  });
