"use client";
/* eslint-disable @next/next/no-img-element */
import type { CSSProperties, MouseEvent } from "react";
import { ArrowRight } from "lucide-react";
import Link from "@/components/ui/Link";
import { openDoor } from "@/lib/ouvrir-porte";
import { asset } from "@/lib/config";
import { petCutout, type Animal } from "@/lib/pets";

const plainClick = (e: MouseEvent) => !e.defaultPrevented && e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;
/** Ce que la porte montre : l'animal détouré, plus grand que son arche. */
function Inside({ animal, label, sizes, priority }: { animal: Animal; label: string; sizes: string; priority: boolean }) {
  return (
    <>
      {/* L'ombre de l'animal sur sa porte : invisible au repos, elle apparaît quand il en sort. */}
      <span aria-hidden className="porte-fond"><i className="porte-ombre" style={{ "--ombre": `url("${asset(`/media/site/${animal}-ombre.webp`)}")` } as CSSProperties} /></span>
      <span aria-hidden className="porte-vue"><img {...petCutout(animal)} sizes={sizes} alt="" loading={priority ? "eager" : "lazy"} fetchPriority={priority ? "high" : undefined} /></span>
      <span className="porte-nom">{label} <ArrowRight size={18} aria-hidden /></span>
    </>
  );
}
interface Props { animal: Animal; label: string; sizes?: string; delay?: number }
const look = (animal: Animal, delay?: number) => ({ className: `porte porte-${animal} ${delay === undefined ? "" : "animate-porte"}`, style: delay ? ({ "--porte-delai": `${delay}ms` } as CSSProperties) : undefined });
const SIZES = "(min-width: 1024px) 360px, 50vw";

/** Porte de l'accueil : un lien vers le rayon de l'animal. Elle s'ouvre quand on la touche (lib/ouvrir-porte). */
export function PorteLien({ animal, label, sizes = SIZES, delay, href = `/${animal}/` }: Props & { href?: string }) {
  return (
    <Link href={href} data-porte={animal} {...look(animal, delay)} onClick={(e) => { if (plainClick(e) && href === `/${animal}/`) openDoor(e.currentTarget); }}>
      <Inside animal={animal} label={label} sizes={sizes} priority={delay !== undefined} />
    </Link>
  );
}
/** La même porte, en réponse à une question (assistant alimentation). */
export function PorteBouton({ animal, label, sizes = SIZES, onClick }: Props & { onClick: () => void }) {
  return <button type="button" {...look(animal)} onClick={onClick}><Inside animal={animal} label={label} sizes={sizes} priority /></button>;
}
