import type { Metadata } from "next";
import Link from "@/components/ui/Link";
import { ClipboardCheck, HeartHandshake, Stethoscope, Utensils } from "lucide-react";
import { cards, products } from "@/lib/catalog";
import { site } from "@/lib/config";
import { VetAdvice } from "@/components/ui/VetAdvice";
import { Breadcrumb } from "@/components/ui/Breadcrumb";
import { ProductListing } from "@/components/product/ProductListing";

export const metadata: Metadata = {
  title: "Nutrition vétérinaire pour chien et chat en Tunisie",
  description: "Royal Canin Veterinary et Virbac Veterinary HPM : des aliments formulés pour un besoin précis, à utiliser sur recommandation de votre vétérinaire. Livraison partout en Tunisie.",
  alternates: { canonical: "/nutrition-veterinaire/" },
};

export default function VetPage() {
  const items = cards(products.filter((p) => p.isVet));
  const steps = [
    { icon: ClipboardCheck, title: "Bilan", text: "Un vétérinaire examine votre animal et identifie son besoin." },
    { icon: Utensils, title: "Choix", text: "Il recommande l'aliment adapté et la durée d'utilisation." },
    { icon: HeartHandshake, title: "Suivi", text: "L'aliment et la ration sont réévalués au fil du temps." },
  ];
  return (
    <div className="container-page pb-8">
      <Breadcrumb items={[{ name: "Nutrition vétérinaire" }]} />
      <header className="relative overflow-hidden rounded-[var(--radius-tile)] bg-navy-900 px-6 py-10 text-white sm:px-10 sm:py-12">
        <div aria-hidden className="pointer-events-none absolute -right-20 -top-24 h-80 w-80 rounded-full bg-navy-800" />
        <div className="relative max-w-2xl">
          <span className="mb-4 grid h-12 w-12 place-items-center rounded-full bg-coral-500 text-navy-950"><Stethoscope size={24} aria-hidden /></span>
          <h1 className="text-3xl font-extrabold text-white sm:text-[2.75rem] sm:leading-tight">Nutrition vétérinaire</h1>
          <p className="mt-3 font-display text-lg font-semibold text-coral-300">{site.vetMention}</p>
          <p className="mt-4 leading-relaxed text-navy-200">Ces aliments répondent à un besoin précis : digestion, reins, poids, peau, voies urinaires. Ils s'utilisent sur recommandation d'un vétérinaire. Si vous n'en avez pas encore parlé au vôtre, commencez par là.</p>
          <VetAdvice className="mt-3 leading-relaxed text-white" linkClassName="font-semibold text-coral-300 underline underline-offset-2" />
        </div>
        <ol className="relative mt-8 grid gap-3 sm:grid-cols-3">
          {steps.map((s) => (
            <li key={s.title} className="flex gap-4 rounded-2xl bg-white/10 p-4">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white text-navy-900"><s.icon size={20} aria-hidden /></span>
              <div><h2 className="font-display text-base font-bold text-white">{s.title}</h2><p className="mt-0.5 text-sm text-navy-200">{s.text}</p></div>
            </li>
          ))}
        </ol>
      </header>
      <section className="mt-8" aria-label="Aliments vétérinaires">
        <ProductListing items={items} showSpecies />
      </section>
      <p className="mt-10 max-w-3xl text-sm leading-relaxed text-navy-600">
        Les informations de cette page ne remplacent pas une consultation. Pour comprendre la démarche, lisez notre guide <Link href="/guides/comprendre-la-nutrition-veterinaire/" className="font-semibold text-coral-700 underline underline-offset-2">Comprendre la nutrition vétérinaire</Link>.
      </p>
    </div>
  );
}
