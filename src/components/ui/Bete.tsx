"use client";
/* eslint-disable @next/next/no-img-element */
import { useEffect, useRef } from "react";
import { petInRelief } from "@/lib/au-defilement";
import { petCutout, type Animal } from "@/lib/pets";

/** Le chat ou le chien dans un bandeau : il tourne la tête pendant qu'on défile (lib/au-defilement). */
export function Bete({ animal, sizes, className, priority = false }: { animal: Animal; sizes: string; className?: string; priority?: boolean }) {
  const img = useRef<HTMLImageElement>(null);
  useEffect(() => petInRelief(img.current!), []);
  return <img ref={img} {...petCutout(animal)} sizes={sizes} alt="" loading={priority ? undefined : "lazy"} fetchPriority={priority ? "high" : undefined} className={className} />;
}
