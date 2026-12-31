"use client";
import type { ShopCard } from "@/lib/catalog";
import { ProductCard } from "@/components/product/ProductCard";
import { useInStock } from "@/components/product/ProductRow";

/** Aliments de la gamme vétérinaire montrés à l'accueil, sans ceux qui sont en rupture. */
export function VetPicks({ items, limit }: { items: ShopCard[]; limit: number }) {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {useInStock(items, limit).map((p) => (
        <li key={p.id}><ProductCard p={p} compact /></li>
      ))}
    </ul>
  );
}
