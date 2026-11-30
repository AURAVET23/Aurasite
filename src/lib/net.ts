"use client";
import { create } from "zustand";

/** État du chargement des fichiers de données du site (catalogue, formats). */
export const useNet = create<{ failed: boolean; setFailed: (failed: boolean) => void }>((set) => ({ failed: false, setFailed: (failed) => set({ failed }) }));

/** Charge un fichier JSON du site. Sur un réseau mobile capricieux, trois essais espacés ; au-delà, l'échec est
 *  signalé (bandeau « connexion instable ») au lieu de laisser un écran gris sans fin. */
export async function fetchJson<T>(url: string, tries = 3): Promise<T> {
  let last: unknown;
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const data = (await r.json()) as T;
      if (useNet.getState().failed) useNet.getState().setFailed(false);
      return data;
    } catch (e) {
      last = e;
      if (i < tries - 1) await new Promise((res) => setTimeout(res, 700 * (i + 1)));
    }
  }
  useNet.getState().setFailed(true);
  throw last;
}
