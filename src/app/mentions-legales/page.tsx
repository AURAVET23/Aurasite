import type { Metadata } from "next";
import Link from "@/components/ui/Link";
import { InfoPage } from "@/components/ui/InfoPage";
import { site } from "@/lib/config";

export const metadata: Metadata = { title: "Mentions légales", alternates: { canonical: "/mentions-legales/" } };

export default function Page() {
  // Seules les informations renseignées sont affichées : aucune ligne vide, aucun texte d'attente.
  const rows: [string, string | null][] = [
    ["Dénomination", site.legal.name],
    ["Forme juridique et capital", site.legal.form],
    ["Siège social", site.legal.address],
    ["Point de retrait", site.address ? `${site.pickupName}, ${site.address}` : null],
    ["Registre national des entreprises", site.legal.rne],
    ["Matricule fiscal", site.legal.taxId],
    ["Téléphone", site.phone],
    ["E-mail", site.email],
    ["Responsable de la publication", site.legal.publisher],
  ];
  const known = rows.filter(([, v]) => v);
  return (
    <InfoPage title="Mentions légales">
      <h2>Éditeur du site</h2>
      <p>Le site {site.name} est une boutique en ligne d'alimentation et d'accessoires pour chats et chiens, en Tunisie.</p>
      {known.length > 0 && <ul>{known.map(([label, v]) => <li key={label}>{label} : {v}</li>)}</ul>}
      <p>Pour toute question, écrivez-nous depuis la page <Link href="/contact/">Contact</Link>.</p>
      <h2>Hébergement</h2>
      <p>Site hébergé par Hostinger International Ltd. Données applicatives hébergées par Supabase.</p>
      <h2>Propriété intellectuelle</h2>
      <p>La marque AURA PET SHOP, son logo et ses visuels sont protégés. Les marques et photos de produits appartiennent à leurs titulaires respectifs et sont utilisées pour présenter les produits vendus.</p>
    </InfoPage>
  );
}
