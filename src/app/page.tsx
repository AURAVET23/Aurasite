/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { ArrowRight, Banknote, HeartPulse, ListChecks, MapPin, MessageCircle, Stethoscope, Truck } from "lucide-react";
import { homeData } from "@/lib/home";
import { guides } from "@/lib/guides";
import { site, whatsappLink, asset } from "@/lib/config";
import { Reveal } from "@/components/motion/Reveal";
import { Marquee } from "@/components/motion/Marquee";
import { ClinicGallery } from "@/components/home/ClinicGallery";
import { clinic, clinicPhotos } from "@/lib/clinic";
import { ProductRow } from "@/components/product/ProductRow";
import { ProductCard } from "@/components/product/ProductCard";
import { ForYourPet } from "@/components/product/ForYourPet";

const thumb = (file: string | null) => (file ? asset(`/media/p/s/${file.replace(/\.[^.]+$/, "")}.webp`) : asset("/brand/photo-a-venir.webp"));

/** Le croissant du logo, en soulignement : il se trace à l'arrivée sur la page. */
function Underline() {
  return <svg viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden><path d="M1 7 Q 50 -3 99 6" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" vectorEffect="non-scaling-stroke" /></svg>;
}
/** Petit croissant, séparateur des bandeaux défilants. */
function Crescent({ className = "" }: { className?: string }) {
  return <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden className={className}><path d="M20 4a10 10 0 1 1-16 12" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" /></svg>;
}
const photo = (name: string) => ({ src: asset(`/media/site/${name}.webp`), srcSet: `${asset(`/media/site/${name}-s.webp`)} 640w, ${asset(`/media/site/${name}.webp`)} 1280w` });

function SectionHead({ id, title, href, link }: { id?: string; title: string; href?: string; link?: string }) {
  return (
    <Reveal className="mb-7 flex items-end justify-between gap-4">
      <h2 id={id} className="title-xl">{title}</h2>
      {href && (
        <Link href={href} className="link-arrow hidden min-h-6 shrink-0 items-center gap-1.5 text-sm font-bold text-navy-900 hover:text-coral-700 sm:inline-flex">
          {link} <ArrowRight size={16} aria-hidden />
        </Link>
      )}
    </Reveal>
  );
}

export default function HomePage() {
  const d = homeData();
  const wa = whatsappLink("Bonjour AURA PET SHOP, j'ai besoin d'un conseil pour mon animal.");
  const gallery = clinicPhotos().map((f) => asset(f));
  const promises = ["Paiement à la livraison", "Livraison partout en Tunisie", "Retrait gratuit à Hammamet", `La boutique associée à ${site.clinic}`, "Commande sans compte"];

  return (
    <>
      {/* ───── Hero : deux portraits dans des arches, le croissant du logo derrière ───── */}
      <section className="relative overflow-hidden">
        <div aria-hidden className="pointer-events-none absolute -left-48 top-[38%] h-[30rem] w-[30rem] rounded-full bg-mist/70" />
        <div aria-hidden className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full bg-saffron-100" />
        <div className="container-page relative grid items-center gap-10 pb-14 pt-8 lg:grid-cols-[1.08fr_1fr] lg:gap-14 lg:pb-24 lg:pt-16">
          <div className="max-w-2xl">
            <p className="animate-rise mb-5 inline-flex items-center gap-2.5 rounded-full bg-white py-1.5 pl-1.5 pr-4 text-sm font-semibold text-navy-800 shadow-[var(--shadow-card)]">
              <span className="grid h-7 w-7 place-items-center rounded-full bg-lagoon-100 text-lagoon-800"><Stethoscope size={15} aria-hidden /></span>
              La boutique associée à {site.clinic}
            </p>
            <h1 className="animate-rise text-[2.75rem] font-extrabold leading-[0.98] sm:text-6xl lg:text-[4.5rem]" style={{ fontVariationSettings: '"wdth" 86', animationDelay: "60ms" }}>
              Tout pour votre chat et votre chien, <span className="crescent-underline">livré partout<Underline /></span> en Tunisie
            </h1>
            <p className="animate-rise mt-7 max-w-lg text-lg leading-relaxed text-navy-700" style={{ animationDelay: "140ms" }}>
              Croquettes, litières, friandises et accessoires, choisis près d'une clinique vétérinaire. Vous payez à la livraison, ou vous retirez gratuitement votre commande à Hammamet.
            </p>
            <div className="animate-rise relative mt-8 flex flex-wrap gap-3" style={{ animationDelay: "220ms" }}>
              <Link href="/chat/" className="btn btn-primary btn-lg">Le rayon chat <ArrowRight size={19} aria-hidden /></Link>
              <Link href="/chien/" className="btn btn-navy btn-lg">Le rayon chien <ArrowRight size={19} aria-hidden /></Link>
            </div>
            <p className="animate-rise hand mt-5 flex items-center gap-2 text-coral-700" style={{ animationDelay: "420ms" }}>
              <svg viewBox="0 0 40 30" width="34" height="26" aria-hidden className="-mt-3 shrink-0"><path d="M36 26C22 26 8 20 6 5m0 0-4 7m4-7 7 3" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
              sans compte, et vous payez à la réception
            </p>
          </div>

          <div className="relative mx-auto aspect-[1/1.04] w-full max-w-[34rem]">
            <svg viewBox="0 0 100 100" aria-hidden className="hero-crescent absolute inset-0 h-full w-full text-coral-500"><path d="M5.1 60A46 46 0 0 1 94.9 60" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" pathLength={1} /></svg>
            <div aria-hidden className="animate-bob absolute right-[12%] top-[7%] h-[13%] w-[13%] rounded-full bg-saffron-300" />
            <div aria-hidden className="arch-outline absolute bottom-[-2.5%] right-[-1.5%] aspect-[3/4.25] w-[47%] text-navy-900" />
            <div className="arch animate-arch absolute bottom-[11%] left-[3%] aspect-[3/4.25] w-[47%] bg-peach shadow-[var(--shadow-pop)]" style={{ animationDelay: "180ms" }}>
              <img {...photo("chat-portrait")} sizes="(min-width: 1024px) 260px, 46vw" alt="Chat tigré assis" width={960} height={1280} fetchPriority="high" className="object-[50%_62%]" />
            </div>
            <div className="arch animate-arch absolute bottom-0 right-[1.5%] aspect-[3/4.25] w-[47%] bg-mist shadow-[var(--shadow-pop)]" style={{ animationDelay: "320ms" }}>
              <img {...photo("chien-portrait")} sizes="(min-width: 1024px) 260px, 46vw" alt="Chien assis, la gueule ouverte" width={960} height={1280} fetchPriority="high" className="object-[50%_58%]" />
            </div>
            <p className="animate-bob absolute bottom-[3%] left-0 flex items-center gap-2 rounded-full bg-white py-2 pl-2 pr-4 text-xs font-bold text-navy-900 shadow-[var(--shadow-pop)] sm:text-sm" style={{ animationDelay: "1.2s" }}>
              <span className="grid h-8 w-8 place-items-center rounded-full bg-coral-500 text-navy-950"><MapPin size={16} aria-hidden /></span>
              Retrait gratuit à Hammamet
            </p>
          </div>
        </div>
      </section>

      {/* ───── Bandeau des promesses ───── */}
      <section aria-label="Nos engagements en bref" className="bg-navy-900 py-4 text-white">
        <Marquee label="Nos engagements" speed={42} items={promises.map((t) => <span key={t} className="flex items-center gap-4 px-5 font-display text-base font-bold sm:text-lg"><Crescent className="text-coral-400" /> {t}</span>)} />
      </section>

      {/* ───── Univers ───── */}
      <section className="container-page mt-12 lg:mt-16" aria-label="Nos univers">
        <div className="grid gap-4 lg:grid-cols-[1fr_1fr_0.82fr]">
          {([["/chat/", "Tout pour votre chat", "Croquettes, pâtées, litières, arbres à chat et jouets.", "bg-peach", "chat-maison", "Chat roux et blanc allongé sur un tapis", "object-[80%_50%]"],
            ["/chien/", "Tout pour votre chien", "Croquettes, friandises, harnais, laisses et couchages.", "bg-mist", "chien-promenade", "Chien en promenade dans une ruelle blanche", "object-[72%_45%]"]] as const).map(([href, title, text, bg, img, alt, pos], i) => (
            <Reveal key={href} delay={i * 90}>
              <Link href={href} className={`group relative flex min-h-64 overflow-hidden rounded-[var(--radius-tile)] ${bg} p-6 sm:min-h-72 sm:p-7`}>
                <div className="relative z-10 flex max-w-[52%] flex-col justify-between">
                  <div>
                    <h2 className="text-[1.75rem] font-extrabold leading-[1.02] sm:text-[2rem]">{title}</h2>
                    <p className="mt-2 text-sm leading-relaxed text-navy-700">{text}</p>
                  </div>
                  <span className="link-arrow mt-5 inline-flex items-center gap-1.5 text-sm font-bold">Découvrir <ArrowRight size={16} aria-hidden /></span>
                </div>
                <div className="arch absolute bottom-0 right-4 top-6 w-[42%] !rounded-b-none sm:right-6">
                  <img {...photo(img)} sizes="(min-width: 1024px) 220px, 42vw" alt={alt} width={1280} height={960} loading="lazy" className={`${pos} transition-transform duration-700 group-hover:scale-105`} />
                </div>
              </Link>
            </Reveal>
          ))}
          <Reveal delay={180}>
            <Link href="/nutrition-veterinaire/" className="group relative flex h-full min-h-56 flex-col justify-between overflow-hidden rounded-[var(--radius-tile)] bg-navy-900 p-6 text-white sm:p-7">
              <div aria-hidden className="absolute -bottom-16 -right-16 h-48 w-48 rounded-full border-[14px] border-navy-800 transition-transform duration-700 group-hover:scale-110" />
              <div className="relative">
                <span className="mb-4 grid h-12 w-12 place-items-center rounded-full bg-coral-500 text-navy-950"><Stethoscope size={23} aria-hidden /></span>
                <h2 className="text-[1.75rem] font-extrabold leading-[1.02] text-white">Nutrition vétérinaire</h2>
                <p className="mt-2 text-sm leading-relaxed text-navy-200">Sous l’accompagnement d’AURA Clinique Vétérinaire Hammamet.</p>
              </div>
              <span className="link-arrow relative mt-5 inline-flex items-center gap-1.5 text-sm font-bold text-coral-300">Voir la gamme <ArrowRight size={16} aria-hidden /></span>
            </Link>
          </Reveal>
        </div>
      </section>

      {/* ───── La clinique, dès l'accueil ───── */}
      <section className="mt-16 bg-lagoon-50 lg:mt-20" aria-labelledby="t-clinic">
        <div className="container-page grid items-center gap-10 py-14 lg:grid-cols-[1.15fr_1fr] lg:gap-16 lg:py-20">
          <Reveal from="left">
            <p className="mb-4 inline-flex items-center gap-2 rounded-full bg-white px-3.5 py-1.5 text-sm font-semibold text-lagoon-800"><Stethoscope size={15} aria-hidden /> {site.clinic}</p>
            <h2 id="t-clinic" className="title-xl max-w-xl">Derrière la boutique, une clinique vétérinaire</h2>
            <p className="mt-4 max-w-xl text-lg leading-relaxed text-navy-700">
              AURA PET SHOP est associée à {site.clinic}. Vous commandez en ligne ; la clinique reste là pour le retrait de votre colis et pour la nutrition vétérinaire.
            </p>
            <ul className="mt-7 grid gap-4 sm:grid-cols-3">
              {[
                { icon: Stethoscope, title: "À la clinique", text: `${new Intl.ListFormat("fr", { type: "conjunction" }).format(clinic.services.map((x, n) => (n ? x.toLowerCase() : x)))}.` },
                { icon: HeartPulse, title: "Nutrition vétérinaire", text: "Des aliments à utiliser sur recommandation de votre vétérinaire." },
                { icon: MapPin, title: "Retrait sur place", text: "Votre commande vous attend gratuitement à Hammamet." },
              ].map((x) => (
                <li key={x.title} className="rounded-2xl bg-white p-4 shadow-[var(--shadow-card)]">
                  <span className="grid h-10 w-10 place-items-center rounded-full bg-lagoon-100 text-lagoon-800"><x.icon size={19} aria-hidden /></span>
                  <h3 className="mt-3 font-display text-base font-bold">{x.title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-navy-600">{x.text}</p>
                </li>
              ))}
            </ul>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link href="/clinique/" className="btn btn-navy">Découvrir la clinique <ArrowRight size={17} aria-hidden /></Link>
              {wa ? <a href={wa} target="_blank" rel="noopener" className="btn btn-outline"><MessageCircle size={18} aria-hidden /> Poser une question</a> : <Link href="/contact/" className="btn btn-outline">Nous contacter</Link>}
            </div>
          </Reveal>
          <Reveal from="right" className="relative">
            {gallery.length > 0 ? <ClinicGallery photos={gallery} /> : (
              <div className="relative mx-auto aspect-[3/3.6] w-full max-w-xs" aria-hidden>
                <div className="arch-outline absolute -right-3 -top-3 bottom-3 left-3 text-lagoon-600" />
                <div className="arch absolute inset-0 grid place-items-center bg-lagoon-100">
                  <svg viewBox="0 0 100 100" className="animate-spin-slow absolute inset-[9%] text-lagoon-300"><circle cx="50" cy="50" r="46" fill="none" stroke="currentColor" strokeWidth="1.2" strokeDasharray="2 5" strokeLinecap="round" /></svg>
                  <img src={asset("/brand/symbole.png")} alt="" width={269} height={320} className="relative !h-[44%] !w-auto !object-contain" />
                </div>
                <div className="animate-bob absolute -left-4 bottom-10 h-16 w-16 rounded-full bg-saffron-300" />
              </div>
            )}
          </Reveal>
        </div>
      </section>

      {/* ───── Rayons les plus consultés : chaque rayon dans son arche ───── */}
      <section className="container-page mt-16 lg:mt-20" aria-labelledby="t-cats">
        <SectionHead id="t-cats" title="Les rayons les plus consultés" />
        <ul className="scroll-row -mx-4 px-4 sm:-mx-6 sm:px-6 lg:mx-0 lg:grid lg:grid-cols-8 lg:gap-4 lg:overflow-visible lg:px-0">
          {d.popular.map((c, i) => (
            <Reveal as="li" key={c.path} delay={i * 50} className="w-[7.5rem] lg:w-auto">
              <Link href={`/${c.path}/`} className="group block text-center">
                <span className={`arch relative block aspect-[4/5] w-full transition-transform duration-300 group-hover:-translate-y-1.5 ${["bg-peach", "bg-mist", "bg-saffron-100", "bg-lagoon-100"][i % 4]}`}>
                  <img src={thumb(c.image)} alt="" width={160} height={160} loading="lazy" className="blend absolute inset-x-[14%] bottom-[10%] top-[22%] !h-auto !w-auto !object-contain transition-transform duration-300 group-hover:scale-110" style={{ width: "72%", height: "68%" }} />
                </span>
                <span className="mt-2.5 block font-display text-[0.9375rem] font-bold leading-tight">{c.label}</span>
                <span className="text-xs text-navy-500">{c.count} produits</span>
              </Link>
            </Reveal>
          ))}
        </ul>
      </section>

      {/* ───── Suggestions pour l'animal du client connecté ───── */}
      <ForYourPet className="container-page mt-16" />

      {/* ───── Acheter par besoin + assistant de choix ───── */}
      <section className="container-page mt-16 lg:mt-20" aria-labelledby="t-besoin">
        <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
          <Reveal className="rounded-[var(--radius-tile)] bg-white p-6 shadow-[var(--shadow-card)] sm:p-9">
            <h2 id="t-besoin" className="title-xl">Acheter par besoin</h2>
            <p className="mt-2 text-navy-600">L'alimentation adaptée à son âge, à sa taille ou à sa stérilisation.</p>
            <ul className="mt-6 flex flex-wrap gap-2.5">
              {d.needs.map((n) => (
                <li key={n.href}><Link href={n.href} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-sand px-4 py-2 font-display text-[0.9375rem] font-bold text-navy-900 shadow-[inset_0_0_0_1.5px_var(--color-line)] transition hover:-translate-y-0.5 hover:bg-peach">{n.label} <span className="text-xs font-semibold text-navy-500">{n.count}</span></Link></li>
              ))}
              <li><Link href="/nutrition-veterinaire/" className="inline-flex min-h-11 items-center gap-2 rounded-full bg-navy-900 px-4 py-2 font-display text-[0.9375rem] font-bold text-white transition hover:-translate-y-0.5 hover:bg-navy-800"><Stethoscope size={16} aria-hidden /> Nutrition vétérinaire</Link></li>
            </ul>
          </Reveal>
          <Reveal delay={100} className="relative flex flex-col justify-between gap-5 overflow-hidden rounded-[var(--radius-tile)] bg-saffron-100 p-6 sm:p-9">
            <div aria-hidden className="absolute -right-10 -top-10 h-36 w-36 rounded-full bg-saffron-300/70" />
            <div className="relative">
              <span className="grid h-12 w-12 place-items-center rounded-full bg-white text-saffron-700"><ListChecks size={22} aria-hidden /></span>
              <h2 className="mt-4 text-[1.75rem] font-extrabold">Vous hésitez ?</h2>
              <p className="mt-2 text-navy-700">Répondez à quelques questions sur votre compagnon : nous vous montrons les aliments qui lui correspondent.</p>
            </div>
            <Link href="/trouver-son-alimentation/" className="btn btn-navy relative self-start">Trouver la bonne alimentation <ArrowRight size={17} aria-hidden /></Link>
          </Reveal>
        </div>
      </section>

      {/* ───── Notre sélection ───── */}
      <section className="container-page mt-16 lg:mt-20" aria-labelledby="t-sel">
        <SectionHead id="t-sel" title="Notre sélection" />
        <ProductRow items={d.selection} label="Notre sélection" />
      </section>

      {/* ───── Chat ───── */}
      <section className="container-page mt-16 lg:mt-20" aria-labelledby="t-chat">
        <SectionHead id="t-chat" title="Pour votre chat" href="/chat/" link="Tout le rayon chat" />
        <ProductRow items={d.cat} label="Produits pour chat" />
      </section>

      {/* ───── Nutrition vétérinaire ───── */}
      <section className="container-page mt-16 lg:mt-20" aria-labelledby="t-vet">
        <Reveal className="relative overflow-hidden rounded-[var(--radius-tile)] bg-navy-900 p-6 sm:p-10">
          <div aria-hidden className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full border-[18px] border-navy-800" />
          <div className="relative grid gap-8 lg:grid-cols-[0.9fr_1.6fr] lg:items-center">
            <div>
              <h2 id="t-vet" className="title-xl text-white">Nutrition vétérinaire</h2>
              <p className="mt-3 font-display text-lg font-semibold leading-snug text-coral-300">Sous l’accompagnement d’AURA Clinique Vétérinaire Hammamet.</p>
              <p className="mt-3 text-[0.9375rem] leading-relaxed text-navy-200">Royal Canin Veterinary et Virbac Veterinary HPM : des aliments formulés pour un besoin précis, à utiliser sur recommandation de votre vétérinaire.</p>
              <Link href="/nutrition-veterinaire/" className="btn btn-primary mt-6">Voir la gamme vétérinaire <ArrowRight size={17} aria-hidden /></Link>
            </div>
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {d.vet.map((p) => (
                <li key={p.id}><ProductCard p={p} compact /></li>
              ))}
            </ul>
          </div>
        </Reveal>
      </section>

      {/* ───── Chien ───── */}
      <section className="container-page mt-16 lg:mt-20" aria-labelledby="t-chien">
        <SectionHead id="t-chien" title="Pour votre chien" href="/chien/" link="Tout le rayon chien" />
        <ProductRow items={d.dog} label="Produits pour chien" />
      </section>

      {/* ───── Marques : un grand défilé de noms, puis la grille ───── */}
      <section className="mt-16 lg:mt-20" aria-labelledby="t-brands">
        <div className="container-page"><SectionHead id="t-brands" title="Les marques du catalogue" href="/marques/" link="Toutes les marques" /></div>
        <div className="border-y border-line bg-white py-5" aria-hidden>
          <Marquee label="Marques" speed={46} items={d.topBrands.map((b, i) => <span key={b.slug} className={`flex items-center gap-6 px-6 font-display text-3xl font-extrabold tracking-tight sm:text-5xl ${i % 2 ? "text-coral-500" : "text-navy-900"}`} style={{ fontVariationSettings: '"wdth" 82' }}>{b.name}<Crescent className="text-saffron-500" /></span>)} />
        </div>
        <ul className="container-page mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {d.topBrands.map((b, i) => (
            <Reveal as="li" key={b.slug} delay={(i % 6) * 40}>
              <Link href={`/marques/${b.slug}/`} className="flex h-20 flex-col items-center justify-center rounded-2xl bg-white px-3 text-center shadow-[var(--shadow-card)] transition hover:-translate-y-1 hover:shadow-[var(--shadow-pop)]">
                <span className="font-display text-base font-extrabold tracking-tight">{b.name}</span>
                <span className="text-xs text-navy-500">{b.count} produits</span>
              </Link>
            </Reveal>
          ))}
        </ul>
      </section>

      {/* ───── Guides ───── */}
      <section className="container-page mt-16 lg:mt-20" aria-labelledby="t-guides">
        <SectionHead id="t-guides" title="Bien choisir, bien utiliser" href="/guides/" link="Tous les guides" />
        <ul className="scroll-row -mx-4 px-4 sm:-mx-6 sm:px-6 lg:mx-0 lg:grid lg:grid-cols-4 lg:gap-5 lg:overflow-visible lg:px-0">
          {guides.slice(0, 4).map((g, i) => (
            <Reveal as="li" key={g.slug} delay={i * 70} className="w-[70vw] max-w-xs lg:w-auto lg:max-w-none">
              <Link href={`/guides/${g.slug}/`} className="group block overflow-hidden rounded-[var(--radius-card)] bg-white shadow-[var(--shadow-card)] transition hover:-translate-y-1 hover:shadow-[var(--shadow-pop)]">
                <div className="overflow-hidden"><img src={asset(`/media/guides/${g.image}.webp`)} alt="" width={600} height={600} loading="lazy" className="aspect-[4/3] w-full object-cover object-top transition-transform duration-700 group-hover:scale-105" /></div>
                <div className="p-5">
                  <h3 className="font-display text-lg font-bold leading-snug group-hover:text-coral-700">{g.title}</h3>
                  <p className="mt-1.5 line-clamp-2 text-sm text-navy-600">{g.excerpt}</p>
                </div>
              </Link>
            </Reveal>
          ))}
        </ul>
      </section>

      {/* ───── Engagements ───── */}
      <section className="container-page mt-16 lg:mt-20" aria-label="Nos engagements">
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { icon: Banknote, title: "Paiement à la livraison", text: "Vous réglez en espèces à la réception de votre colis.", tone: "bg-peach text-coral-700" },
            { icon: Truck, title: "Livraison partout en Tunisie", text: "9 DT pour les colis de moins de 5 kg. Frais confirmés avant envoi pour les colis lourds.", tone: "bg-mist text-navy-800" },
            { icon: MapPin, title: "Retrait gratuit à Hammamet", text: `Récupérez votre commande à ${site.clinic}.`, tone: "bg-lagoon-100 text-lagoon-800" },
            { icon: MessageCircle, title: "Une équipe qui répond", text: "Une question sur un produit ? Nous vous aidons à choisir avant de commander.", tone: "bg-saffron-100 text-saffron-700" },
          ].map((r, i) => (
            <Reveal as="li" key={r.title} delay={i * 70} className="rounded-[var(--radius-card)] bg-white p-6 shadow-[var(--shadow-card)]">
              <span className={`grid h-12 w-12 place-items-center rounded-full ${r.tone}`}><r.icon size={22} aria-hidden /></span>
              <h3 className="mt-4 font-display text-lg font-bold">{r.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-navy-600">{r.text}</p>
            </Reveal>
          ))}
        </ul>
      </section>
    </>
  );
}
