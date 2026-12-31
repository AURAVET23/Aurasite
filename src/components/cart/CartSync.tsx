"use client";
import { useEffect } from "react";
import { backend } from "@/lib/backend";
import { useCart } from "@/store/cart";
import { earlierOrder, useCheckout } from "@/store/checkout";
import { usePrefs } from "@/store/prefs";

/** Session fermée : l'appareil peut servir à quelqu'un d'autre. Panier, favoris, saisie et dernière commande n'y restent pas ;
 *  le compte garde les siens. */
function forgetCustomer() {
  useCart.getState().dropKey();
  useCart.setState({ lines: [], lastAdded: null, synced: null, changedAt: null });
  usePrefs.setState({ favorites: [], favOwner: null });
  useCheckout.getState().forget();
}

/** Panier et compte client :
 *  - à la connexion, un panier déjà rempli sur cet appareil est gardé, un panier vide reprend celui du compte ;
 *  - ensuite, le changement le plus récent l'emporte, d'un appareil à l'autre : un panier commandé sur le téléphone
 *    se vide aussi sur l'ordinateur au lieu de revenir.
 *  Sans compte, le panier reste uniquement sur l'appareil. */
export function CartSync() {
  useEffect(() => backend.onSignedOut(forgetCustomer), []);
  useEffect(() => {
    if (backend.demo) return;
    let busy = false, again = false, timer: ReturnType<typeof setTimeout> | null = null;
    const exchange = async () => {
      if (busy) { again = true; return; }
      busy = true;
      try {
        do {
          again = false;
          const saved = await backend.loadCart();   // si la lecture échoue, rien n'est écrit : on ne remplace pas ce qu'on n'a pas lu
          // Saisie et dernière commande laissées dans cet onglet par un compte dont la session a été fermée ou remplacée ailleurs.
          const { owner, forget } = useCheckout.getState();
          if (owner && owner !== saved?.account) forget();
          if (!saved) break;
          const { lines, synced, changedAt } = useCart.getState(), account = saved.account;
          // Heure de ce qu'on a ici. Jamais échangé : un panier rempli est gardé ; vidé par une commande d'avant la mise à jour, il date d'elle.
          const mine = synced ? changedAt ?? 0 : lines.length ? Infinity : Date.parse(earlierOrder()?.createdAt ?? "") || 0;
          // Un autre onglet a pu échanger pendant cette lecture : arrivée en retard, elle ne remet pas l'ancien panier.
          const newer = saved.at != null && Date.parse(saved.at) > Math.max(mine, Date.parse(synced?.at ?? "") || 0);
          const other = synced != null && synced.account !== account;   // lien reçu par e-mail : ce compte a remplacé celui qui était ouvert
          if (other) { useCart.getState().dropKey(); forget(); }
          if (newer || other) useCart.setState({ lines: saved.lines, synced: { account, at: saved.at }, changedAt: null });
          else if (mine) {
            const at = await backend.saveCart(account, lines);
            if (at) useCart.setState((s) => ({ synced: { account, at }, changedAt: s.lines === lines ? null : s.changedAt }));
          }
        } while (again);
      } catch { /* hors ligne : on réessaiera au prochain changement */ } finally { busy = false; }
    };
    const offAuth = backend.onAuthChange(exchange);   // annonce aussi, au départ, la session déjà ouverte
    const offStore = useCart.subscribe((s, prev) => {
      if (s.changedAt == null || s.changedAt === prev.changedAt) return;
      if (timer) clearTimeout(timer);
      // Panier vidé (souvent : commandé) : le compte l'apprend tout de suite, avant que la page ne soit fermée.
      timer = setTimeout(exchange, s.lines.length ? 1500 : 0);
    });
    return () => { offAuth(); offStore(); if (timer) clearTimeout(timer); };
  }, []);
  return null;
}
