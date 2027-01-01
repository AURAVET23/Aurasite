/* eslint-disable @next/next/no-img-element */
import type { Metadata } from "next";
import Link from "@/components/ui/Link";
import { brands, cards, productsOfBrand } from "@/lib/catalog";
import { asset } from "@/lib/config";
import { hasImage } from "@/lib/media";
import { Breadcrumb } from "@/components/ui/Breadcrumb";

export const metadata: Metadata = {
  title: "Toutes les marques pour chien et chat",
  description: "Royal Canin, Virbac, Josera, Beaphar, Inaba, Felican, Flexi, Julius-K9 et toutes les marques disponibles chez AURA PET SHOP en Tunisie.",
  alternates: { canonical: "/marques/" },
};

/** Marques que leur premier produit représente mal : celui-ci est plus parlant. */
const FACES: Record<string, string> = { "hs-sprenger": "hs-sprenger-balle-en-caoutchouc-avec-corde-pour-chien", record: "record-assorbipiu-tapis-absorbants-pour-chien" };
/** Marques photographiées dans un décor : la photo remplit la case au lieu de s'y fondre. */
const STAGED = new Set(["canifel"]);
/** Un vrai produit de la marque, pour la reconnaître d'un coup d'œil : le premier de son rayon qui a une photo. */
const face = (slug: string) => { const list = cards(productsOfBrand(slug).filter((p) => hasImage(p.image))), f = (list.find((c) => c.slug === FACES[slug]) ?? list[0])?.image; return asset(f ? `/media/p/s/${f.replace(/\.[^.]+$/, "")}.webp` : "/brand/photo-a-venir.webp"); };

export default function BrandsPage() {
  const list = brands.filter((b) => !b.generic).sort((a, b) => a.name.localeCompare(b.name, "fr"));
  return (
    <div className="container-page pb-8">
      <Breadcrumb items={[{ name: "Marques" }]} />
      <h1 className="text-3xl font-extrabold sm:text-4xl">Les marques du catalogue</h1>
      <p className="mt-3 max-w-2xl text-[1.0625rem] text-navy-700">{list.length} marques d'alimentation, de soins et d'accessoires pour chats et chiens.</p>
      <ul className="stagger mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
        {list.map((b) => (
          <li key={b.slug}>
            <Link href={`/marques/${b.slug}/`} className="group flex h-full flex-col rounded-[var(--radius-card)] bg-white p-2.5 pb-4 text-center shadow-[var(--shadow-card)] transition hover:-translate-y-1 hover:shadow-[var(--shadow-pop)]">
              <span className="grid aspect-[5/4] place-items-center overflow-hidden rounded-2xl bg-frame"><img src={face(b.slug)} alt="" width={200} height={160} loading="lazy" className={`transition-transform duration-500 group-hover:scale-105 ${STAGED.has(b.slug) ? "h-full w-full object-cover" : "h-[86%] w-[86%] object-contain mix-blend-multiply"}`} /></span>
              <span className="mt-3 font-display text-lg font-extrabold leading-tight tracking-tight">{b.name}</span>
              <span className="text-xs text-navy-500">{b.count} produit{b.count > 1 ? "s" : ""}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
