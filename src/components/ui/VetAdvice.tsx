import Link from "@/components/ui/Link";
import { site, telHref } from "@/lib/config";

/** Conseil de la clinique : affiché là où il est question de la gamme vétérinaire ou d'un sujet de santé
 *  (rayon Nutrition vétérinaire, fiches de la gamme, guides santé). Jamais sur l'accueil ni dans les autres rayons. */
export function VetAdvice({ lead = "Besoin d'un conseil ?", className = "", linkClassName = "font-semibold underline underline-offset-2" }: { lead?: string; className?: string; linkClassName?: string }) {
  return (
    <p className={className}>
      {lead} L&apos;équipe d&apos;<Link href="/clinique/" className={linkClassName}>{site.vetAdvisor.name}</Link> est disponible pour vous conseiller au{" "}
      <a href={telHref(site.vetAdvisor.phone)} className={`${linkClassName} whitespace-nowrap`}>{site.vetAdvisor.phone}</a>.
    </p>
  );
}
