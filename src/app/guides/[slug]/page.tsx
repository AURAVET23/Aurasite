/* eslint-disable @next/next/no-img-element */
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Breadcrumb } from "@/components/ui/Breadcrumb";
import { ProductRow } from "@/components/product/ProductRow";
import { getGuide, guides } from "@/lib/guides";
import { cards, products, productsInCategory } from "@/lib/catalog";
import { hasImage } from "@/lib/media";
import { site, asset } from "@/lib/config";

export const dynamicParams = false;
export function generateStaticParams() {
  return guides.map((g) => ({ slug: g.slug }));
}
type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const g = getGuide(slug);
  if (!g) return {};
  return { title: g.title, description: g.excerpt, alternates: { canonical: `/guides/${g.slug}/` }, openGraph: { title: g.title, description: g.excerpt, type: "article", images: [asset(`/media/guides/${g.image}.webp`)] } };
}

export default async function GuidePage({ params }: Props) {
  const { slug } = await params;
  const g = getGuide(slug);
  if (!g) notFound();
  const related = cards((g.category === "nutrition-veterinaire" ? products.filter((p) => p.isVet) : productsInCategory(g.category)).filter((p) => hasImage(p.image))).slice(0, 8);
  const href = g.category === "nutrition-veterinaire" ? "/nutrition-veterinaire/" : `/${g.category}/`;
  const jsonLd = { "@context": "https://schema.org", "@type": "Article", headline: g.title, description: g.excerpt, image: `${site.url}/media/guides/${g.image}.webp`, author: { "@type": "Organization", name: "AURA PET SHOP" }, publisher: { "@type": "Organization", name: "AURA PET SHOP" } };
  return (
    <div className="container-page pb-10">
      <Breadcrumb items={[{ name: "Guides", href: "/guides/" }, { name: g.title }]} />
      <article className="grid gap-10 lg:grid-cols-[1.4fr_1fr] lg:items-start">
        <div>
          <h1 className="text-3xl font-extrabold sm:text-[2.5rem] sm:leading-tight">{g.title}</h1>
          <p className="mt-4 text-lg leading-relaxed text-navy-700">{g.excerpt}</p>
          {g.needsVetReview && process.env.NEXT_PUBLIC_LEGAL_DRAFT !== "false" && <p className="mt-4 rounded-2xl bg-amber-50 p-4 text-sm font-medium text-amber-600">Contenu à faire relire par la clinique vétérinaire avant publication.</p>}
          <div className="prose-aura mt-6">
            {g.sections.map((s) => (
              <section key={s.heading}>
                <h2>{s.heading}</h2>
                {s.paragraphs?.map((p, i) => <p key={i}>{p}</p>)}
                {s.bullets && <ul>{s.bullets.map((b, i) => <li key={i}>{b}</li>)}</ul>}
              </section>
            ))}
          </div>
          <Link href={href} className="btn btn-primary mt-6">{g.categoryLabel}</Link>
        </div>
        <img src={asset(`/media/guides/${g.image}.webp`)} alt={`Schéma : ${g.title}`} width={1200} height={1200} className="w-full rounded-[var(--radius-tile)] shadow-[var(--shadow-card)] lg:sticky lg:top-44" />
      </article>
      {related.length > 0 && (
        <section className="mt-14" aria-labelledby="t-rel">
          <h2 id="t-rel" className="mb-6 text-2xl font-extrabold">Les produits concernés</h2>
          <ProductRow items={related} label="Produits liés au guide" />
        </section>
      )}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
    </div>
  );
}
