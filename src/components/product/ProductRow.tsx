"use client";
import { useRef } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { ProductCardData } from "@/lib/types";
import { ProductCard } from "./ProductCard";

/** Rangée horizontale défilante de produits (accueil, fiches produit). Flèches à la souris, glissé au doigt. */
export function ProductRow({ items, label }: { items: ProductCardData[]; label: string }) {
  const ref = useRef<HTMLDivElement>(null);
  if (!items.length) return null;
  const move = (dir: 1 | -1) => ref.current?.scrollBy({ left: dir * ref.current.clientWidth * 0.8, behavior: "smooth" });
  const arrow = "absolute top-[38%] z-10 hidden h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-white text-navy-900 shadow-[var(--shadow-pop)] ring-1 ring-navy-100 transition hover:bg-navy-900 hover:text-white lg:grid";
  return (
    <div className="relative">
      <button type="button" className={`${arrow} -left-5`} onClick={() => move(-1)} aria-label={`${label} : produits précédents`}><ChevronLeft size={22} aria-hidden /></button>
      <div ref={ref} className="scroll-row -mx-4 px-4 sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0" role="list" aria-label={label}>
        {items.map((p) => (
          <div key={p.id} role="listitem" className="w-[46vw] max-w-[15.5rem] sm:w-[15.5rem]">
            <ProductCard p={p} compact />
          </div>
        ))}
      </div>
      <button type="button" className={`${arrow} -right-5`} onClick={() => move(1)} aria-label={`${label} : produits suivants`}><ChevronRight size={22} aria-hidden /></button>
    </div>
  );
}
