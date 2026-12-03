/* eslint-disable @next/next/no-img-element */
import { asset } from "@/lib/config";
import type { Metadata } from "next";
import Link from "next/link";
import { Breadcrumb } from "@/components/ui/Breadcrumb";
import { guides } from "@/lib/guides";

export const metadata: Metadata = { title: "Guides et conseils pour chien et chat", description: "Choisir une litière, trouver la bonne taille de harnais, changer d'aliment en douceur : les guides pratiques d'AURA PET SHOP.", alternates: { canonical: "/guides/" } };

export default function Page() {
  return (
    <div className="container-page pb-10">
      <Breadcrumb items={[{ name: "Guides" }]} />
      <h1 className="text-3xl font-extrabold sm:text-4xl">Guides et conseils</h1>
      <p className="mt-3 max-w-2xl text-lg text-navy-700">Des repères simples pour choisir et bien utiliser les produits du quotidien.</p>
      <ul className="stagger mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {guides.map((g) => (
          <li key={g.slug}>
            <Link href={`/guides/${g.slug}/`} className="group block h-full overflow-hidden rounded-[var(--radius-card)] bg-white shadow-[var(--shadow-card)] transition hover:shadow-[var(--shadow-pop)]">
              <img src={asset(`/media/guides/${g.image}.webp`)} alt="" width={600} height={600} loading="lazy" className="aspect-[4/3] w-full object-cover object-top" />
              <div className="p-5">
                <h2 className="font-display text-xl font-bold leading-snug group-hover:text-coral-700">{g.title}</h2>
                <p className="mt-2 text-[0.9375rem] text-navy-600">{g.excerpt}</p>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
