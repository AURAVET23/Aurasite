/* eslint-disable @next/next/no-img-element */
import { asset, site } from "@/lib/config";
import type { Metadata } from "next";
import Link from "@/components/ui/Link";
import { notFound } from "next/navigation";
import { cards, categories, categoryTrail, childCategories, getCategory, productsInCategory } from "@/lib/catalog";
import { CATEGORY_COPY } from "@/lib/category-copy";
import { guideCover, guides } from "@/lib/guides";
import { hasImage } from "@/lib/media";
import { Breadcrumb } from "@/components/ui/Breadcrumb";
import { ProductListing } from "@/components/product/ProductListing";
import { SitePhoto } from "@/components/ui/SitePhoto";
import { VetAdvice } from "@/components/ui/VetAdvice";

export const dynamicParams = false;
export function generateStaticParams() {
  return categories.map((c) => ({ slug: c.path.split("/") }));
}

type Props = { params: Promise<{ slug: string[] }> };
const thumb = (file: string | null) => (file ? asset(`/media/p/s/${file.replace(/\.[^.]+$/, "")}.webp`) : asset("/brand/photo-a-venir.webp"));
/** Description pour les moteurs de recherche : trop longue, elle s'arrête après un mot entier. */
const clip = (text: string, max = 158) => (text.length <= max ? text : `${text.slice(0, max).replace(/[\s,;:]+\S*$/, "")}…`);
const animalOf = (path: string) => (path.startsWith("chat") ? "chat" : path.startsWith("chien") ? "chien" : "chat et chien");

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const path = (await params).slug.join("/");
  const cat = getCategory(path);
  if (!cat) return {};
  const copy = CATEGORY_COPY[path];
  const title = copy?.title ?? (cat.depth === 0 ? copy?.h1 ?? cat.name : `${cat.name} pour ${animalOf(path)} en Tunisie`);
  const intro = copy?.intro ?? `${cat.name} pour ${animalOf(path)}.`, full = `${intro} ${cat.count} produit${cat.count > 1 ? "s" : ""}, paiement à la livraison.`;
  const description = clip(full.length <= 158 ? full : intro);
  return { title, description, alternates: { canonical: `/${path}/` }, openGraph: { title, description } };
}

export default async function CategoryPage({ params }: Props) {
  const path = (await params).slug.join("/");
  const cat = getCategory(path);
  if (!cat) notFound();
  const trail = categoryTrail(path);
  const kids = childCategories(path);
  const siblings = cat.parent ? childCategories(cat.parent) : [];
  const list = productsInCategory(path);
  const items = cards(list);
  const copy = CATEGORY_COPY[path];
  // Rayon de la gamme vétérinaire : par son adresse, ou parce qu'il ne contient que des aliments de la gamme.
  const vetRange = path.endsWith("alimentation-veterinaire") || (list.length > 0 && list.every((p) => p.isVet));
  const isRoot = cat.depth === 0;
  const guide = guides.find((g) => g.category === path || (g.category.startsWith(path + "/") && !isRoot));
  const tint = path.startsWith("chien") ? "bg-mist" : path.startsWith("chat") ? "bg-peach" : "bg-sand";

  return (
    <div className="container-page pb-8">
      <Breadcrumb items={trail.map((c) => ({ name: c.name, href: `/${c.path}/` }))} />

      <header className={`relative overflow-hidden rounded-[var(--radius-tile)] ${tint} px-6 py-8 sm:px-10 sm:py-10`}>
        <div className="max-w-2xl">
          <h1 className="text-3xl font-extrabold sm:text-4xl">{copy?.h1 ?? cat.name}</h1>
          <p className="mt-3 text-[1.0625rem] leading-relaxed text-navy-700">{copy?.intro ?? `${cat.name} pour ${animalOf(path)}, livraison partout en Tunisie et retrait à la clinique vétérinaire AURA.`}</p>
          {/* Rayon de la gamme vétérinaire : la mention obligatoire, mot pour mot, et le conseil de la clinique. */}
          {vetRange && (
            <>
              <p className="mt-3 font-semibold leading-relaxed text-navy-900">{site.vetMention}</p>
              <VetAdvice className="mt-2 text-[0.9375rem] leading-relaxed text-navy-700" />
            </>
          )}
        </div>
        {(path === "chat" || path === "chien") && (
          <div className="arch absolute bottom-0 right-8 top-5 hidden w-52 !rounded-b-none md:block lg:w-60">
            <SitePhoto name={path === "chat" ? "chat-maison" : "chien-promenade"} sizes="240px" priority className={path === "chat" ? "object-[80%_50%]" : "object-[72%_45%]"} />
          </div>
        )}
      </header>

      {kids.length > 0 && (
        <nav aria-label={`Sous-rayons de ${cat.name}`} className="mt-6">
          {isRoot ? (
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
              {kids.map((k) => {
                const first = cards(productsInCategory(k.path).filter((p) => hasImage(p.image)))[0];
                return (
                  <li key={k.path} className="min-w-0">
                    {/* Téléphone : le nom prend toute la largeur, l'image passe dessous. À côté d'elle, « Antiparasitaires » sortait de la case. */}
                    <Link href={`/${k.path}/`} className="group grid h-full grid-cols-[1fr_auto] content-between items-end gap-x-1 gap-y-1 rounded-2xl bg-white p-3 shadow-[var(--shadow-card)] transition hover:shadow-[var(--shadow-pop)] md:flex md:items-center md:gap-3">
                      <img src={thumb(first?.image ?? null)} alt="" width={56} height={56} loading="lazy" className="order-last h-11 w-11 shrink-0 object-contain md:order-none md:h-14 md:w-14" />
                      <span className="contents md:block md:min-w-0">
                        <span className="col-span-2 block self-start font-display text-sm font-bold leading-tight group-hover:text-coral-700">{k.name}</span>
                        <span className="text-xs text-navy-500">{k.count} produit{k.count > 1 ? "s" : ""}</span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <ul className="flex flex-wrap gap-2">
              {kids.map((k) => (
                <li key={k.path}><Link href={`/${k.path}/`} className="chip">{k.name} <span className="text-xs font-medium text-navy-500">{k.count}</span></Link></li>
              ))}
            </ul>
          )}
        </nav>
      )}
      {kids.length === 0 && siblings.length > 1 && (
        <nav aria-label="Rayons voisins" className="scroll-row mt-6 !gap-2">
          {siblings.map((s) => (
            <Link key={s.path} href={`/${s.path}/`} className="chip" aria-current={s.path === path ? "true" : undefined}>{s.name}</Link>
          ))}
        </nav>
      )}

      <section className="mt-8" aria-label={`Produits : ${cat.name}`}>
        <ProductListing items={items} showSpecies={!path.startsWith("chat") && !path.startsWith("chien")} />
      </section>

      {guide && (
        <aside className="mt-12 flex flex-col items-start gap-5 rounded-[var(--radius-tile)] bg-white p-6 shadow-[var(--shadow-card)] sm:flex-row sm:items-center">
          <img src={asset(guideCover(guide, "c"))} alt="" width={140} height={140} loading="lazy" className="h-28 w-28 shrink-0 rounded-2xl object-cover" />
          <div>
            <h2 className="font-display text-xl font-extrabold">{guide.title}</h2>
            <p className="mt-1 max-w-xl text-[0.9375rem] text-navy-600">{guide.excerpt}</p>
            <Link href={`/guides/${guide.slug}/`} className="btn btn-outline btn-sm mt-4">Lire le guide</Link>
          </div>
        </aside>
      )}
    </div>
  );
}
