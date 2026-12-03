/* eslint-disable @next/next/no-img-element */
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, Clock } from "lucide-react";
import { Breadcrumb } from "@/components/ui/Breadcrumb";
import { ProductRow } from "@/components/product/ProductRow";
import { ClinicNote, GuideHeroFigure, GuideSectionBlock, fr } from "@/components/guides/GuideParts";
import { getGuide, guideCover, guides, readingMinutes } from "@/lib/guides";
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
  return { title: g.title, description: g.excerpt, alternates: { canonical: `/guides/${g.slug}/` }, openGraph: { title: g.title, description: g.excerpt, type: "article", images: [{ url: asset(guideCover(g)), width: 1200, height: 900 }] } };
}

export default async function GuidePage({ params }: Props) {
  const { slug } = await params;
  const g = getGuide(slug);
  if (!g) notFound();
  const related = cards((g.category === "nutrition-veterinaire" ? products.filter((p) => p.isVet) : productsInCategory(g.category)).filter((p) => hasImage(p.image))).slice(0, 8);
  const href = g.category === "nutrition-veterinaire" ? "/nutrition-veterinaire/" : `/${g.category}/`;
  const at = guides.indexOf(g);
  const next = [guides[(at + 1) % guides.length], guides[(at + 2) % guides.length]];
  const minutes = readingMinutes(g);
  const jsonLd = { "@context": "https://schema.org", "@type": "Article", headline: g.title, description: g.excerpt, image: `${site.url}${guideCover(g)}`, author: { "@type": "Organization", name: "AURA PET SHOP" }, publisher: { "@type": "Organization", name: "AURA PET SHOP" } };
  return (
    <div className="container-page pb-10">
      <Breadcrumb items={[{ name: "Guides", href: "/guides/" }, { name: g.title }]} />
      <article data-guide={g.slug}>
        <header className="grid gap-9 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:items-center lg:gap-16">
          <div>
            <h1 className="max-w-[16ch] text-balance text-[2.25rem] font-extrabold leading-[1.06] sm:text-5xl lg:text-[3.5rem]">{g.title}</h1>
            <p className="mt-5 max-w-[36rem] text-lg leading-relaxed text-navy-700 sm:text-xl sm:leading-relaxed">{fr(g.standfirst)}</p>
            <p className="mt-5 flex items-center gap-2 text-sm font-semibold text-navy-600"><Clock size={17} aria-hidden />{minutes} min de lecture</p>
          </div>
          <GuideHeroFigure hero={g.hero} />
        </header>

        <section aria-labelledby="g-essentiel" className="mt-12 rounded-[var(--radius-tile)] bg-sand px-6 py-7 sm:px-9 sm:py-9">
          <h2 id="g-essentiel" className="hand text-[1.875rem] text-coral-700">L&apos;essentiel</h2>
          <ul className="mt-5 grid gap-5 md:grid-cols-3 md:gap-8">
            {g.essentials.map((e) => (
              <li key={e} className="border-t-2 border-coral-500 pt-3 font-display text-[1.0625rem] font-semibold leading-snug text-navy-900">{fr(e)}</li>
            ))}
          </ul>
        </section>

        <div className="mt-12 lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-14">
          <nav aria-labelledby="g-sommaire" className="hidden lg:sticky lg:top-44 lg:block lg:self-start">
            <h2 id="g-sommaire" className="font-display text-sm font-bold text-navy-500">Dans ce guide</h2>
            <ul className="mt-3 grid gap-0.5 border-l-2 border-line">
              {g.sections.map((s) => (
                <li key={s.id}><a href={`#${s.id}`} className="-ml-0.5 block border-l-2 border-transparent py-1.5 pl-4 text-sm font-semibold leading-snug text-navy-700 hover:border-coral-500 hover:text-coral-700">{fr(s.heading)}</a></li>
              ))}
            </ul>
          </nav>
          <div className="grid min-w-0 max-w-[46rem] gap-10">
            {g.sections.map((s) => <GuideSectionBlock key={s.id} s={s} />)}
            <p><Link href={href} className="btn btn-primary">{g.categoryLabel} <ArrowRight size={18} aria-hidden /></Link></p>
          </div>
        </div>
      </article>

      {g.needsVetReview && <ClinicNote vet={g.category === "nutrition-veterinaire"} />}

      {related.length > 0 && (
        <section className="mt-14" aria-labelledby="t-rel">
          <h2 id="t-rel" className="mb-6 text-2xl font-extrabold">Dans le rayon</h2>
          <ProductRow items={related} label="Produits liés au guide" />
        </section>
      )}

      <section className="mt-14" aria-labelledby="t-next">
        <h2 id="t-next" className="mb-5 text-2xl font-extrabold">À lire ensuite</h2>
        <ul className="grid gap-4 sm:grid-cols-2">
          {next.map((n) => (
            <li key={n.slug}>
              <Link href={`/guides/${n.slug}/`} className="group grid h-full grid-cols-[6rem_minmax(0,1fr)] items-center gap-4 rounded-[var(--radius-card)] bg-white p-3 shadow-[var(--shadow-card)] transition hover:shadow-[var(--shadow-pop)] sm:grid-cols-[7.5rem_minmax(0,1fr)]">
                <img src={asset(guideCover(n, "c"))} alt="" width={400} height={400} loading="lazy" className="aspect-square w-full rounded-2xl object-cover" />
                <span>
                  <span className="block font-display text-lg font-bold leading-snug group-hover:text-coral-700">{n.title}</span>
                  <span className="mt-1 block text-sm text-navy-600">{readingMinutes(n)} min de lecture</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
    </div>
  );
}
