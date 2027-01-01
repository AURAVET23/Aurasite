import Link from "@/components/ui/Link";
import { Banknote, Mail, MapPin, MessageCircle, Phone, Truck } from "lucide-react";
import { site, telHref, whatsappLink } from "@/lib/config";
import { NewsletterForm } from "./NewsletterForm";

const cols = [
  { title: "Boutique", links: [["Rayon chat", "/chat/"], ["Rayon chien", "/chien/"], ["Nutrition vétérinaire", "/nutrition-veterinaire/"], ["Hygiène & soins", "/hygiene-et-soins/"], ["Toutes les marques", "/marques/"], ["Trouver la bonne alimentation", "/trouver-son-alimentation/"], ["Guides et conseils", "/guides/"]] },
  { title: "Aide", links: [["Livraison", "/livraison/"], ["Retrait à la clinique vétérinaire AURA", "/retrait-hammamet/"], ["Suivre ma commande", "/suivi-commande/"], ["Retours et échanges", "/retours/"], ["Questions fréquentes", "/faq/"], ["Nous contacter", "/contact/"]] },
  { title: "AURA PET SHOP", links: [["Qui sommes-nous", "/a-propos/"], ["La clinique", "/clinique/"], ["Mon compte", "/compte/"], ["Conseils et offres par e-mail", "/infolettre/"], ["Conditions générales de vente", "/cgv/"], ["Confidentialité", "/confidentialite/"], ["Mentions légales", "/mentions-legales/"]] },
] as const;

export function Footer() {
  const wa = whatsappLink("Bonjour AURA PET SHOP, j'ai une question.");
  return (
    <footer className="mt-20 bg-navy-900 pb-24 text-navy-100 lg:pb-0">
      <div className="container-page grid gap-6 border-b border-white/10 py-10 lg:gap-10 lg:py-12 lg:grid-cols-[1.1fr_1fr] lg:items-center">
        <div>
          <h2 className="text-2xl font-extrabold text-white sm:text-[1.75rem]">Des conseils utiles, pas de spam</h2>
          <p className="mt-2 max-w-md text-[0.9375rem] text-navy-200">Guides d'achat, rappels de renouvellement et offres du moment. Un e-mail de temps en temps, désinscription en un clic.</p>
        </div>
        <NewsletterForm />
      </div>

      {/* Téléphone : les listes de liens sur deux colonnes, le pied de page est plus court. */}
      <div className="container-page grid grid-cols-2 gap-x-5 gap-y-10 py-12 lg:grid-cols-[1.3fr_1fr_1fr_1fr] lg:gap-x-10">
        <div className="max-sm:col-span-2">
          <p className="font-display text-2xl font-extrabold tracking-tight text-white"><span className="text-coral-400">AURA</span> PET SHOP</p>
          <p className="mt-3 max-w-xs text-sm leading-relaxed text-navy-200">L'animalerie en ligne des chats et des chiens en Tunisie.</p>
          <ul className="mt-5 space-y-2.5 text-sm">
            <li className="flex items-start gap-2.5"><Truck size={18} aria-hidden className="mt-0.5 shrink-0 text-coral-400" /> Livraison à domicile partout en Tunisie</li>
            <li className="flex items-start gap-2.5"><Banknote size={18} aria-hidden className="mt-0.5 shrink-0 text-coral-400" /> Paiement à la livraison</li>
            <li className="flex items-start gap-2.5"><MapPin size={18} aria-hidden className="mt-0.5 shrink-0 text-coral-400" /> <span>Retrait gratuit à la clinique vétérinaire AURA{site.address ? ` : ${site.address}` : ""}. <a href={site.mapsUrl} target="_blank" rel="noopener" className="whitespace-nowrap underline underline-offset-2 hover:text-white">Voir sur Google Maps</a></span></li>
            {site.phone && <li className="flex items-start gap-2.5"><Phone size={18} aria-hidden className="mt-0.5 shrink-0 text-coral-400" /> <a href={telHref(site.phone)} className="-my-1.5 inline-flex min-h-8 items-center font-semibold tabular-nums hover:text-white">{site.phone}</a></li>}
            {wa && <li className="flex items-start gap-2.5"><MessageCircle size={18} aria-hidden className="mt-0.5 shrink-0 text-coral-400" /> <a href={wa} target="_blank" rel="noopener" className="-my-1.5 inline-flex min-h-8 items-center hover:text-white">Écrire sur WhatsApp</a></li>}
            {site.email && <li className="flex items-start gap-2.5"><Mail size={18} aria-hidden className="mt-0.5 shrink-0 text-coral-400" /> <a href={`mailto:${site.email}`} className="-my-1.5 inline-flex min-h-8 items-center wrap-anywhere hover:text-white">{site.email}</a></li>}
          </ul>
        </div>
        {cols.map((c) => (
          <nav key={c.title} aria-label={c.title}>
            <h3 className="font-display text-[0.9375rem] font-bold text-white">{c.title}</h3>
            <ul className="mt-4 space-y-2.5 text-sm">
              {c.links.map(([label, href]) => (
                <li key={href}><Link href={href} className="text-navy-200 transition hover:text-white">{label.endsWith("e-mail") ? <>{label.slice(0, -6)}<span className="whitespace-nowrap">e-mail</span></> : label}</Link></li>
              ))}
            </ul>
          </nav>
        ))}
      </div>

      <div className="border-t border-white/10">
        <div className="container-page flex flex-col gap-2 py-5 text-xs text-navy-300 sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} AURA PET SHOP. Tous droits réservés.</p>
          <p>Prix en dinars tunisiens, toutes taxes comprises.</p>
        </div>
      </div>
    </footer>
  );
}
