"use client";
import { useEffect, useTransition } from "react";
import { useRouter } from "next/navigation";

/** Changements de page en cours. Tant qu'il en reste un, un filet corail avance en haut de l'écran (globals.css,
 *  « data-nav-pending ») : sur un réseau lent, on voit que l'appui a compté. */
let pending = 0;
export function startProgress(): () => void {
  if (++pending === 1) document.documentElement.toggleAttribute("data-nav-pending", true);
  let done = false;
  return () => {
    if (done) return;
    done = true;
    if (--pending === 0) document.documentElement.removeAttribute("data-nav-pending");
  };
}

/** `router.push` avec la même annonce d'attente que les liens. */
export function useGo(): (href: string) => void {
  const router = useRouter();
  const [busy, start] = useTransition();
  useEffect(() => (busy ? startProgress() : undefined), [busy]);
  return (href) => start(() => router.push(href));
}
