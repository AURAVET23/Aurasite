"use client";
/** Mode démonstration : aucune donnée ne quitte l'appareil. Sert à tester tout le parcours
 *  (commande, compte, animaux, notifications) avant le branchement de Supabase. */
import { loadVariants } from "../hooks";
import { computeCart, quoteShipping } from "../cart-math";
import { asset } from "../config";
import { formatPrice, normalizeTnPhone } from "../format";
import { fetchJson } from "../net";
import type { VariantIndexEntry } from "../types";
import { BackendError, type Account, type Address, type Backend, type Notice, type Order, type OrderInput, type Pet, type PlacedOrder, type Quote, type QuoteInput, type StockAlertItem } from "./types";

const KEY = "aura-demo";
/** Code de vérification du mode démonstration (affiché à l'écran : aucun e-mail n'est envoyé). */
export const DEMO_CODE = "123456";
/** Jeton accepté par les pages de désabonnement et de confirmation en démonstration. */
export const DEMO_TOKEN = "00000000-0000-4000-8000-000000000001";
/** key, sent : clé de l'achat et contenu du premier envoi (voir `placeOrder`). */
type DemoOrder = Order & { owner: string | null; key: string; sent: string };
interface Db { accounts: (Account & { password: string; verified?: boolean })[]; session: string | null; orders: DemoOrder[]; pets: Record<string, Pet[]>; addresses: Record<string, Address[]>; notices: Record<string, Notice[]>; favorites: Record<string, string[]>; alerts: Record<string, StockAlertItem[]> }
const empty: Db = { accounts: [], session: null, orders: [], pets: {}, addresses: {}, notices: {}, favorites: {}, alerts: {} };
let memory: string | null = null; // stockage bloqué par le navigateur : la démonstration dure le temps de la page
const read = (): Db => { try { return { ...empty, ...JSON.parse(memory ?? localStorage.getItem(KEY) ?? "{}") }; } catch { return { ...empty }; } };
const store = (db: Db) => { const s = JSON.stringify(db); try { localStorage.setItem(KEY, s); } catch { memory = s; } };
const write = (db: Db) => { store(db); window.dispatchEvent(new Event("aura:auth")); };
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random());
const me = (db: Db) => db.accounts.find((a) => a.id === db.session) ?? null;
const need = (db: Db) => { const a = me(db); if (!a) throw new BackendError("Connectez-vous pour continuer.", "auth"); return a; };

/** Devis selon les règles de la base (quote_cart). Le catalogue est relu à chaque demande, comme elle le fait : un prix changé
 *  pendant la visite se voit donc aussi en démonstration. Un article indisponible est signalé et n'est pas compté. */
async function compute(input: QuoteInput) {
  const index = await fetchJson<Record<string, VariantIndexEntry>>(asset("/data/variants.json"), 1);
  const tooMany = input.items.length > 30;
  const off = tooMany ? [] : input.items.filter((i) => index[i.sku]?.off);
  const totals = computeCart(tooMany ? [] : input.items.filter((i) => !off.includes(i)), index);
  const ship = totals.lines.length ? quoteShipping(input.deliveryMethod, totals) : null;
  const code = input.promoCode.trim();
  const quote: Quote = {
    subtotal: totals.subtotal, discount: 0, shipping: ship?.amount ?? null, shippingReason: ship?.kind === "to-confirm" ? ship.reason : null, shippingLabel: null,
    total: totals.subtotal + (ship?.amount ?? 0),
    promo: code ? { code, valid: false, message: "Ce code promo n'est pas reconnu.", freeShipping: false } : null,
    errors: tooMany ? ["Un panier est limité à 30 lignes."] : off.map((i) => `« ${index[i.sku].n} – ${index[i.sku].l} » n'est pas disponible à la commande actuellement.`),
  };
  return { totals, quote };
}
const placed = (o: DemoOrder, alreadyCreated: boolean, changed: boolean): PlacedOrder =>
  ({ number: o.number, token: o.token!, status: o.status, shippingToConfirm: o.deliveryMethod === "delivery" && o.shipping == null, alreadyCreated, changed });

export const localBackend: Backend = {
  demo: true,
  async currentAccount() { const a = me(read()); if (!a) return null; const { password: _p, verified: _v, ...rest } = a; void _p; void _v; return rest; },
  onAuthChange(cb) { window.addEventListener("aura:auth", cb); window.addEventListener("storage", cb); return () => { window.removeEventListener("aura:auth", cb); window.removeEventListener("storage", cb); }; },
  onSignedOut(cb) {
    let open = !!read().session;
    return this.onAuthChange(() => { const before = open; open = !!read().session; if (before && !open) cb(); });
  },
  async signUp(i) {
    const db = read();
    const email = i.email.trim().toLowerCase();
    if (db.accounts.some((a) => a.email === email)) throw new BackendError("Un compte existe déjà avec cet e-mail. Connectez-vous.", "exists");
    // Comme sur le site réel, le compte s'active avec le code reçu par e-mail (ici : DEMO_CODE, aucun e-mail n'est envoyé).
    const acc = { id: uid(), email, password: i.password, firstName: i.firstName.trim(), lastName: i.lastName.trim(), phone: i.phone, marketingEmail: i.marketing, marketingWhatsapp: false, verified: false };
    db.accounts.push(acc);
    db.notices[acc.id] = [{ id: uid(), title: "Bienvenue chez AURA PET SHOP", body: "Ajoutez votre animal à votre compte pour retrouver plus vite ce qui lui convient.", url: "/compte/animaux/", createdAt: new Date().toISOString(), readAt: null }];
    write(db);
    return { needsEmailConfirmation: true };
  },
  async verifyEmail(email, code) {
    const db = read();
    const acc = db.accounts.find((a) => a.email === email.trim().toLowerCase());
    if (!acc || code.replace(/\s/g, "") !== DEMO_CODE) throw new BackendError("Ce code est incorrect ou a expiré. Demandez-en un nouveau.", "code");
    acc.verified = true; db.session = acc.id; write(db);
  },
  async resendVerification() { /* aucun e-mail en démonstration : le code reste DEMO_CODE */ },
  async signIn(email, password) {
    const db = read();
    const acc = db.accounts.find((a) => a.email === email.trim().toLowerCase() && a.password === password);
    if (!acc) throw new BackendError("E-mail ou mot de passe incorrect.", "credentials");
    if (acc.verified === false) throw new BackendError("Votre adresse e-mail n'est pas encore confirmée. Saisissez le code reçu par e-mail.", "unverified");
    db.session = acc.id; write(db);
  },
  async signOut() { const db = read(); db.session = null; write(db); },
  async resetPassword() { /* rien à envoyer en démonstration */ },
  async updatePassword(password) { const db = read(); const a = need(db); (a as typeof a & { password: string }).password = password; write(db); },
  async recoverySession() { return !!read().session && /(^#|&)type=recovery(&|$)/.test(window.location.hash); },
  async changePassword(current, next) {
    const db = read(); const a = need(db) as Account & { password: string };
    if (a.password !== current) throw new BackendError("Le mot de passe actuel est incorrect.", "credentials");
    a.password = next; write(db);
  },
  async signOutEverywhere() { const db = read(); db.session = null; write(db); },
  async updateAccount(patch) { const db = read(); const a = need(db); Object.assign(a, patch); write(db); },

  async quote(input: QuoteInput): Promise<Quote> { return (await compute(input)).quote; },
  /** Même contrat que create_order : une seule commande par clé ; un total qui a changé depuis l'affichage est refusé. */
  async placeOrder(input: OrderInput) {
    const { totals, quote } = await compute(input);
    const phone = normalizeTnPhone(input.phone);
    const where = input.deliveryMethod === "delivery" ? [input.governorate, input.city, input.postalCode, input.address] : [];
    const sent = JSON.stringify([input.items, input.deliveryMethod, phone, ...[input.firstName, input.lastName, input.email, input.notes, input.promoCode, ...where].map((x) => x.trim().replace(/\s+/g, " "))]);
    const db = read();
    const known = db.orders.find((o) => o.key === input.key);
    if (known) return placed(known, true, known.sent !== sent);
    if (!phone) throw new BackendError("Numéro de téléphone invalide.", "phone");
    if (quote.errors.length) throw new BackendError(quote.errors[0], "variant_unavailable");
    if (quote.promo) throw new BackendError(quote.promo.message!, "promo");
    if (!totals.lines.length) throw new BackendError("Votre panier est vide.", "empty");
    if (quote.total !== input.expectedTotal) throw new BackendError(`Le total a changé : il est maintenant de ${formatPrice(quote.total)}. Vérifiez-le, puis confirmez de nouveau.`, "total_changed");
    const now = new Date();
    const number = `TEST-${String(now.getFullYear()).slice(2)}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}-${String(db.orders.length + 1).padStart(4, "0")}`;
    const order: DemoOrder = {
      number, token: uid(), createdAt: now.toISOString(), status: "new", deliveryMethod: input.deliveryMethod,
      subtotal: quote.subtotal, discount: 0, shipping: quote.shipping, total: quote.total,
      lines: totals.lines.map((l) => ({ sku: l.sku, name: l.entry.n, label: l.entry.l, qty: l.qty, unitPrice: l.entry.p, total: l.total, image: l.entry.i, slug: l.entry.s })),
      customer: { firstName: input.firstName.trim(), lastName: input.lastName.trim(), phone, governorate: input.governorate, city: input.city.trim(), address: input.address.trim() },
      history: [{ status: "new", at: now.toISOString(), note: null }], isDemo: true, owner: db.session, key: input.key, sent,
    };
    db.orders.unshift(order);
    if (db.session) (db.notices[db.session] ??= []).unshift({ id: uid(), title: `Commande ${number} reçue`, body: "Nous vous appelons pour la confirmer.", url: "/compte/commandes/", createdAt: now.toISOString(), readAt: null });
    write(db);
    return placed(order, false, false);
  },
  async trackOrder(number, tokenOrPhone) {
    const o = read().orders.find((x) => x.number.toLowerCase() === number.trim().toLowerCase());
    if (!o) return null;
    const phone = normalizeTnPhone(tokenOrPhone);
    return o.token === tokenOrPhone || (phone && phone === o.customer.phone) ? o : null;
  },
  async myOrders() { const db = read(); const a = need(db); return db.orders.filter((o) => o.owner === a.id); },

  async reviews() { return { count: 0, average: null, items: [] }; },
  async submitReview() { /* les commandes de démonstration ne sont jamais livrées */ },
  async myReviews() { need(read()); return []; },   // les commandes de démonstration ne sont jamais livrées
  async stockAlert(sku) {
    // Sans compte, rien à enregistrer en démonstration ; avec un compte, l'alerte se retrouve dans « Mes alertes ».
    const db = read(); const a = me(db); if (!a) return;
    const list = (db.alerts[a.id] ??= []);
    if (list.some((x) => x.sku === sku && !x.notifiedAt)) return;
    const v = (await loadVariants())[sku];
    if (!v) throw new BackendError("Article introuvable.", "variant");
    list.unshift({ id: uid(), sku, productName: v.n, label: v.l, slug: v.s, image: v.i, createdAt: new Date().toISOString(), notifiedAt: null });
    write(db);
  },
  async myAlerts() { const db = read(); return db.alerts[need(db).id] ?? []; },
  async deleteAlert(id) { const db = read(); const a = need(db); db.alerts[a.id] = (db.alerts[a.id] ?? []).filter((x) => x.id !== id); write(db); },
  async sendContactMessage(i) {
    if (i.name.trim().length < 2) throw new BackendError("Indiquez votre nom.", "invalid_name");
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(i.contact.trim()) && !normalizeTnPhone(i.contact)) throw new BackendError("Indiquez un numéro tunisien à 8 chiffres ou une adresse e-mail pour la réponse.", "invalid_contact");
    if (i.message.trim().length < 10) throw new BackendError("Votre message est trop court pour que nous puissions y répondre.", "message_too_short");
    /* rien n'est envoyé en démonstration */
  },
  async cancelOrder(number, key) {
    const db = read();
    const o = db.orders.find((x) => x.number.toLowerCase() === number.trim().toLowerCase());
    const phone = key ? normalizeTnPhone(key) : null;
    if (!o || !((db.session && o.owner === db.session) || (key && o.token === key) || (phone && phone === o.customer.phone))) throw new BackendError("Aucune commande ne correspond à ces informations.", "order_not_found");
    if (o.status === "cancelled") return o;
    if (o.status !== "new" && o.status !== "pending_confirmation") throw new BackendError("Cette commande est déjà confirmée : contactez-nous pour l'annuler.", "order_not_cancellable");
    o.status = "cancelled";
    o.history.push({ status: "cancelled", at: new Date().toISOString(), note: "Annulée par le client" });
    write(db);
    return o;
  },

  async pets() { const db = read(); return db.pets[need(db).id] ?? []; },
  async savePet(p) { const db = read(); const a = need(db); const list = (db.pets[a.id] ??= []); const i = list.findIndex((x) => x.id === p.id); if (i >= 0) list[i] = { ...p, id: p.id! }; else list.push({ ...p, id: uid() }); write(db); },
  async deletePet(id) { const db = read(); const a = need(db); db.pets[a.id] = (db.pets[a.id] ?? []).filter((x) => x.id !== id); write(db); },
  async addresses() { const db = read(); return db.addresses[need(db).id] ?? []; },
  async saveAddress(x) {
    const db = read(); const a = need(db); let list = (db.addresses[a.id] ??= []);
    if (x.isDefault || !list.length) list = list.map((y) => ({ ...y, isDefault: false }));
    const row = { ...x, id: x.id ?? uid(), isDefault: x.isDefault || !list.length };
    const i = list.findIndex((y) => y.id === row.id); if (i >= 0) list[i] = row; else list.push(row);
    db.addresses[a.id] = list; write(db);
  },
  async deleteAddress(id) { const db = read(); const a = need(db); db.addresses[a.id] = (db.addresses[a.id] ?? []).filter((x) => x.id !== id); write(db); },
  async notices() { const db = read(); return db.notices[need(db).id] ?? []; },
  async markNoticesRead() { const db = read(); const a = need(db); db.notices[a.id] = (db.notices[a.id] ?? []).map((n) => ({ ...n, readAt: n.readAt ?? new Date().toISOString() })); write(db); },
  async subscribeNewsletter() { /* rien à enregistrer en démonstration */ },
  async confirmNewsletter(token) { if (token !== DEMO_TOKEN) throw new BackendError("Ce lien de confirmation n'est plus valable. Inscrivez-vous de nouveau depuis le site.", "invalid_token"); return "v•••@exemple.tn"; },
  async unsubscribe(token) { if (token !== DEMO_TOKEN) throw new BackendError("Ce lien de désabonnement n'est plus valable.", "invalid_token"); return "v•••@exemple.tn"; },
  async resubscribe(token) { if (token !== DEMO_TOKEN) throw new BackendError("Ce lien n'est plus valable.", "invalid_token"); return "v•••@exemple.tn"; },
  // Le panier de démonstration reste sur l'appareil.
  async loadCart() { return null; },
  async saveCart() { return null; },
  async syncFavorites(local) { const db = read(); const a = me(db); if (!a) return null; const merged = [...new Set([...(db.favorites[a.id] ?? []), ...local])]; db.favorites[a.id] = merged; store(db); return { account: a.id, refs: merged }; },
  async setFavorite(productId, on) { const db = read(); const a = me(db); if (!a) return; const s = new Set(db.favorites[a.id] ?? []); if (on) s.add(productId); else s.delete(productId); db.favorites[a.id] = [...s]; store(db); },
};
