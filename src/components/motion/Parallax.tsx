"use client";
import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { followScroll } from "@/lib/smooth-scroll";

/** Décor du haut de page qui avance un peu moins (ou un peu plus) vite que le reste : une légère profondeur, calée sur le
 *  défilement adouci. `speed` = part du défilement ajoutée (0,1 : 10 px de décalage pour 100 px défilés).
 *  Au doigt et en « animations réduites », le décor suit simplement la page. */
export function Parallax({ speed, className, style, children, decorative = false }: { speed: number; className?: string; style?: CSSProperties; children?: ReactNode; decorative?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let last = 0;
    return followScroll(({ y }) => {
      const el = ref.current;
      // Une fois le haut de page dépassé, plus rien ne bouge : inutile de redessiner.
      const shift = Math.round(Math.min(y, 1400) * speed * 10) / 10;
      if (!el || shift === last) return;
      last = shift;
      el.style.translate = shift ? `0 ${shift}px` : "";   // propriété à part : elle s'ajoute aux animations d'entrée sans les couper
    });
  }, [speed]);
  return <div ref={ref} aria-hidden={decorative || undefined} className={`parallax ${className ?? ""}`} style={style}>{children}</div>;
}
