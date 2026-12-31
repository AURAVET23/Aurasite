/* eslint-disable @next/next/no-img-element */
import type { Metadata } from "next";
import Link from "@/components/ui/Link";
import { Activity, ArrowRight, BedDouble, Check, FlaskConical, HeartPulse, MapPin, MessageCircle, ScanLine, Siren, Smile, Stethoscope, Syringe } from "lucide-react";
import { asset, telHref, whatsappLink } from "@/lib/config";
import { clinic, clinicPhotos, clinicVideo } from "@/lib/clinic";
import { Breadcrumb } from "@/components/ui/Breadcrumb";
import { Reveal } from "@/components/motion/Reveal";
import { ClinicGallery } from "@/components/home/ClinicGallery";
import { hand } from "@/components/ui/hand";
import { ClinicFilm } from "@/components/home/ClinicFilm";

export const metadata: Metadata = {
  title: "La clinique vétérinaire",
  description: `${clinic.tagline} AURA PET SHOP est la boutique associée à ${clinic.name} : retrait gratuit des commandes sur place et nutrition vétérinaire accompagnée.`,
  alternates: { canonical: "/clinique/" },
};

const ICONS = { consultation: Stethoscope, imagerie: ScanLine, labo: FlaskConical, chirurgie: Activity, hospitalisation: BedDouble, urgences: Siren, identification: Syringe, dentisterie: Smile } as const;

export default function Page() {
  const photos = clinicPhotos().map((f) => ({ ...f, src: asset(f.src) }));
  const video = clinicVideo();
  const wa = whatsappLink("Bonjour, j'ai une question pour AURA PET SHOP.");
  const strip = photos.slice(1, 5);
  return (
    <>
      <div className="container-page"><Breadcrumb items={[{ name: "La clinique" }]} /></div>
      <section className="bg-lagoon-50">
        <div className="container-page grid items-center gap-10 py-12 lg:grid-cols-[1.15fr_1fr] lg:gap-16 lg:py-20">
          <div>
            <p className="animate-rise mb-4 inline-flex items-center gap-2 rounded-full bg-white px-3.5 py-1.5 text-sm font-semibold text-lagoon-800"><Stethoscope size={15} aria-hidden /> {clinic.city}, Tunisie</p>
            <h1 className="animate-rise text-4xl font-extrabold leading-[1.02] sm:text-5xl lg:text-6xl" style={{ fontVariationSettings: '"wdth" 88', animationDelay: "60ms" }}>{clinic.name}</h1>
            <p className="animate-rise mt-5 max-w-xl font-display text-xl font-bold leading-snug text-lagoon-800 sm:text-2xl" style={{ animationDelay: "120ms" }}>{clinic.tagline}</p>
            <p className="animate-rise mt-4 max-w-xl text-lg leading-relaxed text-navy-700" style={{ animationDelay: "180ms" }}>{clinic.intro}</p>
            <div className="animate-rise mt-7 flex flex-wrap gap-3" style={{ animationDelay: "240ms" }}>
              <a href="#services" className="btn btn-navy">Ce que fait la clinique <ArrowRight size={17} aria-hidden /></a>
              <Link href="/retrait-hammamet/" className="btn btn-outline">Retirer une commande</Link>
            </div>
          </div>
          <div className="relative">
            {photos.length > 0 ? <ClinicGallery photos={photos} /> : (
              <div className="relative mx-auto aspect-[3/3.6] w-full max-w-xs" aria-hidden>
                <div className="arch-outline absolute -right-3 -top-3 bottom-3 left-3 text-lagoon-600" />
                <div className="arch animate-arch absolute inset-0 grid place-items-center bg-lagoon-100">
                  <svg viewBox="0 0 100 100" className="animate-spin-slow absolute inset-[9%] text-lagoon-300"><circle cx="50" cy="50" r="46" fill="none" stroke="currentColor" strokeWidth="1.2" strokeDasharray="2 5" strokeLinecap="round" /></svg>
                  <img src={asset("/brand/symbole.png")} alt="" width={269} height={320} className="relative !h-[44%] !w-auto !object-contain" />
                </div>
                <div className="animate-bob absolute -left-4 bottom-10 h-16 w-16 rounded-full bg-saffron-300" />
              </div>
            )}
          </div>
        </div>
        <div className="border-t border-lagoon-100 bg-white/60">
          <ul className="container-page flex flex-wrap gap-x-8 gap-y-3 py-5">
            {clinic.proofs.map((x) => (
              <li key={x} className="flex items-center gap-2.5 text-[0.9375rem] font-semibold text-navy-900">
                <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-lagoon-600 text-white"><Check size={12} strokeWidth={3.2} aria-hidden /></span>{x}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section id="services" className="container-page scroll-mt-28 py-14 lg:py-20" aria-labelledby="t-services">
        <h2 id="t-services" className="title-xl max-w-2xl">Ce que la clinique prend en charge</h2>
        <p className="mt-3 max-w-2xl text-lg leading-relaxed text-navy-700">Pour les chiens, les chats et les animaux de compagnie, dans un même lieu : de la consultation de routine à l'hospitalisation.</p>
        <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {clinic.services.map((x, i) => {
            const Icon = ICONS[x.key as keyof typeof ICONS] ?? Stethoscope;
            return (
              <Reveal as="li" key={x.key} delay={(i % 4) * 70} className="rounded-[var(--radius-card)] bg-white p-5 shadow-[var(--shadow-card)]">
                <span className="grid h-11 w-11 place-items-center rounded-full bg-lagoon-100 text-lagoon-800"><Icon size={21} aria-hidden /></span>
                <h3 className="mt-4 font-display text-lg font-bold leading-snug">{x.title}</h3>
                <p className="mt-2 text-[0.9375rem] leading-relaxed text-navy-700">{x.text}</p>
              </Reveal>
            );
          })}
        </ul>
      </section>

      <section className="bg-navy-900 text-white" aria-labelledby="t-plateau">
        <div className="container-page grid items-center gap-10 py-14 lg:grid-cols-2 lg:gap-16 lg:py-20">
          <Reveal from="left">
            <h2 id="t-plateau" className="title-xl text-white">Un plateau technique sur place</h2>
            <p className="mt-4 max-w-xl text-lg leading-relaxed text-navy-100">{clinic.plateau}</p>
            <div className="mt-8 rounded-[var(--radius-card)] bg-white/[0.07] p-6 ring-1 ring-white/10">
              <p className={`${hand} text-2xl text-saffron-300`}>{clinic.vet.name}</p>
              <p className="mt-2 leading-relaxed text-navy-100">{clinic.vet.text}</p>
            </div>
          </Reveal>
          <Reveal from="right">
            {video ? (
              <ClinicFilm src={asset(video.src)} poster={video.poster ? asset(video.poster) : undefined} label={`${clinic.name} en images`} />
            ) : strip.length > 0 ? (
              <ul className="grid grid-cols-2 gap-3 sm:gap-4">
                {strip.map((ph, n) => (
                  <li key={ph.src} className={`overflow-hidden bg-navy-800 ${n % 3 === 0 ? "arch aspect-[3/4]" : "aspect-[3/4] rounded-[var(--radius-tile)]"} ${n % 2 ? "translate-y-6" : ""}`}>
                    <img src={ph.src.replace(/\.webp$/, "-s.webp")} alt={ph.alt} loading="lazy" className="h-full w-full object-cover" />
                  </li>
                ))}
              </ul>
            ) : null}
          </Reveal>
        </div>
      </section>

      <section className="container-page py-14 lg:py-20" aria-labelledby="t-lien">
        <h2 id="t-lien" className="title-xl max-w-2xl">Ce que la clinique change pour vos commandes</h2>
        <p className="mt-3 max-w-2xl text-lg leading-relaxed text-navy-700">AURA PET SHOP est la boutique associée à la clinique. Elle a sa propre équipe et son propre catalogue ; la clinique lui apporte deux choses.</p>
        <ul className="mt-8 grid gap-5 md:grid-cols-2">
          {[
            { icon: HeartPulse, title: "La nutrition vétérinaire", text: "Les aliments Royal Canin Veterinary et Virbac Veterinary HPM s'utilisent sur recommandation de votre vétérinaire. " + clinic.vetMention, href: "/nutrition-veterinaire/", cta: "Voir la gamme" },
            { icon: MapPin, title: "Le retrait gratuit sur place", text: `Vous commandez en ligne et vous récupérez votre colis à ${clinic.name}, sans frais de livraison.`, href: "/retrait-hammamet/", cta: "Comment ça marche" },
          ].map((x, i) => (
            <Reveal as="li" key={x.title} delay={i * 90} className="flex flex-col rounded-[var(--radius-card)] bg-white p-6 shadow-[var(--shadow-card)] sm:p-7">
              <span className="grid h-12 w-12 place-items-center rounded-full bg-lagoon-100 text-lagoon-800"><x.icon size={22} aria-hidden /></span>
              <h3 className="mt-4 font-display text-xl font-bold">{x.title}</h3>
              <p className="mt-2 flex-1 leading-relaxed text-navy-700">{x.text}</p>
              <Link href={x.href} className="link-arrow mt-3 inline-flex min-h-11 items-center gap-1.5 font-bold text-navy-900">{x.cta} <ArrowRight size={16} aria-hidden /></Link>
            </Reveal>
          ))}
        </ul>
        <Reveal className="mt-10 flex flex-col items-start justify-between gap-5 rounded-[var(--radius-tile)] bg-lagoon-50 p-7 sm:flex-row sm:items-center sm:p-9">
          <div>
            <h2 className="text-2xl font-extrabold sm:text-3xl">Une question avant de commander ?</h2>
            <p className="mt-2 max-w-xl text-navy-700">Pour un produit de la boutique, écrivez-nous. Pour un rendez-vous ou une urgence, appelez la clinique au <a href={telHref(clinic.phone)} className="whitespace-nowrap font-bold text-navy-900 underline decoration-coral-500 decoration-2 underline-offset-4">{clinic.phone}</a> : elle est ouverte {clinic.hours}.</p>
            {<p className="mt-2 max-w-xl text-navy-700">Elle se trouve {clinic.address}, {clinic.landmark}. <a href={clinic.mapsUrl} target="_blank" rel="noopener" className="whitespace-nowrap font-bold text-navy-900 underline decoration-coral-500 decoration-2 underline-offset-4">Voir l’itinéraire</a></p>}
          </div>
          {wa ? <a href={wa} target="_blank" rel="noopener" className="btn btn-primary shrink-0"><MessageCircle size={18} aria-hidden /> Écrire sur WhatsApp</a> : <Link href="/contact/" className="btn btn-primary shrink-0">Nous contacter <ArrowRight size={17} aria-hidden /></Link>}
        </Reveal>
      </section>
    </>
  );
}
