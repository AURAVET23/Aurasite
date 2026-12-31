"use client";
import { useEffect } from "react";
import { backend } from "@/lib/backend";
import { usePrefs } from "@/store/prefs";

/** Favoris et compte client :
 *  - à la première connexion sur cet appareil, les favoris posés sans compte rejoignent ceux du compte ;
 *  - ensuite, la liste du compte fait foi : un favori retiré sur un autre appareil ne revient pas ;
 *  - chaque ajout ou retrait est reporté dans le compte, dans l'ordre où il a été fait. */
export function FavoritesSync() {
  useEffect(() => {
    let fromAccount = false, queue: Promise<unknown> = Promise.resolve();
    const send = (id: string, on: boolean) => {
      // Non reçu par le compte : à la prochaine ouverture, les favoris de l'appareil le rejoindront de nouveau.
      queue = queue.then(() => backend.setFavorite(id, on)).catch(() => usePrefs.setState({ favOwner: null }));
    };
    const sync = async () => {
      try {
        await queue;
        const before = usePrefs.getState(), had = new Set(before.favorites);
        const saved = await backend.syncFavorites(before.favOwner ? [] : before.favorites);
        if (!saved) return;
        // Un cœur touché pendant la lecture garde son nouvel état.
        const now = usePrefs.getState().favorites, refs = saved.refs;
        fromAccount = true;
        usePrefs.setState({ favOwner: saved.account, favorites: [...now.filter((id) => refs.includes(id) || !had.has(id)), ...refs.filter((id) => !now.includes(id) && !had.has(id))] });
      } catch { /* hors ligne : on réessaiera à la prochaine ouverture */ } finally { fromAccount = false; }
    };
    sync();
    const offAuth = backend.onAuthChange(sync);
    const offStore = usePrefs.subscribe((s, prev) => {
      // Liste venue du compte, ou effacée parce que la session s'est fermée : rien à reporter.
      if (fromAccount || s.favorites === prev.favorites || (prev.favOwner && !s.favOwner)) return;
      s.favorites.filter((id) => !prev.favorites.includes(id)).forEach((id) => send(id, true));
      prev.favorites.filter((id) => !s.favorites.includes(id)).forEach((id) => send(id, false));
    });
    return () => { offAuth(); offStore(); };
  }, []);
  return null;
}
