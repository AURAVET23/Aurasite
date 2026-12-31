"use client";
import { useEffect, useLayoutEffect } from "react";
import { usePathname } from "next/navigation";
import type Lenis from "lenis";
import { attachLenis, settleScroll } from "@/lib/smooth-scroll";

const SMOOTH = "(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)";

/** Défilement adouci de la boutique (Lenis), chargé une fois la page au repos, et seulement avec une souris ou un pavé tactile. */
export function SmoothScroll() {
  const pathname = usePathname();

  useEffect(() => {
    const wanted = window.matchMedia(SMOOTH);
    let instance: Lenis | null = null, gone = false;
    const start = async () => {
      if (instance || gone || !wanted.matches) return;
      const mod = await import("lenis").catch(() => null);   // fichier non reçu : la page défile normalement, sans rien perdre
      if (!mod || instance || gone || !wanted.matches) return;
      instance = new mod.default({
        autoRaf: true,
        lerp: 0.12,                      // réponse vive : la page suit la molette sans traîner
        smoothKeyboard: true,            // sinon une touche pressée pendant la fin de l'élan serait ignorée
        anchors: { duration: 0.9 },      // sommaire d'un guide, « Aller au contenu »
        allowNestedScroll: true,         // filtres, panier, résumé de commande : chaque liste garde son propre défilement
        stopInertiaOnNavigate: true,
        virtualScroll: ({ event }) => !event.shiftKey,   // Maj + molette : défilement horizontal des rangées
      });
      attachLenis(instance);
    };
    const stop = () => { attachLenis(null); instance?.destroy(); instance = null; };
    const onChange = () => { if (wanted.matches) void start(); else stop(); };
    wanted.addEventListener("change", onChange);
    // Retour ou avance du navigateur : il replace lui-même la page, l'élan en cours ne doit pas l'emmener ailleurs.
    window.addEventListener("popstate", settleScroll);
    const idle = typeof window.requestIdleCallback === "function";
    const timer = idle ? window.requestIdleCallback(() => void start(), { timeout: 2500 }) : window.setTimeout(() => void start(), 400);
    return () => {
      gone = true;
      if (idle) window.cancelIdleCallback(timer); else window.clearTimeout(timer);
      wanted.removeEventListener("change", onChange);
      window.removeEventListener("popstate", settleScroll);
      stop();
    };
  }, []);

  useLayoutEffect(() => { settleScroll(); }, [pathname]);

  // Au doigt, un lien vers une partie de la page y glisse ; le reste du temps, changer de page est immédiat.
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || !(e.target instanceof Element) || !e.target.closest('a[href^="#"]') || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const root = document.documentElement;
      if (root.classList.contains("lenis")) return;
      root.style.scrollBehavior = "smooth";
      window.setTimeout(() => { root.style.scrollBehavior = ""; }, 1000);
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);
  return null;
}
