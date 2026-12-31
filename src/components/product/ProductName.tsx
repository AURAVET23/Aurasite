import { fr } from "@/lib/format";

/** Le tiret reste avec le mot qui le précède : une ligne ne commence jamais par « – ». */
const tidy = (t: string) => fr(t).replace(/ – /g, "\u00a0– ");

/** Nom d'un produit. Là où sa marque est déjà écrite à côté (`brand`), elle n'est pas répétée à l'écran : elle repousserait hors de
 *  la carte le mot qui distingue le produit (« Royal Canin Veterinary… » pour quarante fiches différentes sur un téléphone).
 *  Le nom complet reste dans la page pour les lecteurs d'écran et les moteurs de recherche. */
export function ProductName({ name, brand }: { name: string; brand?: string | null }) {
  const rest = brand && name.toLowerCase().startsWith(`${brand.toLowerCase()} `) ? name.slice(brand.length).replace(/^[\s–—-]+/, "") : "";
  if (rest.length < 4) return <>{tidy(name)}</>;
  return <><span className="sr-only">{name.slice(0, name.length - rest.length)}</span>{tidy(rest[0].toUpperCase() + rest.slice(1))}</>;
}
