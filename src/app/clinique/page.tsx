/* eslint-disable @next/next/no-img-element */
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, HeartPulse, MapPin, MessageCircle, Stethoscope } from "lucide-react";
import { site, asset, whatsappLink } from "@/lib/config";
import { clinic, clinicPhotos } from "@/lib/clinic";
import { Breadcrumb } from "@/components/ui/Breadcrumb";
import { Reveal } from "@/components/motion/Reveal";
import { ClinicGallery } from "@/components/home/ClinicGallery";

export const metadata: Metadata = {
  title: "La clinique vétérinaire",
  description: `AURA PET SHOP est associée à ${site.clinic} : retrait gratuit des commandes sur place et nutrition vétérinaire accompagnée.`,
  alternates: { canonical: "/clinique/" },
};

export default function Page() {
  const photos = clinicPhotos().map((f) => asset(f));
  const wa = whatsappLink("Bonjour, j'ai une question pour AURA PET SHOP.");
  const points = [
    { icon: Stethoscope, title: "Ce que fait la clinique", text: `${new Intl.ListFormat("fr", { type: "conjunction" }).format(clinic.services.map((x, n) => (n ? x.toLowerCase() : x)))}.` },
    { icon: HeartPulse, title: "Nutrition vétérinaire", text: "Les aliments Royal Canin Veterinary et Virbac Veterinary HPM s'utilisent sur recommandation de votre vétérinaire. " + site.vetMention },
    { icon: MapPin, title: "Retrait gratuit sur place", text: `Vous commandez en ligne et vous récupérez votre colis à ${clinic.name}, sans frais de livraison.` },
  ];
  return (
    <>
      <div className="container-page"><Breadcrumb items={[{ name: "La clinique" }]} /></div>
      <section className="bg-lagoon-50">
        <div className="container-page grid items-center gap-10 py-12 lg:grid-cols-[1.15fr_1fr] lg:gap-16 lg:py-20">
          <div>
            <p className="animate-rise mb-4 inline-flex items-center gap-2 rounded-full bg-white px-3.5 py-1.5 text-sm font-semibold text-lagoon-800"><Stethoscope size={15} aria-hidden /> {clinic.city}, Tunisie</p>
            <h1 className="animate-rise text-4xl font-extrabold leading-[1.02] sm:text-5xl lg:text-6xl" style={{ fontVariationSettings: '"wdth" 88', animationDelay: "60ms" }}>{clinic.name}</h1>
            <p className="animate-rise mt-5 max-w-xl text-lg leading-relaxed text-navy-700" style={{ animationDelay: "140ms" }}>
              AURA PET SHOP est la boutique associée à la clinique. La boutique a sa propre équipe et son propre catalogue ; la clinique lui apporte un point de retrait à {clinic.city} et l'accompagnement de la nutrition vétérinaire.
            </p>
            <div className="animate-rise mt-7 flex flex-wrap gap-3" style={{ animationDelay: "220ms" }}>
              <Link href="/retrait-hammamet/" className="btn btn-navy">Retirer une commande <ArrowRight size={17} aria-hidden /></Link>
              <Link href="/nutrition-veterinaire/" className="btn btn-outline">La gamme vétérinaire</Link>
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
      </section>

      <section className="container-page py-14 lg:py-20" aria-labelledby="t-lien">
        <h2 id="t-lien" className="title-xl max-w-2xl">Ce que la clinique change pour vos commandes</h2>
        <ul className="mt-8 grid gap-5 md:grid-cols-3">
          {points.map((x, i) => (
            <Reveal as="li" key={x.title} delay={i * 90} className="rounded-[var(--radius-card)] bg-white p-6 shadow-[var(--shadow-card)]">
              <span className="grid h-12 w-12 place-items-center rounded-full bg-lagoon-100 text-lagoon-800"><x.icon size={22} aria-hidden /></span>
              <h3 className="mt-4 font-display text-xl font-bold">{x.title}</h3>
              <p className="mt-2 leading-relaxed text-navy-700">{x.text}</p>
            </Reveal>
          ))}
        </ul>
        <Reveal className="mt-10 flex flex-col items-start justify-between gap-5 rounded-[var(--radius-tile)] bg-navy-900 p-7 text-white sm:flex-row sm:items-center sm:p-9">
          <div>
            <h2 className="text-2xl font-extrabold text-white sm:text-3xl">Une question avant de commander ?</h2>
            <p className="mt-2 max-w-xl text-navy-200">Pour un produit de la boutique, écrivez-nous. Pour la santé de votre animal, prenez rendez-vous avec votre vétérinaire.</p>
          </div>
          {wa ? <a href={wa} target="_blank" rel="noopener" className="btn btn-primary shrink-0"><MessageCircle size={18} aria-hidden /> Écrire sur WhatsApp</a> : <Link href="/contact/" className="btn btn-primary shrink-0">Nous contacter <ArrowRight size={17} aria-hidden /></Link>}
        </Reveal>
      </section>
    </>
  );
}
