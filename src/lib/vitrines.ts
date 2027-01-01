import { asset } from "./config";

/* Un produit phare par rayon, détouré par tools/photos/vitrines.py : vitrines de l'accueil et petites portes des pages rayon. */
const STARS: Record<string, string> = {
  "chat/alimentation": "croquettes-chat",
  "chat/alimentation/croquettes": "croquettes-chat",
  "chat/alimentation/patees": "patees-chat",
  "chat/litieres-et-accessoires": "litieres",
  "chat/arbres-a-chat-et-griffoirs": "arbres-a-chat",
  "chien/alimentation": "croquettes-chien",
  "chien/alimentation/croquettes": "croquettes-chien",
  "chien/friandises-et-os-a-macher": "friandises-chien",
  "chien/colliers-harnais-et-laisses": "harnais",
  "chien/couchage": "couchages",
};

/** Image du produit phare d'un rayon, ou `null` : la page prend alors la photo du premier produit. */
export const star = (path: string) => (STARS[path] ? asset(`/media/vitrines/${STARS[path]}.webp`) : null);
