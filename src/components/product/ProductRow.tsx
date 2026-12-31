"use client";
import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { ShopCard } from "@/lib/catalog";
import { cardNow } from "@/lib/availability";
import { useLive } from "@/lib/live";
import { ProductCard } from "./ProductCard";

/** Les `limit` premiers articles qui peuvent être commandés : une carte de réserve prend la place d'un article en rupture. */
export function useInStock(items: ShopCard[], limit?: number): ShopCard[] {
  const live = useLive();
  return limit ? items.filter((p) => !cardNow(p, live).off).slice(0, limit) : items;
}

/** Rangée horizontale défilante de produits (accueil, fiches produit). Flèches à la souris, glissé au doigt.
 *  Une flèche n'apparaît que s'il reste des produits de son côté : jamais de flèche qui ne fait rien. */
export function ProductRow({ items: all, label, limit }: { items: ShopCard[]; label: string; limit?: number }) {
  const items = useInStock(all, limit);
  const ref = useRef<HTMLDivElement>(null);
  const [can, setCan] = useState({ prev: false, next: false });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      const prev = el.scrollLeft > 4, next = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
      setCan((c) => (c.prev === prev && c.next === next ? c : { prev, next }));
    };
    update();
    el.addEventListener("scroll", update, { passive: true });
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(update) : null;
    ro?.observe(el);
    return () => { el.removeEventListener("scroll", update); ro?.disconnect(); };
  }, [items.length]);
  if (!items.length) return null;
  const move = (dir: 1 | -1) => ref.current?.scrollBy({ left: dir * ref.current.clientWidth * 0.8, behavior: "smooth" });
  const arrow = "absolute top-[38%] z-10 hidden h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-white text-navy-900 shadow-[var(--shadow-pop)] ring-1 ring-navy-100 transition hover:bg-navy-900 hover:text-white lg:grid";
  return (
    <div className="relative">
      {can.prev && <button type="button" className={`${arrow} -left-5`} onClick={() => move(-1)} aria-label={`${label} : produits précédents`}><ChevronLeft size={22} aria-hidden /></button>}
      <div ref={ref} className="scroll-row -mx-4 px-4 sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0" role="list" aria-label={label}>
        {items.map((p) => (
          <div key={p.id} role="listitem" className="w-[46vw] max-w-[15.5rem] sm:w-[15.5rem]">
            <ProductCard p={p} compact />
          </div>
        ))}
      </div>
      {can.next && <button type="button" className={`${arrow} -right-5`} onClick={() => move(1)} aria-label={`${label} : produits suivants`}><ChevronRight size={22} aria-hidden /></button>}
    </div>
  );
}
