/* eslint-disable @next/next/no-img-element */
import type { Metadata } from "next";
import Link from "@/components/ui/Link";
import { Banknote, PhoneCall, ShoppingBag } from "lucide-react";
import { brands, products } from "@/lib/catalog";
import { asset } from "@/lib/config";
import { petCutout } from "@/lib/pets";
import { Breadcrumb } from "@/components/ui/Breadcrumb";
import { SitePhoto } from "@/components/ui/SitePhoto";

export const metadata: Metadata = { title: "Qui sommes-nous", description: "AURA PET SHOP, l'animalerie en ligne des chats et des chiens en Tunisie : livraison partout, paiement à la réception, retrait gratuit à la clinique vétérinaire AURA.", alternates: { canonical: "/a-propos/" } };

const STEPS = [
  { icon: ShoppingBag, title: "Vous commandez", text: "Avec ou sans compte, depuis votre téléphone ou votre ordinateur." },
  { icon: PhoneCall, title: "Nous vous appelons", text: "Chaque commande est confirmée par téléphone avant d'être préparée." },
  { icon: Banknote, title: "Vous payez à la réception", text: "En espèces, au livreur ou au moment du retrait." },
];

export default function Page() {
  const figures: [string, string][] = [[String(products.length), "produits au catalogue"], [String(brands.filter((b) => !b.generic).length), "marques"], ["24", "gouvernorats livrés"]];
  const link = "font-semibold text-coral-700 underline underline-offset-2";
  return (
    <div className="container-page pb-10">
      <Breadcrumb items={[{ name: "Qui sommes-nous" }]} />
      <header className="bandeau mt-4 flex !min-h-[17rem] flex-col justify-start bg-saffron-300 px-5 pb-[10.5rem] pt-7 sm:!min-h-[20rem] sm:justify-center sm:px-10 sm:py-10 lg:mt-6 lg:px-14">
        <span aria-hidden className="bandeau-vue">
          <img {...petCutout("chat")} sizes="(min-width: 640px) 260px, 160px" alt="" className="!right-[38%] !top-auto !h-[13rem] bottom-[-2.5rem] sm:!right-[25%] sm:!h-[20.5rem] lg:!right-[24%] lg:!h-[22rem]" />
          <img {...petCutout("chien")} sizes="(min-width: 640px) 290px, 170px" alt="" className="!right-[2%] !top-auto !h-[14rem] bottom-[-2.5rem] sm:!h-[23rem] lg:!right-[4%] lg:!h-[24.5rem]" />
        </span>
        <h1 className="relative whitespace-nowrap text-[2.125rem] font-extrabold leading-none sm:text-[2.5rem] lg:text-[3.5rem]">Qui sommes-nous</h1>
        <p className="relative mt-3 max-w-[22rem] text-[1.0625rem] leading-relaxed sm:max-w-[17rem] lg:max-w-[24rem] lg:text-lg">AURA PET SHOP est une animalerie en ligne tunisienne, pour les chats et les chiens.</p>
      </header>

      <dl className="mt-8 grid grid-cols-3 gap-3 text-center sm:mt-12">
        {figures.map(([n, label]) => (
          <div key={label} className="flex flex-col-reverse justify-end">
            <dt className="mt-1 text-xs leading-snug text-navy-600 sm:text-base">{label}</dt>
            <dd className="font-display text-[2.5rem] font-extrabold leading-none tracking-tight sm:text-7xl" style={{ fontVariationSettings: '"wdth" 86' }}>{n}</dd>
          </div>
        ))}
      </dl>

      <section className="mt-12 grid items-center gap-8 lg:mt-20 lg:grid-cols-[1fr_1.1fr] lg:gap-16" aria-labelledby="t-tunisie">
        <div className="arch aspect-[5/4] w-full max-w-md justify-self-center lg:max-w-none"><SitePhoto name="chien-promenade" sizes="(min-width: 1024px) 560px, 92vw" described className="object-[70%_45%]" /></div>
        <div>
          <h2 id="t-tunisie" className="title-xl">Une animalerie pensée pour la Tunisie</h2>
          <p className="mt-4 text-[1.0625rem] leading-relaxed text-navy-700">Nous vendons de l'alimentation, des produits d'hygiène et des accessoires pour chats et chiens. Nous livrons dans les 24 gouvernorats, vous payez à la réception, et le retrait est gratuit à la clinique vétérinaire AURA, à Hammamet.</p>
          <p className="mt-4 text-[1.0625rem] leading-relaxed text-navy-700">Tout est expliqué dans nos pages <Link href="/livraison/" className={link}>Livraison</Link> et <Link href="/retrait-hammamet/" className={link}>Retrait à la clinique vétérinaire AURA</Link>.</p>
        </div>
      </section>

      <section className="mt-12 lg:mt-20" aria-labelledby="t-travail">
        <h2 id="t-travail" className="title-xl">Comment nous travaillons</h2>
        <ol className="mt-6 grid gap-3 sm:grid-cols-3 sm:gap-5">
          {STEPS.map((s) => (
            <li key={s.title} className="flex gap-4 rounded-[var(--radius-card)] bg-white p-5 shadow-[var(--shadow-card)] sm:block sm:p-7">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-coral-500 text-navy-950"><s.icon size={22} aria-hidden /></span>
              <div><h3 className="font-display text-lg font-bold sm:mt-4">{s.title}</h3><p className="mt-1 text-[0.9375rem] leading-relaxed text-navy-600">{s.text}</p></div>
            </li>
          ))}
        </ol>
      </section>

      <section className="mt-12 grid items-center gap-8 lg:mt-20 lg:grid-cols-[1.1fr_1fr] lg:gap-16" aria-labelledby="t-ici">
        <div className="arch aspect-[5/4] w-full max-w-md justify-self-center lg:order-last lg:max-w-none"><img src={asset("/media/guides/nutrition-veterinaire.webp")} srcSet={`${asset("/media/guides/nutrition-veterinaire-s.webp")} 600w, ${asset("/media/guides/nutrition-veterinaire.webp")} 1200w`} sizes="(min-width: 1024px) 560px, 92vw" alt="Chat devant sa gamelle et sa fontaine à eau" width={1200} height={900} loading="lazy" /></div>
        <div>
          <h2 id="t-ici" className="title-xl">Ce que vous trouvez ici</h2>
          <ul className="prose-aura mt-4 grid gap-2">
            <li>Des marques reconnues, dont Royal Canin, Virbac, Josera, Beaphar et Inaba.</li>
            <li>Des fiches claires : formats, prix au kilo, conseils d'utilisation.</li>
            <li>Une disponibilité tenue à jour : chaque fiche indique si l'article est en stock ou en rupture.</li>
          </ul>
          <div className="mt-6 flex flex-wrap gap-3"><Link href="/marques/" className="btn btn-navy">Voir les marques</Link><Link href="/contact/" className="btn btn-outline">Nous écrire</Link></div>
        </div>
      </section>
    </div>
  );
}
