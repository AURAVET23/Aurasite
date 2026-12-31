import type { Metadata } from "next";
import Link from "@/components/ui/Link";
import { Clock, Mail, MapPin, MessageCircle, Navigation, Phone } from "lucide-react";
import { Breadcrumb } from "@/components/ui/Breadcrumb";
import { site, telHref, whatsappLink } from "@/lib/config";
import { ContactForm } from "@/components/contact/ContactForm";

export const metadata: Metadata = { title: "Nous contacter", description: "Une question sur un produit ou une commande ? Contactez l'équipe AURA PET SHOP.", alternates: { canonical: "/contact/" } };

export default function Page() {
  const wa = whatsappLink("Bonjour AURA PET SHOP, j'ai une question.");
  const ways = [
    wa && { icon: MessageCircle, title: "WhatsApp", text: "La réponse la plus rapide.", href: wa, cta: "Écrire sur WhatsApp" },
    site.phone && { icon: Phone, title: "Téléphone", text: `${site.phone}, ${site.hours}`, href: telHref(site.phone), cta: "Appeler" },
    site.email && { icon: Mail, title: "E-mail", text: site.email, href: `mailto:${site.email}`, cta: "Écrire un e-mail" },
  ].filter(Boolean) as { icon: typeof Mail; title: string; text: string; href: string; cta: string }[];
  return (
    <div className="container-page max-w-3xl pb-10">
      <Breadcrumb items={[{ name: "Contact" }]} />
      <h1 className="text-3xl font-extrabold sm:text-4xl">Nous contacter</h1>
      <p className="mt-3 text-lg text-navy-700">Une question sur un produit ou sur une commande ? Indiquez votre numéro de commande si vous en avez un.</p>
      <div className="mt-6"><ContactForm /></div>
      <ul className="mt-6 grid gap-4 sm:grid-cols-2">
        {ways.map((w) => (
          <li key={w.title} className="rounded-[var(--radius-card)] bg-white p-6 shadow-[var(--shadow-card)]">
            <span className="grid h-12 w-12 place-items-center rounded-full bg-peach text-coral-700"><w.icon size={22} aria-hidden /></span>
            <h2 className="mt-3 font-display text-lg font-bold">{w.title}</h2>
            <p className="text-navy-700">{w.text}</p>
            <a href={w.href} className="btn btn-navy btn-sm mt-4" {...(w.href.startsWith("http") ? { target: "_blank", rel: "noopener" } : {})}>{w.cta}</a>
          </li>
        ))}
        <li className="rounded-[var(--radius-card)] bg-white p-6 shadow-[var(--shadow-card)]">
          <span className="grid h-12 w-12 place-items-center rounded-full bg-peach text-coral-700"><MapPin size={22} aria-hidden /></span>
          <h2 className="mt-3 font-display text-lg font-bold">Retrait à la clinique vétérinaire AURA</h2>
          <p className="text-navy-700">{site.address ? `${site.address.charAt(0).toUpperCase() + site.address.slice(1)}${site.landmark ? ` (${site.landmark})` : ""}` : "Hammamet"}</p>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-navy-600"><Clock size={15} aria-hidden /> Ouvert {site.hours}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <a href={site.mapsUrl} target="_blank" rel="noopener" className="btn btn-navy btn-sm"><Navigation size={15} aria-hidden /> Itinéraire</a>
            <Link href="/retrait-hammamet/" className="btn btn-outline btn-sm">Comment retirer</Link>
          </div>
        </li>
      </ul>
      <p className="mt-8 text-navy-700">La réponse est peut-être déjà dans nos <Link href="/faq/" className="font-semibold text-coral-700 underline underline-offset-2">questions fréquentes</Link>.</p>
    </div>
  );
}
