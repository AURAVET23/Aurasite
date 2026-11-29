import type { Metadata } from "next";
import { Promotions } from "./Promotions";

export const metadata: Metadata = { title: "Promotions pour chien et chat", description: "Les promotions en cours chez AURA PET SHOP : prix barrés réels, livraison partout en Tunisie, paiement à la livraison.", alternates: { canonical: "/promotions/" } };
export default function Page() {
  return <Promotions />;
}
