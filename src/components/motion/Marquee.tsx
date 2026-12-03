import type { ReactNode } from "react";

/** Bandeau défilant. La liste est doublée pour boucler sans couture ; la copie est masquée aux lecteurs d'écran.
 *  Le défilement s'arrête au survol et disparaît si l'utilisateur a demandé moins d'animations. */
export function Marquee({ items, label, reverse = false, speed = 38, className = "" }: { items: ReactNode[]; label: string; reverse?: boolean; speed?: number; className?: string }) {
  const row = (hidden: boolean) => (
    <ul aria-hidden={hidden || undefined} aria-label={hidden ? undefined : label}>
      {items.map((item, i) => <li key={i} className="flex shrink-0 items-center">{item}</li>)}
    </ul>
  );
  return <div className={`marquee ${reverse ? "marquee-reverse" : ""} ${className}`} style={{ ["--marquee-speed" as string]: `${speed}s` }}>{row(false)}{row(true)}</div>;
}
