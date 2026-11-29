"use client";
import { useEffect } from "react";
import { backend } from "@/lib/backend";
import { useCart } from "@/store/cart";

/** Panier et compte client :
 *  - à la connexion, un panier vide sur cet appareil reprend celui du compte (commencé sur un autre appareil) ;
 *  - ensuite, chaque changement est enregistré dans le compte, avec un léger délai.
 *  Sans compte, le panier reste uniquement sur l'appareil. */
export function CartSync() {
  useEffect(() => {
    if (backend.demo) return;
    let signedIn = false, timer: ReturnType<typeof setTimeout> | null = null, last = "";
    const push = () => {
      if (!signedIn) return;
      const lines = useCart.getState().lines, key = JSON.stringify(lines);
      if (key === last) return;
      last = key;
      backend.saveCart(lines).catch(() => { last = ""; });
    };
    const onSession = async () => {
      try {
        const account = await backend.currentAccount();
        if (!account) { signedIn = false; last = ""; return; }
        if (signedIn) return;
        signedIn = true;
        if (useCart.getState().lines.length === 0) {
          const saved = await backend.loadCart();
          if (saved.length && useCart.getState().lines.length === 0) useCart.getState().restore(saved);
        }
        push();
      } catch { /* hors ligne : on réessaiera au prochain changement */ }
    };
    onSession();
    const offAuth = backend.onAuthChange(onSession);
    const offStore = useCart.subscribe((s, prev) => {
      if (s.lines === prev.lines) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(push, 1500);
    });
    return () => { offAuth(); offStore(); if (timer) clearTimeout(timer); };
  }, []);
  return null;
}
