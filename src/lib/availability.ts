/** Statuts de disponibilité (mêmes valeurs que l'enum SQL `availability`).
 *  Règle du cahier des charges : un produit disponible chez le fournisseur n'est jamais présenté comme « en stock ». */
export type Availability = "in_stock" | "consignment" | "supplier" | "on_order" | "unavailable" | "out_of_stock" | "discontinued";

export const AVAILABILITY: Record<Availability, { label: string; help: string; tone: "ok" | "wait" | "mute"; orderable: boolean }> = {
  in_stock: { label: "En stock", help: "Disponible dans notre stock à Hammamet.", tone: "ok", orderable: true },
  consignment: { label: "En stock", help: "Disponible dans notre stock à Hammamet.", tone: "ok", orderable: true },
  supplier: { label: "Disponible sur commande", help: "Nous commandons ce produit pour vous et confirmons la disponibilité par téléphone.", tone: "wait", orderable: true },
  on_order: { label: "Disponible sur commande", help: "Nous commandons ce produit pour vous et confirmons la disponibilité par téléphone avant l'envoi.", tone: "wait", orderable: true },
  unavailable: { label: "Temporairement indisponible", help: "Ce produit reviendra. Ajoutez-le à vos favoris pour le retrouver.", tone: "mute", orderable: false },
  out_of_stock: { label: "En rupture", help: "Ce produit est en rupture chez notre fournisseur.", tone: "mute", orderable: false },
  discontinued: { label: "N'est plus commercialisé", help: "Ce produit n'est plus proposé à la vente.", tone: "mute", orderable: false },
};
