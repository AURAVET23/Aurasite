/* eslint-disable @next/next/no-img-element */
import { asset } from "@/lib/config";

const PHOTOS = {
  // Photos prises à AURA Clinique Vétérinaire.
  "chien-accueil": { w: 960, h: 1280, alt: "Un chien patiente à l'accueil de la clinique, devant le mur orange" },
  "chiens-clinique": { w: 960, h: 1280, alt: "Deux pékinois à la clinique" },
  // Produits du catalogue.
  "chat-arbre": { w: 960, h: 1280, alt: "Arbre à chat Felican Big Heart" },
  "chat-griffoir": { w: 960, h: 1280, alt: "Arbre à chat Felican Grey Line, en forme de cactus" },
} as const;
export type SitePhotoName = keyof typeof PHOTOS;

/** Image d'ambiance du site, en deux tailles : une photo prise à la clinique ou un produit du catalogue
 *  (tools/site/ambiance.py), jamais une image générée ni une photo de banque d'images. Décorative par défaut (alt vide) : passer `described` quand elle porte du sens. */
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
