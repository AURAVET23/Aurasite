import type { Metadata } from "next";
import { Finder } from "./Finder";

export const metadata: Metadata = {
  title: "Trouver la bonne alimentation",
  description: "Quatre questions sur votre chat ou votre chien, et nous vous montrons les croquettes et pâtées du catalogue qui lui correspondent.",
  alternates: { canonical: "/trouver-son-alimentation/" },
};

export default function Page() {
  return <Finder />;
}
