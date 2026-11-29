import type { Metadata } from "next";
import { InfoPage } from "@/components/ui/InfoPage";
import { site } from "@/lib/config";

export const metadata: Metadata = { title: "Mentions légales", alternates: { canonical: "/mentions-legales/" } };
const TODO = "[à compléter]";

export default function Page() {
  return (
    <InfoPage title="Mentions légales" draft>
      <h2>Éditeur du site</h2>
      <ul>
        <li>Dénomination : {TODO}</li>
        <li>Forme juridique et capital : {TODO}</li>
        <li>Siège social : {site.address ?? TODO}</li>
        <li>Registre national des entreprises : {TODO}</li>
        <li>Matricule fiscal : {TODO}</li>
        <li>Téléphone : {site.phone ?? TODO} · E-mail : {site.email ?? TODO}</li>
        <li>Responsable de la publication : {TODO}</li>
      </ul>
      <h2>Hébergement</h2>
      <p>Site hébergé par Hostinger International Ltd. Données applicatives hébergées par Supabase.</p>
      <h2>Propriété intellectuelle</h2>
      <p>La marque AURA PET SHOP, son logo et ses visuels sont protégés. Les marques et photos de produits appartiennent à leurs titulaires respectifs et sont utilisées pour présenter les produits vendus.</p>
    </InfoPage>
  );
}
