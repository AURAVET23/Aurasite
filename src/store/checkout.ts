"use client";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Account, Address, DeliveryMethod, Order } from "@/lib/backend/types";
import { normalizeTnPhone } from "@/lib/format";
import { keepIn } from "./storage";

const blank = { firstName: "", lastName: "", phone: "", email: "", governorate: "", city: "", postalCode: "", address: "", notes: "", promoCode: "" };
export type CheckoutForm = typeof blank;

/** Commande qui vient d'être enregistrée : de quoi ouvrir la confirmation sans attendre son détail. */
export interface LastOrder {
  number: string;
  token: string;
  shippingToConfirm: boolean;
  /** Ce que le client vient d'écrire ; null si la commande enregistrée ne contient pas ses derniers changements. */
  customer: { firstName: string; lastName: string; phone: string; pickup: boolean } | null;
  /** Achat déjà signalé à l'outil de mesure : recharger la page ne le compte pas deux fois. */
  counted: boolean;
}

interface CheckoutState {
  f: CheckoutForm;
  method: DeliveryMethod;
  promoApplied: string;
  /** Déjà proposé : les coordonnées du compte, puis une adresse enregistrée (elle a pu être ajoutée entre-temps). Chacune
   *  l'est une seule fois : ce que le client corrige ou efface ensuite n'est plus rempli à sa place. */
  filled: "" | "account" | "address";
  /** Compte à qui sont ces coordonnées et cette dernière commande : elles ne sont montrées à personne d'autre. */
  owner: string | null;
  last: LastOrder | null;
  setF: (patch: Partial<CheckoutForm>) => void;
  setMethod: (method: DeliveryMethod) => void;
  setPromoApplied: (code: string) => void;
  prefill: (account: Account, saved?: Address) => void;
  /** Commande enregistrée : la saisie s'efface, sauf s'il faut pouvoir la renvoyer (`customer` null). */
  finish: (last: LastOrder) => void;
  forget: () => void;
}
const draft = { f: blank, method: "delivery" as DeliveryMethod, promoApplied: "", filled: "" as CheckoutState["filled"], owner: null as string | null };

/** Transition, à retirer en février 2027 : dernière commande passée depuis une page ouverte avant la mise à jour du
 *  31/12/2026, qui la rangeait autrement. Sans elle, le client lirait « Aucune commande récente » et commanderait deux fois. */
const EARLIER = "aura-last-order";
export function earlierOrder(): Order | null {
  try { return JSON.parse(sessionStorage.getItem(EARLIER) ?? "null"); } catch { return null; }
}
const fromEarlier = (o: Order | null): LastOrder | null => {
  if (!o?.token) return null;
  const pickup = o.deliveryMethod === "pickup";
  return { number: o.number, token: o.token, shippingToConfirm: !pickup && o.shipping === null, counted: true, customer: { firstName: o.customer.firstName, lastName: o.customer.lastName, phone: o.customer.phone, pickup } };
};

/** Saisie de la commande, gardée le temps de l'onglet : un rechargement ou un détour par une autre page n'efface rien. */
export const useCheckout = create<CheckoutState>()(
  persist(
    (set, get) => ({
      ...draft,
      last: fromEarlier(earlierOrder()),
      setF: (patch) => set((s) => ({ f: { ...s.f, ...patch } })),
      setMethod: (method) => set({ method }),
      setPromoApplied: (promoApplied) => set({ promoApplied }),
      prefill: (account, saved) => {
        if (get().owner && get().owner !== account.id) get().forget();   // appareil partagé : la saisie d'un autre compte n'est pas complétée, elle part
        set(({ f, filled }) => {
          const own = `${account.firstName} ${account.lastName}`.trim(), typed = `${f.firstName} ${f.lastName}`.trim();
          const other = typed !== "" && typed.toLowerCase() !== own.toLowerCase();
          // Rien n'est mélangé : si une adresse est commencée ou un autre nom déjà écrit, l'adresse enregistrée n'est pas proposée.
          // Sinon elle vient avec son destinataire et son téléphone : le colis d'un proche ne part pas au nom du titulaire du compte.
          const a = other || f.governorate || f.city.trim() || f.postalCode.trim() || f.address.trim() ? undefined : saved;
          if (filled && !a) return {};
          const full = a?.fullName.trim() || own, [first = "", ...rest] = full.split(/\s+/);
          const name = full === own ? { firstName: account.firstName, lastName: account.lastName } : { firstName: first, lastName: rest.join(" ") };
          return {
            filled: saved ? "address" : "account",
            owner: account.id,
            f: {
              ...f,
              ...(other ? {} : name),
              phone: f.phone.trim() && normalizeTnPhone(f.phone) !== account.phone ? f.phone : a?.phone || account.phone,
              email: f.email || (filled ? "" : account.email),
              ...(a ? { governorate: a.governorate, city: a.city, postalCode: a.postalCode, address: a.street } : {}),
            },
          };
        });
      },
      finish: (last) => set(({ owner }) => (last.customer ? { ...draft, owner, last } : { last })),
      forget: () => {
        try { sessionStorage.removeItem(EARLIER); } catch { /* stockage indisponible */ }
        set({ ...draft, last: null });
      },
    }),
    { name: "aura-checkout", storage: keepIn(() => sessionStorage) },
  ),
);
