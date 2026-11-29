/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { ArrowRight, Banknote, ListChecks, MapPin, MessageCircle, Stethoscope, Truck } from "lucide-react";
import { homeData } from "@/lib/home";
import { guides } from "@/lib/guides";
import { site, whatsappLink, asset } from "@/lib/config";
import { formatPrice } from "@/lib/format";
import { Mascot } from "@/components/ui/Mascot";
import { ProductRow } from "@/components/product/ProductRow";
import { ProductCard } from "@/components/product/ProductCard";
import { ForYourPet } from "@/components/product/ForYourPet";

const thumb = (file: string | null) => (file ? asset(`/media/p/s/${file.replace(/\.[^.]+$/, "")}.webp`) : asset("/brand/photo-a-venir.webp"));

function SectionHead({ title, href, link }: { title: string; href?: string; link?: string }) {
  return (
    <div className="mb-6 flex items-end justify-between gap-4">
      <h2 className="text-2xl font-extrabold sm:text-[1.75rem]">{title}</h2>
      {href && (
        <Link href={href} className="group hidden min-h-6 shrink-0 items-center gap-1 text-sm font-bold text-navy-900 hover:text-coral-700 sm:inline-flex">
          {link} <ArrowRight size={16} aria-hidden className="transition-transform group-hover:translate-x-1" />
        </Link>
      )}
    </div>
  );
}

export default function HomePage() {
  const d = homeData();
  const wa = whatsappLink("Bonjour AURA PET SHOP, j'ai besoin d'un conseil pour mon animal.");
  const floats = ["left-0 top-[9%]", "right-0 top-[3%]", "right-[-2%] top-[46%]"];

  return (
    <>
      {/* ───── Hero ───── */}
      <section className="relative overflow-hidden">
        <div aria-hidden className="pointer-events-none absolute -left-40 bottom-[-14rem] h-[26rem] w-[26rem] rounded-full bg-mist" />
        <div className="container-page relative grid items-center gap-8 pb-12 pt-8 lg:grid-cols-[1.05fr_1fr] lg:gap-12 lg:pb-20 lg:pt-14">
          <div className="max-w-xl">
            <h1 className="animate-rise text-[2.375rem] font-extrabold leading-[1.05] sm:text-5xl lg:text-[3.5rem]">
              Tout pour votre chat et votre chien,
              <span className="block text-coral-600">livré partout en Tunisie</span>
            </h1>
            <p className="animate-rise mt-5 max-w-lg text-lg leading-relaxed text-navy-700" style={{ animationDelay: "80ms" }}>
              AURA PET SHOP, l'animalerie en ligne associée à une clinique vétérinaire : croquettes, litières, friandises et accessoires. Vous payez à la livraison ou vous retirez gratuitement à Hammamet.
            </p>
            <div className="animate-rise mt-7 flex flex-wrap gap-3" style={{ animationDelay: "160ms" }}>
              <Link href="/chat/" className="btn btn-primary btn-lg">Voir le rayon chat</Link>
              <Link href="/chien/" className="btn btn-navy btn-lg">Voir le rayon chien</Link>
            </div>
            <ul className="animate-rise mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm font-semibold text-navy-800" style={{ animationDelay: "240ms" }}>
              <li className="flex items-center gap-2"><Banknote size={18} aria-hidden className="text-coral-600" /> Paiement à la livraison</li>
              <li className="flex items-center gap-2"><Truck size={18} aria-hidden className="text-coral-600" /> Partout en Tunisie</li>
              <li className="flex items-center gap-2"><MapPin size={18} aria-hidden className="text-coral-600" /> Retrait à Hammamet</li>
            </ul>
          </div>

          <div className="animate-rise relative mx-auto aspect-[1/0.92] w-full max-w-[34rem]" style={{ animationDelay: "120ms" }}>
            <div className="aura absolute inset-x-[7%] bottom-0 top-[4%] text-[1.4rem] sm:text-[1.9rem]" aria-hidden />
            <Mascot kind="duo" className="absolute bottom-[7%] left-1/2 w-[64%] -translate-x-1/2" />
            {d.hero.map((p, i) => (
              <Link
                key={p.id}
                href={`/p/${p.slug}/`}
                className={`absolute ${floats[i]} ${i === 2 ? "hidden sm:flex" : "flex"} w-[41%] max-w-[13.5rem] items-center gap-2.5 rounded-2xl bg-white p-2 pr-3 shadow-[var(--shadow-pop)] transition-transform hover:-translate-y-1 sm:p-2.5`}
              >
                <img src={thumb(p.image)} alt="" width={64} height={64} className="h-12 w-12 shrink-0 object-contain sm:h-16 sm:w-16" />
                <span className="min-w-0">
                  <span className="line-clamp-2 text-[0.6875rem] font-medium leading-tight text-navy-800 sm:text-xs">{p.name}</span>
                  <span className="mt-0.5 block text-xs font-extrabold tabular-nums text-navy-900 sm:text-sm">{p.priceMax > p.priceMin ? "dès " : ""}{formatPrice(p.priceMin)}</span>
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* ───── Univers ───── */}
      <section className="container-page" aria-label="Nos univers">
        <div className="grid gap-4 md:grid-cols-3">
          <Link href="/chat/" className="group relative flex min-h-52 flex-col justify-between overflow-hidden rounded-[var(--radius-tile)] bg-peach p-6 sm:min-h-60">
            <div>
              <h2 className="text-2xl font-extrabold">Tout pour votre chat</h2>
              <p className="mt-1 max-w-[13rem] text-sm text-navy-700">Croquettes, pâtées, litières, arbres à chat et jouets.</p>
            </div>
            <span className="inline-flex items-center gap-1 text-sm font-bold">Découvrir <ArrowRight size={16} aria-hidden className="transition-transform group-hover:translate-x-1" /></span>
            <Mascot kind="chat" className="absolute -bottom-4 right-3 h-40 w-auto transition-transform duration-300 group-hover:-translate-y-1 sm:h-48" />
          </Link>
          <Link href="/chien/" className="group relative flex min-h-52 flex-col justify-between overflow-hidden rounded-[var(--radius-tile)] bg-mist p-6 sm:min-h-60">
            <div>
              <h2 className="text-2xl font-extrabold">Tout pour votre chien</h2>
              <p className="mt-1 max-w-[13rem] text-sm text-navy-700">Croquettes, friandises, harnais, laisses et couchages.</p>
            </div>
            <span className="inline-flex items-center gap-1 text-sm font-bold">Découvrir <ArrowRight size={16} aria-hidden className="transition-transform group-hover:translate-x-1" /></span>
            <Mascot kind="chien" className="absolute -bottom-4 right-3 h-40 w-auto transition-transform duration-300 group-hover:-translate-y-1 sm:h-48" />
          </Link>
          <Link href="/nutrition-veterinaire/" className="group relative flex min-h-52 flex-col justify-between overflow-hidden rounded-[var(--radius-tile)] bg-navy-900 p-6 text-white sm:min-h-60">
            <div>
              <span className="mb-3 grid h-11 w-11 place-items-center rounded-full bg-coral-500 text-navy-950"><Stethoscope size={22} aria-hidden /></span>
              <h2 className="text-2xl font-extrabold text-white">Nutrition vétérinaire</h2>
              <p className="mt-1 max-w-xs text-sm text-navy-200">Sous l’accompagnement d’AURA Clinique Vétérinaire Hammamet.</p>
            </div>
            <span className="inline-flex items-center gap-1 text-sm font-bold text-coral-300">Voir la gamme <ArrowRight size={16} aria-hidden className="transition-transform group-hover:translate-x-1" /></span>
          </Link>
        </div>
      </section>

      {/* ───── Catégories populaires ───── */}
      <section className="container-page mt-16" aria-labelledby="t-cats">
        <h2 id="t-cats" className="mb-6 text-2xl font-extrabold sm:text-[1.75rem]">Les rayons les plus consultés</h2>
        <ul className="scroll-row -mx-4 px-4 sm:-mx-6 sm:px-6 lg:mx-0 lg:grid lg:grid-cols-8 lg:gap-4 lg:overflow-visible lg:px-0">
          {d.popular.map((c, i) => (
            <li key={c.path} className="w-[7.25rem] lg:w-auto">
              <Link href={`/${c.path}/`} className="group block text-center">
                <span className={`aura ${i % 2 ? "aura-blue" : ""} mx-auto block aspect-square w-full text-[0.8rem]`}>
                  <img src={thumb(c.image)} alt="" width={160} height={160} loading="lazy" className="blend absolute inset-[19%] h-[62%] w-[62%] object-contain transition-transform duration-300 group-hover:scale-110" />
                </span>
                <span className="mt-2 block font-display text-sm font-bold leading-tight">{c.label}</span>
                <span className="text-xs text-navy-500">{c.count} produits</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {/* ───── Suggestions pour l'animal du client connecté ───── */}
      <ForYourPet className="container-page mt-16" />

      {/* ───── Acheter par besoin + assistant de choix ───── */}
      <section className="container-page mt-16" aria-labelledby="t-besoin">
        <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
          <div className="rounded-[var(--radius-tile)] bg-white p-6 shadow-[var(--shadow-card)] sm:p-8">
            <h2 id="t-besoin" className="text-2xl font-extrabold sm:text-[1.75rem]">Acheter par besoin</h2>
            <p className="mt-1.5 text-navy-600">L'alimentation adaptée à son âge, à sa taille ou à sa stérilisation.</p>
            <ul className="mt-5 flex flex-wrap gap-2.5">
              {d.needs.map((n) => (
                <li key={n.href}><Link href={n.href} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-sand px-4 py-2 font-display text-[0.9375rem] font-bold text-navy-900 shadow-[inset_0_0_0_1.5px_var(--color-line)] transition hover:bg-peach">{n.label} <span className="text-xs font-semibold text-navy-500">{n.count}</span></Link></li>
              ))}
              <li><Link href="/nutrition-veterinaire/" className="inline-flex min-h-11 items-center gap-2 rounded-full bg-navy-900 px-4 py-2 font-display text-[0.9375rem] font-bold text-white transition hover:bg-navy-800"><Stethoscope size={16} aria-hidden /> Nutrition vétérinaire</Link></li>
            </ul>
          </div>
          <div className="flex flex-col justify-between gap-5 rounded-[var(--radius-tile)] bg-peach p-6 sm:p-8">
            <div>
              <span className="grid h-12 w-12 place-items-center rounded-full bg-white text-coral-700"><ListChecks size={22} aria-hidden /></span>
              <h2 className="mt-4 text-2xl font-extrabold">Vous hésitez ?</h2>
              <p className="mt-1.5 text-navy-700">Répondez à quatre questions sur votre compagnon : nous vous montrons les aliments qui lui correspondent.</p>
            </div>
            <Link href="/trouver-son-alimentation/" className="btn btn-navy self-start">Trouver la bonne alimentation</Link>
          </div>
        </div>
      </section>

      {/* ───── Notre sélection ───── */}
      <section className="container-page mt-16" aria-labelledby="t-sel">
        <SectionHead title="Notre sélection" />
        <span id="t-sel" className="sr-only">Notre sélection</span>
        <ProductRow items={d.selection} label="Notre sélection" />
      </section>

      {/* ───── Réassurance ───── */}
      <section className="container-page mt-16" aria-label="Nos engagements">
        <ul className="grid gap-px overflow-hidden rounded-[var(--radius-tile)] bg-line sm:grid-cols-2 lg:grid-cols-4">
          {[
            { icon: Banknote, title: "Paiement à la livraison", text: "Vous réglez en espèces à la réception de votre colis." },
            { icon: Truck, title: "Livraison partout en Tunisie", text: "9 DT pour les colis de moins de 5 kg. Frais confirmés avant envoi pour les colis lourds." },
            { icon: MapPin, title: "Retrait gratuit à Hammamet", text: `Récupérez votre commande à ${site.clinic}.` },
            { icon: MessageCircle, title: "Une équipe qui répond", text: "Une question sur un produit ? Nous vous aidons à choisir avant de commander." },
          ].map((r) => (
            <li key={r.title} className="flex gap-4 bg-white p-6">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-peach text-coral-700"><r.icon size={22} aria-hidden /></span>
              <div>
                <h3 className="font-display text-base font-bold">{r.title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-navy-600">{r.text}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {/* ───── Chat ───── */}
      <section className="container-page mt-16" aria-label="Pour votre chat">
        <SectionHead title="Pour votre chat" href="/chat/" link="Tout le rayon chat" />
        <ProductRow items={d.cat} label="Produits pour chat" />
      </section>

      {/* ───── Nutrition vétérinaire ───── */}
      <section className="container-page mt-16" aria-labelledby="t-vet">
        <div className="relative overflow-hidden rounded-[var(--radius-tile)] bg-navy-900 p-6 sm:p-10">
          <div aria-hidden className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-navy-800" />
          <div className="relative grid gap-8 lg:grid-cols-[0.9fr_1.6fr] lg:items-center">
            <div>
              <h2 id="t-vet" className="text-3xl font-extrabold text-white">Nutrition vétérinaire</h2>
              <p className="mt-3 font-display text-lg font-semibold leading-snug text-coral-300">Sous l’accompagnement d’AURA Clinique Vétérinaire Hammamet.</p>
              <p className="mt-3 text-[0.9375rem] leading-relaxed text-navy-200">Royal Canin Veterinary et Virbac Veterinary HPM : des aliments formulés pour un besoin précis, à utiliser sur recommandation de votre vétérinaire.</p>
              <Link href="/nutrition-veterinaire/" className="btn btn-primary mt-6">Voir la gamme vétérinaire</Link>
            </div>
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {d.vet.map((p) => (
                <li key={p.id}><ProductCard p={p} compact /></li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* ───── Chien ───── */}
      <section className="container-page mt-16" aria-label="Pour votre chien">
        <SectionHead title="Pour votre chien" href="/chien/" link="Tout le rayon chien" />
        <ProductRow items={d.dog} label="Produits pour chien" />
      </section>

      {/* ───── Marques ───── */}
      <section className="container-page mt-16" aria-labelledby="t-brands">
        <div className="mb-6 flex items-end justify-between gap-4">
          <h2 id="t-brands" className="text-2xl font-extrabold sm:text-[1.75rem]">Les marques du catalogue</h2>
          <Link href="/marques/" className="group hidden min-h-6 items-center gap-1 text-sm font-bold hover:text-coral-700 sm:inline-flex">Toutes les marques <ArrowRight size={16} aria-hidden className="transition-transform group-hover:translate-x-1" /></Link>
        </div>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {d.topBrands.map((b) => (
            <li key={b.slug}>
              <Link href={`/marques/${b.slug}/`} className="flex h-20 flex-col items-center justify-center rounded-2xl bg-white px-3 text-center shadow-[var(--shadow-card)] transition hover:shadow-[var(--shadow-pop)]">
                <span className="font-display text-base font-extrabold tracking-tight">{b.name}</span>
                <span className="text-xs text-navy-500">{b.count} produits</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {/* ───── Guides ───── */}
      <section className="container-page mt-16" aria-labelledby="t-guides">
        <div className="mb-6 flex items-end justify-between gap-4">
          <h2 id="t-guides" className="text-2xl font-extrabold sm:text-[1.75rem]">Bien choisir, bien utiliser</h2>
          <Link href="/guides/" className="group hidden min-h-6 items-center gap-1 text-sm font-bold hover:text-coral-700 sm:inline-flex">Tous les guides <ArrowRight size={16} aria-hidden className="transition-transform group-hover:translate-x-1" /></Link>
        </div>
        <ul className="scroll-row -mx-4 px-4 sm:-mx-6 sm:px-6 lg:mx-0 lg:grid lg:grid-cols-4 lg:gap-5 lg:overflow-visible lg:px-0">
          {guides.slice(0, 4).map((g) => (
            <li key={g.slug} className="w-[70vw] max-w-xs lg:w-auto lg:max-w-none">
              <Link href={`/guides/${g.slug}/`} className="group block overflow-hidden rounded-[var(--radius-card)] bg-white shadow-[var(--shadow-card)] transition hover:shadow-[var(--shadow-pop)]">
                <img src={asset(`/media/guides/${g.image}.webp`)} alt="" width={600} height={600} loading="lazy" className="aspect-[4/3] w-full object-cover object-top" />
                <div className="p-5">
                  <h3 className="font-display text-lg font-bold leading-snug group-hover:text-coral-700">{g.title}</h3>
                  <p className="mt-1.5 line-clamp-2 text-sm text-navy-600">{g.excerpt}</p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {/* ───── Clinique ───── */}
      <section className="container-page mt-16" aria-labelledby="t-clinic">
        <div className="relative grid items-center gap-8 overflow-hidden rounded-[var(--radius-tile)] bg-sand p-6 sm:p-10 lg:grid-cols-[1.4fr_1fr]">
          <div>
            <h2 id="t-clinic" className="text-2xl font-extrabold sm:text-3xl">Une animalerie adossée à une clinique vétérinaire</h2>
            <p className="mt-3 max-w-xl leading-relaxed text-navy-700">
              AURA PET SHOP est associée à {site.clinic}. Vous commandez en ligne, puis vous choisissez : livraison à domicile partout en Tunisie, ou retrait gratuit à la clinique.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href="/retrait-hammamet/" className="btn btn-navy">Comment fonctionne le retrait</Link>
              {wa ? <a href={wa} target="_blank" rel="noopener" className="btn btn-outline"><MessageCircle size={18} aria-hidden /> Poser une question</a> : <Link href="/contact/" className="btn btn-outline">Nous contacter</Link>}
            </div>
          </div>
          <div className="relative mx-auto hidden aspect-square w-56 lg:block">
            <div className="aura absolute inset-0 text-[1.2rem]" aria-hidden />
            <img src={asset("/brand/symbole.png")} alt="" width={269} height={320} className="absolute inset-[22%] h-[56%] w-[56%] object-contain" />
          </div>
        </div>
      </section>
    </>
  );
}
