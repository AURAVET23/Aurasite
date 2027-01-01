import Link from "@/components/ui/Link";
import { ChevronRight } from "lucide-react";
import { site } from "@/lib/config";

export interface Crumb { name: string; href?: string }

/** Fil d'Ariane + données structurées BreadcrumbList. */
export function Breadcrumb({ items, className = "" }: { items: Crumb[]; className?: string }) {
  const all = [{ name: "Accueil", href: "/" }, ...items];
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: all.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.name, ...(c.href ? { item: `${site.url}${c.href}` } : {}) })),
  };
  return (
    <nav aria-label="Fil d'Ariane" className={`py-2 ${className}`}>
      <ol className="flex flex-wrap items-center gap-x-1.5 text-[0.8125rem] text-navy-600">
        {all.map((c, i) => (
          <li key={i} className={`items-center gap-1.5 ${i === all.length - 1 && all.length > 2 ? "hidden sm:flex" : "flex"}`}>
            {i > 0 && <ChevronRight size={13} aria-hidden className="text-navy-300" />}
            {c.href && i < all.length - 1 ? <Link href={c.href} className="inline-flex min-h-10 items-center hover:text-navy-900 hover:underline">{c.name}</Link> : <span aria-current="page" className="inline-flex min-h-10 items-center font-semibold text-navy-900">{c.name}</span>}
          </li>
        ))}
      </ol>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
    </nav>
  );
}
