"use client";
import { createElement, useEffect, useRef, type CSSProperties, type ReactNode } from "react";

/** Un seul observateur pour toute la page : chaque bloc apparaît une fois, quand il entre dans l'écran. */
let observer: IntersectionObserver | null = null;
function observe(el: Element) {
  document.documentElement.dataset.reveal = "on";   // les scripts sont là : la page garde ses apparitions (voir layout.tsx)
  if (typeof IntersectionObserver === "undefined") { el.classList.add("is-in"); return; }
  observer ??= new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { e.target.classList.add("is-in"); observer!.unobserve(e.target); }
  }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
  observer.observe(el);
}

/** Apparition douce au défilement. Sans script ou en « animations réduites », le contenu est simplement là. */
export function Reveal({ as = "div", className = "", delay = 0, from, style, children, ...rest }: {
  as?: "div" | "section" | "li" | "ul" | "article" | "p" | "span";
  className?: string;
  /** Décalage en millisecondes, pour faire entrer une rangée élément après élément. */
  delay?: number;
  from?: "scale" | "left" | "right";
  style?: CSSProperties;
  children: ReactNode;
} & Record<string, unknown>) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => { if (ref.current) observe(ref.current); }, []);
  return createElement(as, { ref, className: `reveal ${className}`, "data-reveal": from, style: delay ? { ...style, "--reveal-delay": `${delay}ms` } : style, ...rest }, children);
}
