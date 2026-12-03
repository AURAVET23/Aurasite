/* eslint-disable @next/next/no-img-element */
import { asset } from "@/lib/config";
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Breadcrumb } from "@/components/ui/Breadcrumb";
import { guideCover, guides, readingMinutes } from "@/lib/guides";
import { fr } from "@/components/guides/GuideParts";

export const metadata: Metadata = { title: "Guides et conseils pour chien et chat", description: "Choisir une litière, trouver la bonne taille de harnais, changer d'aliment en douceur : les guides pratiques d'AURA PET SHOP.", alternates: { canonical: "/guides/" } };

export default function Page() {
  const [first, ...rest] = guides;
  return (
    <div className="container-page pb-10">
      <Breadcrumb items={[{ name: "Guides" }]} />
      <h1 className="text-3xl font-extrabold sm:text-5xl">Guides et conseils</h1>
      <p className="mt-4 max-w-[40rem] text-lg leading-relaxed text-navy-700">Des repères simples pour bien choisir et bien utiliser. Chaque guide est illustré avec des produits du rayon et des photos prises à AURA Clinique Vétérinaire, à Hammamet.</p>

      <Link href={`/guides/${first.slug}/`} className="group mt-9 grid overflow-hidden rounded-[var(--radius-tile)] bg-white shadow-[var(--shadow-card)] transition hover:shadow-[var(--shadow-pop)] lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <span className="block overflow-hidden">
          <img src={asset(guideCover(first))} srcSet={`${asset(guideCover(first, "s"))} 600w, ${asset(guideCover(first))} 1200w`} sizes="(min-width: 1024px) 56vw, 100vw" alt="" width={1200} height={900} fetchPriority="high" className="aspect-[4/3] h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.03]" />
        </span>
        <span className="flex flex-col justify-center p-6 sm:p-9 lg:p-10">
          <span className="font-display text-[1.75rem] font-extrabold leading-[1.1] text-navy-900 group-hover:text-coral-700 sm:text-4xl">{first.title}</span>
          <span className="mt-4 block text-[1.0625rem] leading-relaxed text-navy-700">{fr(first.excerpt)}</span>
          <span className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
            <span className="btn btn-primary">Lire le guide <ArrowRight size={18} aria-hidden /></span>
            <span className="text-sm font-semibold text-navy-600">{readingMinutes(first)} min de lecture</span>
          </span>
        </span>
      </Link>

      <ul className="stagger mt-6 grid gap-x-10 lg:grid-cols-2">
        {rest.map((g) => (
          <li key={g.slug} className="border-b border-line">
            <Link href={`/guides/${g.slug}/`} className="group grid grid-cols-[6.5rem_minmax(0,1fr)] items-center gap-4 py-5 sm:grid-cols-[11rem_minmax(0,1fr)] sm:gap-6 sm:py-6">
              <span className="block overflow-hidden rounded-2xl">
                <picture>
                  <source media="(min-width: 640px)" srcSet={asset(guideCover(g, "s"))} />
                  <img src={asset(guideCover(g, "c"))} alt="" width={400} height={400} loading="lazy" className="aspect-square w-full object-cover transition-transform duration-700 group-hover:scale-105 sm:aspect-[4/3]" />
                </picture>
              </span>
              <span>
                <span className="block font-display text-xl font-bold leading-snug text-navy-900 group-hover:text-coral-700 sm:text-[1.375rem]">{g.title}</span>
                <span className="mt-1.5 line-clamp-3 text-[0.9375rem] leading-relaxed text-navy-600 sm:line-clamp-none">{fr(g.excerpt)}</span>
                <span className="mt-2 block text-sm font-semibold text-navy-500">{readingMinutes(g)} min de lecture</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
