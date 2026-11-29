import type { MetadataRoute } from "next";
import { site } from "@/lib/config";

export const dynamic = "force-static";

/** Tant que NEXT_PUBLIC_NOINDEX n'est pas "false", le site (environnement de test) est fermé aux moteurs. */
export default function robots(): MetadataRoute.Robots {
  if (site.noindex) return { rules: [{ userAgent: "*", disallow: "/" }] };
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/panier/", "/commande/", "/compte/", "/connexion/", "/favoris/", "/recherche/", "/admin/"] }],
    sitemap: site.url ? `${site.url}/sitemap.xml` : undefined,
  };
}
