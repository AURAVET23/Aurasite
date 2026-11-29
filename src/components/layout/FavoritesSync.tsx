"use client";
import { useEffect } from "react";
import { backend } from "@/lib/backend";
import { usePrefs } from "@/store/prefs";

/** Favoris et compte client :
 *  - à chaque ouverture du site (et à chaque connexion), on fusionne les favoris de l'appareil avec ceux du compte ;
 *  - chaque ajout ou retrait est ensuite reporté dans le compte. */
export function FavoritesSync() {
  useEffect(() => {
    let merging = false;
    const merge = async () => {
      try {
        if (!(await backend.currentAccount())) return;
        const merged = await backend.syncFavorites(usePrefs.getState().favorites);
        merging = true;
        usePrefs.getState().setFavorites(merged);
      } catch { /* hors ligne : on réessaiera à la prochaine ouverture */ } finally { merging = false; }
    };
    merge();
    const offAuth = backend.onAuthChange(merge);
    const offStore = usePrefs.subscribe((s, prev) => {
      if (merging || s.favorites === prev.favorites) return;
      s.favorites.filter((id) => !prev.favorites.includes(id)).forEach((id) => backend.setFavorite(id, true).catch(() => {}));
      prev.favorites.filter((id) => !s.favorites.includes(id)).forEach((id) => backend.setFavorite(id, false).catch(() => {}));
    });
    return () => { offAuth(); offStore(); };
  }, []);
  return null;
}
