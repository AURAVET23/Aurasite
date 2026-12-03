import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { brands, cards, productsOfBrand } from "@/lib/catalog";
import { Breadcrumb } from "@/components/ui/Breadcrumb";
import { ProductListing } from "@/components/product/ProductListing";

export const dynamicParams = false;
export function generateStaticParams() {
  return brands.filter((b) => !b.generic).map((b) => ({ slug: b.slug }));
}
type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const b = brands.find((x) => x.slug === slug);
  if (!b) return {};
  return {
    title: `${b.name} en Tunisie : ${b.count} produit${b.count > 1 ? "s" : ""} pour chien et chat`,
    description: `Tous les produits ${b.name} disponibles chez AURA PET SHOP. Livraison partout en Tunisie, paiement à la livraison, retrait à la clinique vétérinaire AURA.`,
    alternates: { canonical: `/marques/${b.slug}/` },
  };
}

export default async function BrandPage({ params }: Props) {
  const { slug } = await params;
  const b = brands.find((x) => x.slug === slug);
  if (!b || b.generic) notFound();
  const items = cards(productsOfBrand(b.slug));
  const cats = [...new Set(items.map((i) => i.categoryName))];
  return (
    <div className="container-page pb-8">
      <Breadcrumb items={[{ name: "Marques", href: "/marques/" }, { name: b.name }]} />
      <header className="rounded-[var(--radius-tile)] bg-sand px-6 py-8 sm:px-10 sm:py-10">
        <h1 className="text-3xl font-extrabold sm:text-4xl">{b.name}</h1>
        <p className="mt-3 max-w-2xl text-[1.0625rem] leading-relaxed text-navy-700">
          {b.count} produit{b.count > 1 ? "s" : ""} {b.name} : {cats.slice(0, 4).join(", ").toLowerCase()}{cats.length > 4 ? "…" : "."}
        </p>
      </header>
      <section className="mt-8" aria-label={`Produits ${b.name}`}>
        <ProductListing items={items} showSpecies />
      </section>
    </div>
  );
}
