import { asset } from "./config";
import manifest from "../../data/images.json";

const available = manifest as Record<string, { w: number; h: number }>;
export const PLACEHOLDER = asset("/brand/photo-a-venir.webp");

export function hasImage(file: string | null | undefined): file is string {
  return !!file && file in available;
}
export function imageBase(file: string): string {
  return file.replace(/\.[^.]+$/, "");
}
/** URL de l'image optimisée. size "s" = vignette 420 px, "l" = 900 px. */
export function imageUrl(file: string | null | undefined, size: "s" | "l" = "l"): string {
  if (!hasImage(file)) return PLACEHOLDER;
  return asset(`/media/p/${size === "s" ? "s/" : ""}${imageBase(file)}.webp`);
}
export function imageSize(file: string | null | undefined): { w: number; h: number } | null {
  return hasImage(file) ? available[file] : null;
}
