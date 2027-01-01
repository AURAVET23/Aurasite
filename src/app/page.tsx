/* eslint-disable @next/next/no-img-element */
import type { Metadata } from "next";
import "./titre-accueil.css";
import Link from "@/components/ui/Link";
import { ArrowRight, Banknote, MapPin, MessageCircle, Truck } from "lucide-react";
import { ROW, VET, homeData } from "@/lib/home";
import { guideCover, guides } from "@/lib/guides";
import { asset, site } from "@/lib/config";
import { Reveal } from "@/components/motion/Reveal";
import { Marquee } from "@/components/motion/Marquee";
import { Parallax } from "@/components/motion/Parallax";
import { ProductRow } from "@/components/product/ProductRow";
import { Bete } from "@/components/ui/Bete";
import { PorteLien } from "@/components/home/Porte";
import { Portes } from "@/components/home/Portes";
import { Journee } from "@/components/home/Journee";
import { VetPicks } from "@/components/home/VetPicks";
import { ForYourPet } from "@/components/product/ForYourPet";
import { hand } from "@/components/ui/hand";

const thumb = (file: string | null) => (file ? asset(`/media/p/s/${file.replace(/\.[^.]+$/, "")}.webp`) : asset("/brand/photo-a-venir.webp"));

/** Le croissant du logo, en soulignement : il se trace à l'arrivée sur la page. */
function Underline() {
  return <svg viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden><path d="M1 7 Q 50 -3 99 6" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" vectorEffect="non-scaling-stroke" /></svg>;
}
/** Petit croissant, séparateur des bandeaux défilants. */
function Crescent({ className = "" }: { className?: string }) {
  return <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden className={className}><path d="M20 4a10 10 0 1 1-16 12" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" /></svg>;
}

function SectionHead({ id, title, sub, href, link }: { id?: string; title: string; sub?: string; href?: string; link?: string }) {
  return (
    <Reveal className="mb-7 flex items-end justify-between gap-4">
      <div>
        <h2 id={id} className="title-xl">{title}</h2>
        {sub && <p className="mt-2 max-w-xl max-sm:hidden text-[0.9375rem] leading-relaxed text-navy-600">{sub}</p>}
      </div>
      {href && (
        <Link href={href} className="link-arrow hidden min-h-11 shrink-0 items-center gap-1.5 text-sm font-bold text-navy-900 hover:text-coral-700 sm:inline-flex">
          {link} <ArrowRight size={16} aria-hidden />
        </Link>
      )}
    </Reveal>
  );
}
/** Fonds des petites portes, à tour de rôle. */
const TINTS = ["bg-peach", "bg-mist", "bg-saffron-100", "bg-lagoon-100"];

export const metadata: Metadata = { alternates: { canonical: "/" } };

export default function HomePage() {
  const d = homeData();
  const promises = ["Paiement à la livraison", "Livraison partout en Tunisie", "Retrait gratuit à la clinique vétérinaire AURA", "Commande sans compte", "Une équipe qui répond à vos questions"];

  return (
    <>
      {/* ───── Haut de page : deux portes, le chat et le chien en sortent ─────
          Ordinateur : la scène reste à l'écran pendant que les portes basculent (`.scene` dans globals.css), puis la page continue. */}
      <div className="scene">
      <div className="scene-cadre">
      <section className="relative overflow-hidden">
        <Parallax decorative speed={0.14} className="pointer-events-none absolute -left-48 top-[44%] h-[30rem] w-[30rem] rounded-full bg-mist/70" />
        <Parallax decorative speed={0.26} className="pointer-events-none absolute -right-20 -top-24 h-56 w-56 rounded-full bg-saffron-100 lg:-right-28 lg:h-64 lg:w-64" />
        <div className="seuil container-page relative pt-5 sm:pt-8 lg:grid-cols-[minmax(0,1.16fr)_minmax(0,1fr)] lg:gap-x-12 lg:pt-[clamp(2rem,8vh,5rem)]">
          <div className="self-center lg:pb-[clamp(1.25rem,5vh,3rem)]">
            <h1 className="hero-title animate-rise text-[length:var(--titre)] font-extrabold leading-[0.97]">
              Tout pour votre chat et votre chien, livré <span className="crescent-underline">partout en Tunisie<Underline /></span>
            </h1>
            <p className="animate-rise mt-9 hidden max-w-lg text-lg leading-relaxed text-navy-700 sm:block lg:mt-[clamp(2.25rem,5.4vh,3rem)]" style={{ animationDelay: "140ms" }}>
              Croquettes, litières, friandises et accessoires, de Royal Canin à <span className="whitespace-nowrap">Julius-K9</span>. Vous payez à la livraison, ou vous retirez gratuitement votre commande à la clinique vétérinaire AURA.
            </p>
            <p className={`animate-rise ${hand} mt-[clamp(1rem,3vh,1.75rem)] hidden text-[1.75rem] text-coral-700 lg:block`} style={{ animationDelay: "420ms" }}>Commandez en quelques clics, on s'occupe du reste</p>
          </div>
          <div className="seuil-portes relative mx-auto w-full max-w-[38rem] self-end lg:max-w-none">
            <div aria-hidden className="animate-bob absolute right-[9%] top-[-22%] hidden h-28 w-28 rounded-full bg-saffron-300 lg:block" />
            <Portes>
              <PorteLien animal="chat" label="Le rayon chat" delay={80} />
              <PorteLien animal="chien" label="Le rayon chien" delay={200} />
            </Portes>
          </div>
        </div>
        <p className={`container-page animate-rise ${hand} py-4 text-center text-[1.3125rem] text-coral-700 sm:text-[1.625rem] lg:hidden`} style={{ animationDelay: "420ms" }}>Commandez en quelques clics, on s'occupe du reste</p>
      </section>

      {/* ───── Bandeau des promesses ───── */}
      <section aria-label="Nos engagements en bref" className="bg-navy-900 py-4 text-white">
        <Marquee control label="Nos engagements" speed={42} items={promises.map((t) => <span key={t} className="flex items-center gap-4 px-5 font-display text-base font-bold sm:text-lg"><Crescent className="text-coral-400" /> {t}</span>)} />
      </section>
      </div>
      <div aria-hidden className="scene-course" />
      </div>

      {/* ───── Grands rayons : chaque rayon derrière sa petite porte ───── */}
      <section className="container-page mt-12 lg:mt-20" aria-labelledby="t-cats">
        <SectionHead id="t-cats" title="Les grands rayons de la boutique" />
        <ul className="scroll-row scroll-row-bleed lg:grid lg:grid-cols-8 lg:gap-4 lg:overflow-visible">
          {d.popular.map((c, i) => (
            <Reveal as="li" key={c.path} delay={i * 50} className="w-[7.5rem] lg:w-auto">
              <Link href={`/${c.path}/`} className="group block text-center">
                <span className={`petite-porte aspect-[4/5] transition-transform duration-300 group-hover:-translate-y-1.5 ${TINTS[i % 4]}`}>
                  <img src={thumb(c.image)} alt="" width={160} height={160} loading="lazy" className="transition-transform duration-300 group-hover:scale-110" />
                </span>
                <span className="mt-2.5 block font-display text-[0.9375rem] font-bold leading-tight">{c.label}</span>
                <span className="text-xs text-navy-500">{c.count} produit{c.count > 1 ? "s" : ""}</span>
              </Link>
            </Reveal>
          ))}
        </ul>
      </section>

      {/* ───── Notre sélection ───── */}
      <section className="container-page mt-12 lg:mt-20" aria-labelledby="t-sel">
        <SectionHead id="t-sel" title="Notre sélection" sub="Les indispensables du quotidien, pour un chat comme pour un chien : le repas, la litière, la sortie, la toilette." />
        <ProductRow items={d.selection} label="Notre sélection" limit={ROW} />
      </section>

      {/* ───── Suggestions pour l'animal du client connecté ───── */}
      <ForYourPet className="container-page mt-16" />

      {/* ───── Acheter par besoin + assistant de choix ───── */}
      <section className="container-page mt-14 lg:mt-20" aria-labelledby="t-besoin">
        <div className="grid gap-5 lg:grid-cols-[1fr_1.15fr]">
          <Reveal className="rounded-[var(--radius-tile)] bg-white p-6 shadow-[var(--shadow-card)] sm:p-9">
            <h2 id="t-besoin" className="title-xl">Acheter par besoin</h2>
            <p className="mt-2 text-navy-600">L'alimentation adaptée à son âge, à sa taille ou à sa stérilisation.</p>
            <ul className="mt-5 flex flex-wrap gap-2.5 sm:mt-6">
              {d.needs.map((n) => (
                <li key={n.href}><Link href={n.href} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-sand px-4 py-2 font-display text-[0.9375rem] font-bold text-navy-900 shadow-[inset_0_0_0_1.5px_var(--color-line)] transition hover:-translate-y-0.5 hover:bg-peach">{n.label} <span className="text-xs font-semibold text-navy-500">{n.count}</span></Link></li>
              ))}
            </ul>
          </Reveal>
          <Reveal delay={100} className="relative mt-5 rounded-[var(--radius-tile)] bg-saffron-300 p-6 sm:p-9 lg:mt-0">
            <span aria-hidden className="bandeau-vue"><Bete animal="chat" sizes="220px" className="!right-[-3%] !top-auto !h-[13.5rem] bottom-[-3.5rem] sm:!right-[24%] sm:!h-[19rem]" /><Bete animal="chien" sizes="240px" className="!right-[1%] !top-auto !hidden !h-[21rem] bottom-[-3.5rem] sm:!block" /></span>
            <div className="relative max-w-[15rem] sm:max-w-[17rem]">
              <h2 className="title-xl">Vous hésitez ?</h2>
              <p className="mt-2 text-navy-800">Quelques questions sur votre compagnon, et vous voyez les aliments qui lui correspondent.</p>
              <div className="mt-5 flex flex-wrap gap-2.5">
                <Link href="/trouver-son-alimentation/?animal=chat" className="btn btn-navy">Pour mon chat</Link>
                <Link href="/trouver-son-alimentation/?animal=chien" className="btn btn-navy">Pour mon chien</Link>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* ───── Une journée avec lui ───── */}
      <Journee />

      {/* ───── Chat ───── */}
      <section className="container-page mt-14 lg:mt-20" aria-labelledby="t-chat">
        <SectionHead id="t-chat" title="Pour votre chat" href="/chat/" link="Tout le rayon chat" />
        <ProductRow items={d.cat} label="Produits pour chat" limit={ROW} />
      </section>

      {/* ───── Nutrition vétérinaire ───── */}
      <section className="container-page mt-14 lg:mt-20" aria-labelledby="t-vet">
        <Reveal className="relative overflow-hidden rounded-[var(--radius-tile)] bg-navy-900 p-6 sm:p-10">
          <div aria-hidden className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full border-[18px] border-navy-800" />
          <div className="relative grid gap-8 xl:grid-cols-[0.9fr_1.6fr] xl:items-center">
            <div className="max-w-2xl">
              <h2 id="t-vet" className="title-xl text-white">Nutrition vétérinaire</h2>
              <p className="mt-3 text-[0.9375rem] leading-relaxed text-navy-200">Les aliments Royal Canin Veterinary et Virbac Veterinary HPM s&apos;utilisent sur recommandation de votre vétérinaire.</p>
              <p className="mt-3 font-display text-lg font-semibold leading-snug text-coral-300">{site.vetMention}</p>
              <Link href="/nutrition-veterinaire/" className="btn btn-primary mt-6">Voir la gamme vétérinaire <ArrowRight size={17} aria-hidden /></Link>
            </div>
            <VetPicks items={d.vet} limit={VET} />
          </div>
        </Reveal>
      </section>

      {/* ───── Chien ───── */}
      <section className="container-page mt-14 lg:mt-20" aria-labelledby="t-chien">
        <SectionHead id="t-chien" title="Pour votre chien" href="/chien/" link="Tout le rayon chien" />
        <ProductRow items={d.dog} label="Produits pour chien" limit={ROW} />
      </section>

      {/* ───── Marques : un grand défilé de noms ; la page des marques les montre toutes ───── */}
      <section className="mt-14 lg:mt-20" aria-labelledby="t-brands">
        <div className="container-page"><SectionHead id="t-brands" title="Les marques du catalogue" href="/marques/" link="Toutes les marques" /></div>
        <div className="border-y border-line bg-white py-5" aria-hidden>
          <Marquee label="Marques" speed={46} items={d.topBrands.map((b, i) => <span key={b.slug} className={`flex items-center gap-6 px-6 font-display text-3xl font-extrabold tracking-tight sm:text-5xl ${i % 2 ? "text-coral-500" : "text-navy-900"}`} style={{ fontVariationSettings: '"wdth" 82' }}>{b.name}<Crescent className="text-saffron-500" /></span>)} />
        </div>
        <p className="container-page mt-4 sm:hidden"><Link href="/marques/" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-bold text-navy-900">Toutes les marques <ArrowRight size={16} aria-hidden /></Link></p>
      </section>

      {/* ───── Guides ───── */}
      <section className="container-page mt-12 lg:mt-20" aria-labelledby="t-guides">
        <SectionHead id="t-guides" title="Bien choisir, bien utiliser" href="/guides/" link="Tous les guides" />
        <ul className="scroll-row scroll-row-bleed lg:grid lg:grid-cols-4 lg:gap-5 lg:overflow-visible">
          {guides.slice(0, 4).map((g, i) => (
            <Reveal as="li" key={g.slug} delay={i * 70} className="w-[70vw] max-w-xs lg:w-auto lg:max-w-none">
              <Link href={`/guides/${g.slug}/`} className="group block h-full overflow-hidden rounded-[var(--radius-card)] bg-white shadow-[var(--shadow-card)] transition hover:-translate-y-1 hover:shadow-[var(--shadow-pop)]">
                <div className="overflow-hidden"><img src={asset(guideCover(g, "s"))} alt="" width={600} height={450} loading="lazy" className="aspect-[4/3] w-full object-cover transition-transform duration-700 group-hover:scale-105" /></div>
                <div className="p-5">
                  <h3 className="font-display text-lg font-bold leading-snug group-hover:text-coral-700">{g.title}</h3>
                  <p className="mt-1.5 line-clamp-2 text-sm text-navy-600">{g.excerpt}</p>
                </div>
              </Link>
            </Reveal>
          ))}
        </ul>
      </section>

      {/* ───── Engagements : une seule carte, chaque promesse dite une fois ───── */}
      <section className="container-page mt-14 lg:mt-20" aria-label="Nos engagements">
        <Reveal as="ul" className="grid rounded-[var(--radius-tile)] bg-white px-5 shadow-[var(--shadow-card)] max-lg:divide-y max-lg:divide-line sm:px-8 lg:grid-cols-4 lg:gap-8 lg:py-9">
          {[
            { icon: Banknote, title: "Paiement à la livraison", text: "En espèces, à la réception de votre colis.", tone: "bg-peach text-coral-700" },
            { icon: Truck, title: "Livraison partout en Tunisie", text: "À partir de 9 DT. Frais confirmés avant envoi pour les articles volumineux.", tone: "bg-mist text-navy-800" },
            { icon: MapPin, title: "Retrait gratuit à la clinique vétérinaire AURA", text: "À notre point de retrait, 7j/7.", tone: "bg-lagoon-100 text-lagoon-800" },
            { icon: MessageCircle, title: "Une équipe qui répond", text: "Nous vous aidons à choisir avant de commander.", tone: "bg-saffron-100 text-saffron-700" },
          ].map((r) => (
            <li key={r.title} className="flex items-center gap-4 py-4 lg:block lg:py-0">
              <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-full lg:h-12 lg:w-12 ${r.tone}`}><r.icon size={22} aria-hidden /></span>
              <div>
                <h3 className="font-display text-base font-bold lg:mt-4 lg:text-lg">{r.title}</h3>
                <p className="mt-0.5 text-sm leading-snug text-navy-600 lg:mt-1.5 lg:leading-relaxed">{r.text}</p>
              </div>
            </li>
          ))}
        </Reveal>
      </section>
    </>
  );
}
