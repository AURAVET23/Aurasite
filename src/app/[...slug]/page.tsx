/* eslint-disable @next/next/no-img-element */
import { asset, site } from "@/lib/config";
import type { CSSProperties } from "react";
import type { Metadata } from "next";
import Link from "@/components/ui/Link";
import { notFound } from "next/navigation";
import { cards, categories, categoryTrail, childCategories, getCategory, productsInCategory } from "@/lib/catalog";
import { CATEGORY_COPY } from "@/lib/category-copy";
import { guideCover, guides } from "@/lib/guides";
import { hasImage } from "@/lib/media";
import { star } from "@/lib/vitrines";
import { Breadcrumb } from "@/components/ui/Breadcrumb";
import { ProductListing } from "@/components/product/ProductListing";
import { Bete } from "@/components/ui/Bete";
import { VetAdvice } from "@/components/ui/VetAdvice";

export const dynamicParams = false;
export function generateStaticParams() {
  return categories.map((c) => ({ slug: c.path.split("/") }));
}

type Props = { params: Promise<{ slug: string[] }> };
const thumb = (file: string | null) => (file ? asset(`/media/p/s/${file.replace(/\.[^.]+$/, "")}.webp`) : asset("/brand/photo-a-venir.webp"));
/** Fonds des petites portes, à tour de rôle. */
const TINTS = ["bg-peach", "bg-mist", "bg-saffron-100", "bg-lagoon-100"];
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
  // Les deux grands rayons : le bandeau a la couleur de la porte de l'accueil, et l'animal y attend (voir lib/ouvrir-porte).
  const pet = path === "chat" || path === "chien" ? path : null;
  const intro = copy?.intro ?? `${cat.name} pour ${animalOf(path)}, livraison partout en Tunisie et retrait à la clinique vétérinaire AURA.`;
  // Téléphone : la première phrase suffit, pour que les produits arrivent plus vite.
  const [lead, more] = [intro.slice(0, intro.indexOf(". ") + 1) || intro, intro.includes(". ") ? intro.slice(intro.indexOf(". ") + 1) : ""];

  return (
    <div className={`container-page pb-8 ${pet ? "max-sm:pt-6" : ""}`}>
      {/* Téléphone : sous le nom du rayon écrit en grand, « Accueil > Chat » n'apprend rien ; sa place revient aux produits. */}
      <Breadcrumb items={trail.map((c) => ({ name: c.name, href: `/${c.path}/` }))} className={pet ? "max-sm:hidden" : ""} />

      {pet ? (
        <header data-bandeau={pet} className={`bandeau flex flex-col justify-center px-5 py-5 sm:mt-3 sm:px-10 sm:py-6 lg:mt-4 lg:px-14 lg:py-5 ${pet === "chat" ? "bg-coral-500 text-navy-950" : "bg-navy-900 text-white"}`}>
          <span aria-hidden className="bandeau-vue"><Bete animal={pet} sizes="(min-width: 1024px) 360px, 50vw" priority /></span>
          <h1 className={`relative max-w-[9ch] text-[2.125rem] font-extrabold leading-none sm:max-w-none sm:text-5xl lg:text-[clamp(2.75rem,6.3vh,3.5rem)] ${pet === "chien" ? "text-white" : ""}`}>{copy?.h1 ?? cat.name}</h1>
          <p className={`relative mt-3 hidden max-w-[30rem] text-[1.0625rem] leading-relaxed sm:block lg:max-w-[42rem] ${pet === "chien" ? "text-navy-200" : ""}`}>{intro}</p>
        </header>
      ) : (
      <header className={`relative overflow-hidden rounded-[var(--radius-tile)] ${tint} px-5 py-5 sm:px-10 sm:py-10`}>
        <div className="max-w-2xl">
          <h1 className="text-[1.75rem] font-extrabold sm:text-4xl">{copy?.h1 ?? cat.name}</h1>
          <p className="mt-2 text-[0.9375rem] leading-relaxed text-navy-700 sm:mt-3 sm:text-[1.0625rem]">{lead}{more && <span className="max-sm:hidden">{more}</span>}</p>
          {/* Rayon de la gamme vétérinaire : la mention obligatoire, mot pour mot, et le conseil de la clinique. */}
          {vetRange && (
            <>
              <p className="mt-3 font-semibold leading-relaxed text-navy-900">{site.vetMention}</p>
              <VetAdvice className="mt-2 text-[0.9375rem] leading-relaxed text-navy-700" />
            </>
          )}
        </div>
      </header>
      )}

      {kids.length > 0 && (
        <nav aria-label={`Sous-rayons de ${cat.name}`} className="mt-4 sm:mt-5 lg:mt-6">
          {isRoot ? (
            // Une rangée de petites portes : on la fait glisser au doigt ; sur un grand écran, tout tient sur une ligne. Chaque
            // porte est assez large pour le mot le plus long (« Antiparasitaires ») : aucun nom n'est coupé en deux.
            <ul className="scroll-row scroll-row-bleed !gap-3 lg:grid lg:grid-cols-[repeat(var(--sur-deux-lignes),minmax(0,8.5rem))] lg:overflow-visible xl:grid-cols-[repeat(var(--sur-une-ligne),minmax(0,8.5rem))]" style={{ "--sur-deux-lignes": Math.min(Math.max(kids.length, 6), 8), "--sur-une-ligne": Math.max(kids.length, 6) } as CSSProperties}>
              {kids.map((k, i) => {
                const first = cards(productsInCategory(k.path).filter((p) => hasImage(p.image)))[0];
                return (
                  <li key={k.path} className="w-[6.625rem] lg:w-auto">
                    <Link href={`/${k.path}/`} className="group block text-center">
                      <span className={`petite-porte aspect-square transition-transform sm:aspect-[6/7] duration-300 group-hover:-translate-y-1 ${TINTS[i % 4]}`}><img src={star(k.path) ?? thumb(first?.image ?? null)} alt="" width={96} height={96} loading="lazy" className={star(k.path) ? "detoure" : undefined} /></span>
                      <span className="mt-1.5 block font-display text-[0.8125rem] font-bold leading-tight group-hover:text-coral-700">{k.name}</span>
                      <span className="text-xs text-navy-500 max-sm:hidden">{k.count} produit{k.count > 1 ? "s" : ""}</span>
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
        <nav aria-label="Rayons voisins" className="scroll-row mt-4 !gap-2 lg:mt-6">
          {siblings.map((s) => (
            <Link key={s.path} href={`/${s.path}/`} className="chip" aria-current={s.path === path ? "true" : undefined}>{s.name}</Link>
          ))}
        </nav>
      )}

      <section className="mt-4 lg:mt-6" aria-label={`Produits : ${cat.name}`}>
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
