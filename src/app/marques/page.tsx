import type { Metadata } from "next";
import Link from "@/components/ui/Link";
import { brands } from "@/lib/catalog";
import { Breadcrumb } from "@/components/ui/Breadcrumb";

export const metadata: Metadata = {
  title: "Toutes les marques pour chien et chat",
  description: "Royal Canin, Virbac, Josera, Beaphar, Inaba, Felican, Flexi, Julius-K9 et toutes les marques disponibles chez AURA PET SHOP en Tunisie.",
  alternates: { canonical: "/marques/" },
};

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
            <Link href={`/marques/${b.slug}/`} className="flex h-24 flex-col items-center justify-center rounded-2xl bg-white px-3 text-center shadow-[var(--shadow-card)] transition hover:shadow-[var(--shadow-pop)]">
              <span className="font-display text-lg font-extrabold tracking-tight">{b.name}</span>
              <span className="text-xs text-navy-500">{b.count} produit{b.count > 1 ? "s" : ""}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
