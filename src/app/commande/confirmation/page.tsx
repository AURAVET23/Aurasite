import type { Metadata } from "next";
import { Confirmation } from "./Confirmation";

export const metadata: Metadata = { title: "Commande enregistrée", robots: { index: false, follow: false } };
export default function Page() {
  return <Confirmation />;
}
