/* eslint-disable @next/next/no-img-element */
import { asset } from "@/lib/config";

const PHOTOS = {
  "chat-portrait": { w: 960, h: 1280, alt: "Chat tigré assis" },
  "chien-portrait": { w: 960, h: 1280, alt: "Chien assis, la gueule ouverte" },
  "chat-maison": { w: 1280, h: 960, alt: "Chat roux et blanc allongé sur un tapis" },
  "chien-promenade": { w: 1280, h: 960, alt: "Chien en promenade dans une ruelle blanche" },
} as const;
export type SitePhotoName = keyof typeof PHOTOS;

/** Photo d'ambiance du site, en deux tailles. Décorative par défaut (alt vide) : passer `described` quand elle porte du sens. */
export function SitePhoto({ name, sizes, className = "", described = false, priority = false }: { name: SitePhotoName; sizes: string; className?: string; described?: boolean; priority?: boolean }) {
  const p = PHOTOS[name];
  return (
    <img
      src={asset(`/media/site/${name}.webp`)}
      srcSet={`${asset(`/media/site/${name}-s.webp`)} ${p.w / 2}w, ${asset(`/media/site/${name}.webp`)} ${p.w}w`}
      sizes={sizes} width={p.w} height={p.h} alt={described ? p.alt : ""}
      loading={priority ? "eager" : "lazy"} fetchPriority={priority ? "high" : undefined} decoding="async" className={className}
    />
  );
}
