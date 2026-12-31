"use client";
import { useEffect, type RefObject } from "react";

/** Clavier et lecteur d'écran : à l'ouverture d'un volet, le focus y entre et y reste. À la fermeture, il revient là où il
 *  était (à l'icône du panier si ce bouton n'existe plus), sauf si l'on a changé de page. */
export function useDialogFocus(open: boolean, panel: RefObject<HTMLElement | null>) {
  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement, page = location.pathname;
    const stops = () => [...(panel.current?.querySelectorAll<HTMLElement>("a[href], button:enabled, summary") ?? [])].filter((el) => !el.closest("details:not([open]) > :not(summary)"));
    stops()[0]?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Tab") return;
      const all = stops(), at = all.indexOf(document.activeElement as HTMLElement);
      if (e.shiftKey ? at > 0 : at >= 0 && at < all.length - 1) return;
      e.preventDefault();
      all.at(e.shiftKey ? -1 : 0)?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      if (location.pathname !== page) return;
      const back = opener instanceof HTMLElement && opener !== document.body && opener.isConnected ? opener : document.querySelector<HTMLElement>("button[data-cart-target]");
      back?.focus({ preventScroll: true });
    };
  }, [open, panel]);
}
