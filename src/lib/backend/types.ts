export type DeliveryMethod = "delivery" | "pickup";
export type OrderStatus = "new" | "pending_confirmation" | "confirmed" | "preparing" | "awaiting_supplier" | "ready_to_ship" | "shipped" | "delivered" | "refused" | "cancelled" | "returned";

export const ORDER_STATUS: Record<OrderStatus, { label: string; help: string; tone: "ok" | "wait" | "mute" | "bad"; step: number }> = {
  new: { label: "Commande reçue", help: "Nous avons bien reçu votre commande.", tone: "wait", step: 0 },
  pending_confirmation: { label: "En attente de confirmation", help: "Nous allons vous appeler pour confirmer la commande.", tone: "wait", step: 0 },
  confirmed: { label: "Confirmée", help: "Votre commande est confirmée.", tone: "ok", step: 1 },
  preparing: { label: "En préparation", help: "Nous préparons votre colis.", tone: "ok", step: 2 },
  awaiting_supplier: { label: "En attente du fournisseur", help: "Un article arrive de chez notre fournisseur.", tone: "wait", step: 2 },
  ready_to_ship: { label: "Prête", help: "Votre commande est prête à partir ou à être retirée.", tone: "ok", step: 2 },
  shipped: { label: "Expédiée", help: "Votre colis est en route.", tone: "ok", step: 3 },
  delivered: { label: "Livrée", help: "Votre commande a été remise.", tone: "ok", step: 4 },
  refused: { label: "Refusée à la livraison", help: "Le colis a été refusé à la livraison.", tone: "bad", step: -1 },
  cancelled: { label: "Annulée", help: "Cette commande a été annulée.", tone: "bad", step: -1 },
  returned: { label: "Retournée", help: "Cette commande a été retournée.", tone: "bad", step: -1 },
};

export interface OrderInput {
  items: { sku: string; qty: number }[];
  deliveryMethod: DeliveryMethod;
  firstName: string;
  lastName: string;
  phone: string;
  email: string;
  governorate: string;
  city: string;
  postalCode: string;
  address: string;
  notes: string;
  promoCode: string;
  /** Clé de l'achat, rangée avec le panier : un second envoi avec la même clé retrouve la commande au lieu d'en créer une autre. */
  key: string;
  /** Total que le client a sous les yeux (millimes) : s'il a changé entre-temps, la commande est refusée et il le revoit. */
  expectedTotal: number;
}

/** Réponse à l'envoi d'une commande : elle est enregistrée. Son détail se relit ensuite avec `trackOrder`. */
export interface PlacedOrder {
  number: string;
  token: string;
  status: OrderStatus;
  /** Frais de livraison à confirmer par l'équipe. */
  shippingToConfirm: boolean;
  /** Un envoi précédent (réponse perdue, autre onglet) avait déjà enregistré cet achat : c'est cette commande-là. */
  alreadyCreated: boolean;
  /** Ce que le client vient d'envoyer diffère de ce premier envoi : ses derniers changements n'y sont pas. */
  changed: boolean;
}

export interface OrderLine { sku: string; name: string; label: string; qty: number; unitPrice: number; total: number; image: string | null; slug: string | null; itemId?: string; review?: "pending" | "approved" | "rejected" | null }
export interface Review { rating: number; title: string | null; body: string | null; date: string; author: string }
export interface ReviewSummary { count: number; average: number | null; items: Review[] }
export interface Order {
  number: string;
  token: string | null;
  createdAt: string;
  status: OrderStatus;
  deliveryMethod: DeliveryMethod;
  subtotal: number;
  discount: number;
  /** null = frais à confirmer par l'équipe (colis lourd ou poids inconnu). */
  shipping: number | null;
  total: number;
  lines: OrderLine[];
  customer: { firstName: string; lastName: string; phone: string; governorate: string; city: string; address: string };
  history: { status: OrderStatus; at: string; note: string | null }[];
  isDemo?: boolean;
}

/** Devis d'un panier. Avec la base reliée, il est calculé par la base (prix, frais, code promo) : c'est lui qui fait foi. */
export interface Quote {
  subtotal: number;
  discount: number;
  /** null = frais à confirmer par l'équipe. */
  shipping: number | null;
  shippingReason: "heavy" | "unknown-weight" | null;
  shippingLabel: string | null;
  total: number;
  promo: { code: string; valid: boolean; message: string | null; freeShipping: boolean } | null;
  /** Messages bloquants (article retiré de la vente, quantité invalide…). */
  errors: string[];
}
export interface QuoteInput { items: { sku: string; qty: number }[]; deliveryMethod: DeliveryMethod; governorate: string; promoCode: string }

export interface Account {
  id: string; email: string; firstName: string; lastName: string; phone: string; marketingEmail: boolean; marketingWhatsapp: boolean;
  /** Session ouverte, mais profil non lu (réseau) : les champs vides ne veulent rien dire, il ne faut pas les réenregistrer. */
  partial?: boolean;
}
export interface Pet { id: string; name: string; species: "chat" | "chien"; breed: string; birthDate: string | null; weightKg: number | null; sterilised: boolean | null; notes: string }
export interface Address { id: string; label: string; fullName: string; phone: string; governorate: string; city: string; postalCode: string; street: string; isDefault: boolean }
export interface Notice { id: string; title: string; body: string; url: string | null; createdAt: string; readAt: string | null }

/** Un avis déposé par le client, avec son état de validation. */
export interface MyReview { id: string; productName: string; label: string; slug: string | null; image: string | null; rating: number; title: string | null; body: string | null; status: "pending" | "approved" | "rejected"; createdAt: string }
/** Une demande « Me prévenir » : en attente tant que notifiedAt est vide. */
export interface StockAlertItem { id: string; sku: string; productName: string; label: string; slug: string | null; image: string | null; createdAt: string; notifiedAt: string | null }

export type ContactTopic = "question" | "commande" | "produit" | "autre";
export interface ContactInput { name: string; contact: string; message: string; topic: ContactTopic; orderNumber: string }
/** Le client peut annuler lui-même tant que l'équipe n'a pas confirmé la commande. */
export const canCancel = (o: Pick<Order, "status">) => o.status === "new" || o.status === "pending_confirmation";

export class BackendError extends Error {
  constructor(message: string, public code?: string) { super(message); }
}

export interface Backend {
  readonly demo: boolean;
  // session
  currentAccount(): Promise<Account | null>;
  onAuthChange(cb: () => void): () => void;
  /** Session fermée : par le bouton, dans un autre onglet ou à distance. */
  onSignedOut(cb: () => void): () => void;
  signUp(input: { email: string; password: string; firstName: string; lastName: string; phone: string; marketing: boolean }): Promise<{ needsEmailConfirmation: boolean }>;
  /** Confirme l'adresse avec le code reçu par e-mail, puis connecte le client. */
  verifyEmail(email: string, code: string): Promise<void>;
  /** Renvoie l'e-mail de confirmation (nouveau code). */
  resendVerification(email: string): Promise<void>;
  signIn(email: string, password: string): Promise<void>;
  signOut(): Promise<void>;
  resetPassword(email: string): Promise<void>;
  /** Change le mot de passe du compte connecté (après un lien de réinitialisation, ou depuis le profil). */
  updatePassword(password: string): Promise<void>;
  /** Vrai si la session ouverte vient du lien « mot de passe oublié » reçu par e-mail. */
  recoverySession(): Promise<boolean>;
  /** Depuis le compte : le mot de passe actuel est vérifié avant le changement. */
  changePassword(current: string, next: string): Promise<void>;
  /** Ferme la session sur tous les appareils, celui-ci compris. */
  signOutEverywhere(): Promise<void>;
  updateAccount(patch: Partial<Omit<Account, "id" | "email">>): Promise<void>;
  // commandes
  quote(input: QuoteInput): Promise<Quote>;
  placeOrder(input: OrderInput): Promise<PlacedOrder>;
  trackOrder(number: string, tokenOrPhone: string): Promise<Order | null>;
  myOrders(): Promise<Order[]>;
  // avis (réservés aux achats livrés, publiés après modération) et alertes de retour en stock
  reviews(productRef: string): Promise<ReviewSummary>;
  submitReview(input: { itemId: string; rating: number; title: string; body: string }): Promise<void>;
  myReviews(): Promise<MyReview[]>;
  stockAlert(sku: string, contact: string): Promise<void>;
  myAlerts(): Promise<StockAlertItem[]>;
  deleteAlert(id: string): Promise<void>;
  /** Message du formulaire « Nous contacter ». `contact` : e-mail ou téléphone pour la réponse. */
  sendContactMessage(input: ContactInput): Promise<void>;
  /** Annule une commande que l'équipe n'a pas encore confirmée. `key` : jeton du lien de suivi ou téléphone de la commande
   *  (inutile pour un client connecté). Renvoie la commande à jour. */
  cancelOrder(number: string, key: string | null): Promise<Order>;
  // animaux, adresses, notifications, favoris
  pets(): Promise<Pet[]>;
  savePet(pet: Omit<Pet, "id"> & { id?: string }): Promise<void>;
  deletePet(id: string): Promise<void>;
  addresses(): Promise<Address[]>;
  saveAddress(a: Omit<Address, "id"> & { id?: string }): Promise<void>;
  deleteAddress(id: string): Promise<void>;
  notices(): Promise<Notice[]>;
  markNoticesRead(): Promise<void>;
  // conseils et offres par e-mail : inscription (confirmée par un clic dans un e-mail), désabonnement en un clic
  subscribeNewsletter(email: string, source: string): Promise<void>;
  confirmNewsletter(token: string): Promise<string>;
  unsubscribe(token: string): Promise<string>;
  resubscribe(token: string): Promise<string>;
  // panier et favoris du client connecté : il les retrouve sur ses autres appareils. Une demande qui échoue lève une erreur ;
  // null : pas de session, ou session fermée entre-temps (la réponse ne concerne plus la personne devant l'écran).
  /** `at` : date du dernier enregistrement, donnée par la base. */
  loadCart(): Promise<{ account: string; lines: { sku: string; qty: number }[]; at: string | null } | null>;
  /** Renvoie la date de l'enregistrement. */
  saveCart(account: string, lines: { sku: string; qty: number }[]): Promise<string | null>;
  /** Ajoute au compte les favoris donnés, puis renvoie tous ceux du compte. */
  syncFavorites(local: string[]): Promise<{ account: string; refs: string[] } | null>;
  setFavorite(productId: string, on: boolean): Promise<void>;
}
