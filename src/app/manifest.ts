import { asset } from "@/lib/config";
import type { MetadataRoute } from "next";
export const dynamic = "force-static";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "AURA PET SHOP",
    short_name: "AURA",
    description: "Animalerie en ligne pour chats et chiens en Tunisie.",
    start_url: asset("/"),
    display: "standalone",
    background_color: "#fff9f3",
    theme_color: "#0f2a4d",
    lang: "fr",
    icons: [
      { src: asset("/brand/icon-192.png"), sizes: "192x192", type: "image/png" },
      { src: asset("/brand/icon-512.png"), sizes: "512x512", type: "image/png" },
    ],
  };
}
