"use client";
import { usePathname } from "next/navigation";

/** L'habillage de la boutique (en-tête, pied de page, panier) n'apparaît pas dans l'administration. */
export function ShopOnly({ children }: { children: React.ReactNode }) {
  return usePathname().startsWith("/admin") ? null : <>{children}</>;
}
