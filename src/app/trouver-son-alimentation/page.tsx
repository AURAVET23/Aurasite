import type { Metadata } from "next";
import { cards, products } from "@/lib/catalog";
import { hasImage } from "@/lib/media";
import { Finder, type FoodPictures } from "./Finder";

export const metadata: Metadata = {
  title: "Trouver la bonne alimentation",
  description: "Quatre questions sur votre chat ou votre chien, et nous vous montrons les croquettes et pâtées du catalogue qui lui correspondent.",
  alternates: { canonical: "/trouver-son-alimentation/" },
};

/** Une vraie photo du catalogue par type d'aliment, pour répondre en images. */
const picture = (path: string) => cards(products.filter((p) => p.category === path && !p.isVet && hasImage(p.image)))[0]?.image ?? null;
const pictures: FoodPictures = {
  chat: { croquettes: picture("chat/alimentation/croquettes"), patees: picture("chat/alimentation/patees") },
  chien: { croquettes: picture("chien/alimentation/croquettes"), patees: picture("chien/alimentation/patees") },
};

export default function Page() {
  return <Finder pictures={pictures} />;
}
