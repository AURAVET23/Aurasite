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
