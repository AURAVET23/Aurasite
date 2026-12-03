import type { MetadataRoute } from "next";
import { brands, categories, products } from "@/lib/catalog";
import { guides } from "@/lib/guides";
import { site } from "@/lib/config";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  const u = (p: string, priority: number, changeFrequency: "daily" | "weekly" | "monthly" = "weekly") => ({ url: `${site.url}${p}`, priority, changeFrequency });
  return [
    u("/", 1, "daily"),
    ...categories.map((c) => u(`/${c.path}/`, c.depth === 0 ? 0.9 : 0.8, "daily")),
    u("/nutrition-veterinaire/", 0.8), u("/marques/", 0.6), u("/guides/", 0.6), u("/clinique/", 0.6),
    ...brands.filter((b) => !b.generic).map((b) => u(`/marques/${b.slug}/`, 0.6)),
    ...products.map((p) => u(`/p/${p.slug}/`, 0.7)),
    ...guides.map((g) => u(`/guides/${g.slug}/`, 0.5, "monthly")),
    ...["/livraison/", "/retrait-hammamet/", "/retours/", "/faq/", "/a-propos/", "/contact/", "/infolettre/", "/trouver-son-alimentation/", "/cgv/", "/confidentialite/", "/mentions-legales/"].map((p) => u(p, 0.3, "monthly")),
  ];
}
