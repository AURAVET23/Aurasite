/* eslint-disable @next/next/no-img-element */
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { brands, cards, productsOfBrand } from "@/lib/catalog";
import { asset } from "@/lib/config";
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
    title: `${b.name} en Tunisie : ${b.count} produit${b.count > 1 ? "s" : ""} pour chien et chat`,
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
      <header className="relative overflow-hidden rounded-[var(--radius-tile)] bg-sand px-6 py-8 sm:px-10 sm:py-10">
        {/* Trois produits de la marque, à droite du texte : il garde la place qu'il lui faut. */}
        <div aria-hidden className="absolute inset-y-4 right-8 hidden items-center gap-4 lg:flex">{items.filter((i) => i.image).slice(0, 3).map((i) => <img key={i.id} src={asset(`/media/p/s/${i.image!.replace(/\.[^.]+$/, "")}.webp`)} alt="" width={130} height={130} className="h-full max-h-36 w-32 object-contain mix-blend-multiply" />)}</div>
        <h1 className="text-3xl font-extrabold sm:text-4xl">{b.name}</h1>
        <p className="mt-3 max-w-2xl text-[1.0625rem] lg:max-w-[36rem] leading-relaxed text-navy-700">
          {b.count} produit{b.count > 1 ? "s" : ""} {b.name} : {cats.slice(0, 4).join(", ").toLowerCase()}{cats.length > 4 ? "…" : "."}
        </p>
      </header>
      <section className="mt-8" aria-label={`Produits ${b.name}`}>
        <ProductListing items={items} showSpecies />
      </section>
    </div>
  );
}
