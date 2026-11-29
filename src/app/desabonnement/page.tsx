import type { Metadata } from "next";
import { Unsubscribe } from "./Unsubscribe";

export const metadata: Metadata = { title: "Désabonnement", robots: { index: false, follow: false } };

export default function Page() {
  return <Unsubscribe />;
}
