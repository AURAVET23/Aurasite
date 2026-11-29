import { products, toCard } from "@/lib/catalog";

export const dynamic = "force-static";

/** Index public des produits (cartes + champs de recherche), généré au build. */
export function GET() {
  const rows = products.map((p) => ({
    ...toCard(p),
    e: p.variants.map((v) => v.ean).filter(Boolean).join(" "),
    k: p.variants.map((v) => v.sku).join(" "),
    l: p.variants.map((v) => v.label).join(" ").slice(0, 300),
    c: p.categoryPath.join(" "),
  }));
  return Response.json(rows);
}
