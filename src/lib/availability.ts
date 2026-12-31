import type { ShopCard } from "./catalog";
import type { Live, LiveVariant } from "./live";

/** Statuts de disponibilité (mêmes valeurs que l'enum SQL `availability`).
 *  Décision du propriétaire (29/12/2026) : le client voit « En stock » quand le fournisseur a l'article, « En rupture »
 *  quand il n'en a plus ; il n'est jamais question de fournisseur ni de « sur commande » dans la boutique.
 *  `on_order` : article dont le stock n'est relevé nulle part, donc « Disponible » et non « En stock ». */
export type Availability = "in_stock" | "consignment" | "supplier" | "on_order" | "unavailable" | "out_of_stock" | "discontinued";

export const AVAILABILITY: Record<Availability, { label: string; help: string; tone: "ok" | "wait" | "mute"; orderable: boolean }> = {
  in_stock: { label: "En stock", help: "Nous vous appelons pour confirmer la commande avant l'envoi.", tone: "ok", orderable: true },
  consignment: { label: "En stock", help: "Nous vous appelons pour confirmer la commande avant l'envoi.", tone: "ok", orderable: true },
  supplier: { label: "En stock", help: "Nous vous appelons pour confirmer la commande avant l'envoi.", tone: "ok", orderable: true },
  on_order: { label: "Disponible", help: "Nous vous appelons pour confirmer la commande avant l'envoi.", tone: "ok", orderable: true },
  unavailable: { label: "Temporairement indisponible", help: "Ce produit reviendra. Ajoutez-le à vos favoris pour le retrouver.", tone: "mute", orderable: false },
  out_of_stock: { label: "En rupture", help: "Cet article est en rupture pour le moment.", tone: "mute", orderable: false },
  discontinued: { label: "N'est plus commercialisé", help: "Ce produit n'est plus proposé à la vente.", tone: "mute", orderable: false },
};

/** Les mêmes états, avec les mots de l'équipe (administration seulement). */
export const STAFF_AVAILABILITY: Record<Availability, string> = {
  in_stock: "En stock (AURA)", consignment: "En stock (consignation)", supplier: "En stock (fournisseur)", on_order: "Disponible (stock non suivi)",
  unavailable: "Temporairement indisponible", out_of_stock: "En rupture", discontinued: "N'est plus commercialisé",
};

export const orderable = (a: Availability | undefined) => !!a && !!AVAILABILITY[a]?.orderable;
/** Le mot qui remplace l'achat quand aucun de ces formats ne peut être commandé, sinon null. Même mot sur la carte et sur la
 *  fiche. Un format retiré de la vente ne compte pas : il ne reviendra pas, il n'est donc pas « en rupture ». */
export function offLabel(states: Availability[]): "En rupture" | "Indisponible" | null {
  if (states.some(orderable)) return null;
  const sold = states.filter((a) => a !== "discontinued");
  return sold.length && sold.every((a) => a === "out_of_stock") ? "En rupture" : "Indisponible";
}
/** Peut-on commander ce format en ce moment ? Tant que la base n'a pas répondu, oui : c'est l'état de la page construite. */
export const sells = (live: Live | null, sku: string) => !live || orderable(live.bySku[sku]?.a);

const formats = new WeakMap<Live, Map<string, [string, LiveVariant][]>>();
function formatsNow(live: Live, ref: string): [string, LiveVariant][] {
  let byRef = formats.get(live);
  if (!byRef) {
    formats.set(live, (byRef = new Map()));
    for (const e of Object.entries(live.bySku)) { const list = byRef.get(e[1].ref); if (list) list.push(e); else byRef.set(e[1].ref, [e]); }
  }
  return byRef.get(ref) ?? [];
}
/** Meilleur prix au kilo ou au litre parmi ces formats ([SKU, prix]), ou null. */
export function unitPrice(p: ShopCard, prices: [string, number][]): number | null {
  const all = prices.flatMap(([sku, price]) => { const u = p.units?.find(([s]) => s === sku); return u ? [Math.round((price * 1000) / u[1])] : []; });
  return all.length ? Math.min(...all) : null;
}
/** Ce qu'annonce la carte d'un produit, d'après les seuls formats qui peuvent être commandés en ce moment. Tant que la base n'a
 *  pas répondu : ce que dit la page construite. Une suggestion de l'assistant ne compte que les formats qu'elle retient. */
export function cardNow(p: ShopCard, live: Live | null) {
  if (!live) return { min: p.priceMin, max: p.priceMax, unit: p.unitPriceMin, compareAt: null, discount: 0, choices: p.fits?.length ?? p.choices ?? p.variantCount, off: p.off ?? null };
  const now = formatsNow(live, p.id).filter(([sku]) => !p.fits || p.fits.some((f) => f.s === sku));
  const open = now.filter(([, v]) => orderable(v.a)), pool = open.length ? open : now;
  const prices = pool.length ? pool.map(([, v]) => v.p) : [p.priceMin, p.priceMax];
  return {
    min: Math.min(...prices), max: Math.max(...prices), unit: unitPrice(p, pool.map(([sku, v]) => [sku, v.p])),
    compareAt: pool.length ? pool.reduce((a, b) => (a[1].p <= b[1].p ? a : b))[1].c : null,
    discount: Math.max(0, ...pool.map(([, v]) => (v.c ? Math.round((1 - v.p / v.c) * 100) : 0))),
    choices: open.length, off: offLabel(now.map(([, v]) => v.a)),
  };
}
