"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { followScroll } from "@/lib/smooth-scroll";

/** Bandeau défilant. La liste est doublée pour boucler sans couture ; la copie est masquée aux lecteurs d'écran.
 *  Il ne s'arrête jamais tout seul, ni sous la souris ni pendant qu'on descend. Un toucher (ou un clic) sur un bandeau met tous
 *  les bandeaux de la page en pause, un second les relance ; `control` ajoute le même réglage pour le clavier, visible seulement quand il a le focus.
 *  À la souris, le bandeau suit le défilement de la page : il accélère avec elle, puis reprend son allure. */
export function Marquee({ items, label, reverse = false, speed = 38, className = "", control = false }: { items: ReactNode[]; label: string; reverse?: boolean; speed?: number; className?: string; control?: boolean }) {
  const [paused, setPaused] = useState(false);
  const toggle = () => setPaused(document.documentElement.toggleAttribute("data-bands-paused"));
  const band = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let rate = 1;
    return followScroll(({ velocity }) => {
      // Par paliers d'un quart : l'œil ne voit pas la différence, et l'animation n'est retouchée que quelques fois par geste.
      const next = Math.round((1 + Math.min(3, Math.abs(velocity) / 14)) * 4) / 4;
      if (next === rate || !band.current) return;
      rate = next;
      for (const list of band.current.querySelectorAll("ul")) for (const a of list.getAnimations()) a.playbackRate = next;
    });
  }, []);
  const row = (hidden: boolean) => (
    <ul aria-hidden={hidden || undefined} aria-label={hidden ? undefined : label}>
      {items.map((item, i) => <li key={i} className="flex shrink-0 items-center">{item}</li>)}
    </ul>
  );
  return (
    <div ref={band} className={`marquee ${reverse ? "marquee-reverse" : ""} ${className}`} style={{ ["--marquee-speed" as string]: `${speed}s` }} onClick={toggle}>
      {control && <button type="button" className="marquee-toggle" aria-pressed={paused} onClick={(e) => { e.stopPropagation(); toggle(); }}>{paused ? "Relancer le défilement" : "Mettre le défilement en pause"}</button>}
      {row(false)}{row(true)}
    </div>
  );
}
