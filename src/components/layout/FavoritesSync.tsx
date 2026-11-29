"use client";
import { useEffect } from "react";
import { backend } from "@/lib/backend";
import { usePrefs } from "@/store/prefs";

/** Reporte les ajouts/retraits de favoris vers le compte quand le client est connecté. */
export function FavoritesSync() {
  useEffect(() =>
    usePrefs.subscribe((s, prev) => {
      if (s.favorites === prev.favorites) return;
      s.favorites.filter((id) => !prev.favorites.includes(id)).forEach((id) => backend.setFavorite(id, true).catch(() => {}));
      prev.favorites.filter((id) => !s.favorites.includes(id)).forEach((id) => backend.setFavorite(id, false).catch(() => {}));
    }), []);
  return null;
}
