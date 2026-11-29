import type { Metadata } from "next";
import { Newsletter } from "./Newsletter";

export const metadata: Metadata = {
  title: "Conseils et offres par e-mail",
  description: "Recevez les conseils d'AURA PET SHOP pour bien choisir, un rappel quand il est temps de recommander et les offres du moment. Désinscription en un clic.",
  alternates: { canonical: "/infolettre/" },
};

export default function Page() {
  return <Newsletter />;
}
