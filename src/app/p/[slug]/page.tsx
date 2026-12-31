/* eslint-disable @next/next/no-img-element */
import type { Metadata } from "next";
import Link from "@/components/ui/Link";
import { notFound } from "next/navigation";
import { alternativesFor, builtState, categoryTrail, complementsFor, getProduct, products } from "@/lib/catalog";
import { fr } from "@/lib/format";
import { hasImage, imageUrl } from "@/lib/media";
import { guideCover, guideForFile } from "@/lib/guides";
import { site, asset } from "@/lib/config";
import { speciesLabel } from "@/lib/types";
import { Breadcrumb } from "@/components/ui/Breadcrumb";
import { ProductRow } from "@/components/product/ProductRow";
import { BuyBox } from "@/components/product/BuyBox";
import { galleryMaps, galleryThumbs } from "@/lib/twins";
import { Reveal } from "@/components/motion/Reveal";
import { RecentlyViewed } from "@/components/product/RecentlyViewed";
import { ProductReviews } from "@/components/product/ProductReviews";

export const dynamicParams = false;
export function generateStaticParams() {
  return products.map((p) => ({ slug: p.slug }));
}
type Props = { params: Promise<{ slug: string }> };

/** Code-barres au format attendu par Google : 13 chiffres (un code de 12 chiffres prend un 0 devant), clé de contrôle juste. */
function gtin13(ean: string | null): string | null {
  if (!ean || !/^\d{12,13}$/.test(ean)) return null;
  const code = ean.padStart(13, "0");
  return [...code].reduce((sum, d, i) => sum + Number(d) * (i % 2 ? 3 : 1), 0) % 10 === 0 ? code : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = getProduct((await params).slug);
  if (!p) return {};
  const title = p.name.length > 58 ? p.name : `${p.name} – Tunisie`;
  return {
    title,
    description: p.metaDescription,
    alternates: { canonical: `/p/${p.slug}/` },
    openGraph: { title: p.name, description: p.metaDescription, images: hasImage(p.image) ? [imageUrl(p.image)] : undefined, type: "website" },
  };
}

export default async function ProductPage({ params }: Props) {
  const p = getProduct((await params).slug);
  if (!p) notFound();
  const trail = categoryTrail(p.category);
  // Une vignette par image réellement différente : deux formats qui partagent la même photo ne la montrent qu'une fois.
  const gallery = galleryThumbs(p.gallery);
  const photos = galleryMaps([...p.gallery, ...p.variants.map((v) => v.image).filter((f): f is string => !!f)]);
  const complements = complementsFor(p);
  const alternatives = alternativesFor(p);
  const linkedGuides = p.guides.map(guideForFile).filter((g) => g != null);
  const species = speciesLabel(p.species);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: p.name,
    description: p.metaDescription,
    sku: p.id,
    ...(gallery.length ? { image: gallery.map((g) => `${site.url}${imageUrl(g)}`) } : {}),
    ...(p.brand ? { brand: { "@type": "Brand", name: p.brand } } : {}),
    category: p.categoryPath.join(" > "),
    offers: p.variants.map((v) => ({
      "@type": "Offer",
      name: v.label,
      sku: v.sku,
      ...(gtin13(v.ean) ? { gtin13: gtin13(v.ean) } : {}),
      price: (v.price / 1000).toFixed(3),
      priceCurrency: "TND",
      // Pas d'« availability » ici : la page est statique, le stock change plusieurs fois par jour et se lit en direct.
      itemCondition: "https://schema.org/NewCondition",
      url: `${site.url}/p/${p.slug}/`,
      seller: { "@type": "Organization", name: "AURA PET SHOP" },
    })),
  };

  return (
    <div className="container-page pb-8">
      <Breadcrumb items={[...trail.map((c) => ({ name: c.name, href: `/${c.path}/` })), { name: p.name }]} />

      <BuyBox
        product={{ id: p.id, slug: p.slug, name: p.name, brand: p.brand, brandSlug: p.brandSlug, isVet: p.isVet, optionLabel: p.optionLabel, alt: p.alt, category: p.category }}
        variants={p.variants.map((v) => ({ ...v, image: hasImage(v.image) ? v.image : null, state: builtState(v.sku) }))}
        gallery={gallery}
        photos={photos}
      />

      <div className="mt-12 grid gap-10 lg:grid-cols-[1.6fr_1fr]">
        <section aria-labelledby="t-desc">
          <h2 id="t-desc" className="text-2xl font-extrabold">Description</h2>
          <div className="prose-aura mt-4">
            {p.blocks.map((b, i) =>
              b.type === "ul" ? (
                <ul key={i}>{b.items.map((it, j) => <li key={j}>{fr(it)}</li>)}</ul>
              ) : b.type === "h" ? (
                <h3 key={i}>{fr(b.text)}</h3>
              ) : (
                <p key={i}>{fr(b.text)}</p>
              ),
            )}
          </div>
          {p.isVet && (
            <p className="mt-6 rounded-2xl bg-navy-900 p-5 text-[0.9375rem] font-medium leading-relaxed text-white">
              {site.vetMention} Cet aliment s'utilise sur recommandation de votre vétérinaire, pour la durée qu'il indique.
            </p>
          )}
        </section>

        <aside className="space-y-6">
          <section aria-labelledby="t-specs" className="rounded-[var(--radius-card)] bg-white p-6 shadow-[var(--shadow-card)]">
            <h2 id="t-specs" className="font-display text-lg font-extrabold">Caractéristiques</h2>
            <dl className="mt-4 divide-y divide-line text-sm">
              {[
                ["Marque", p.brand ? <Link key="b" href={`/marques/${p.brandSlug}/`} className="font-semibold text-coral-700 hover:underline">{p.brand}</Link> : null],
                ["Animal", species],
                ["Rayon", <Link key="c" href={`/${p.category}/`} className="font-semibold text-coral-700 hover:underline">{p.categoryPath[p.categoryPath.length - 1]}</Link>],
                [p.optionLabel ?? "Format", p.choices ?? p.format ?? (p.variants.length === 1 && p.variants[0].label !== "Format unique" ? p.variants[0].label : null)],
                ["Référence", p.id],
              ].filter(([, v]) => v).map(([k, v]) => (
                <div key={k as string} className="flex gap-4 py-2.5">
                  <dt className="w-28 shrink-0 text-navy-500">{k}</dt>
                  <dd className="min-w-0 flex-1 text-navy-900 [overflow-wrap:anywhere]">{v}</dd>
                </div>
              ))}
            </dl>
          </section>

          {linkedGuides.map((g) => (
            <Link key={g.slug} href={`/guides/${g.slug}/`} className="group flex items-center gap-4 rounded-[var(--radius-card)] bg-white p-4 shadow-[var(--shadow-card)] transition hover:shadow-[var(--shadow-pop)]">
              <img src={asset(guideCover(g, "c"))} alt="" width={88} height={88} loading="lazy" className="h-[5.5rem] w-[5.5rem] shrink-0 rounded-xl object-cover" />
              <span>
                <span className="text-xs font-semibold text-navy-500">Guide</span>
                <span className="block font-display text-base font-bold leading-snug group-hover:text-coral-700">{g.title}</span>
              </span>
            </Link>
          ))}
        </aside>
      </div>

      <ProductReviews productRef={p.id} />

      {complements.length > 0 && (
        <Reveal as="section" className="mt-14" aria-labelledby="t-comp">
          <h2 id="t-comp" className="mb-6 text-2xl font-extrabold">Pour compléter votre commande</h2>
          <ProductRow items={complements} label="Produits complémentaires" />
        </Reveal>
      )}
      {alternatives.length > 0 && (
        <Reveal as="section" className="mt-14" aria-labelledby="t-alt">
          <h2 id="t-alt" className="mb-6 text-2xl font-extrabold">Dans le même rayon</h2>
          <ProductRow items={alternatives} label="Produits du même rayon" />
        </Reveal>
      )}
      <RecentlyViewed currentId={p.id} />

      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
    </div>
  );
}
