import type { Metadata } from "next";
import { Tracking } from "./Tracking";

export const metadata: Metadata = { title: "Suivre ma commande", description: "Suivez l'avancement de votre commande AURA PET SHOP avec son numéro.", alternates: { canonical: "/suivi-commande/" } };
export default function Page() {
  return <Tracking />;
}
