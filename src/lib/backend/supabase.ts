"use client";
/** Implémentation Supabase : Auth + tables protégées par RLS + fonctions RPC (voir docs/base-de-donnees.md). */
import { basePath } from "../config";
import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import { getSupabase } from "../supabase";
import { loadVariants } from "../hooks";
import { normalizeTnPhone } from "../format";
import { BackendError, type Account, type Address, type Backend, type Notice, type Order, type OrderInput, type MyReview, type OrderStatus, type Pet, type PlacedOrder, type Quote, type QuoteInput, type StockAlertItem } from "./types";

const sb = (): SupabaseClient => {
  const c = getSupabase();
  if (!c) throw new BackendError("Service indisponible.", "config");
  return c;
};

/** Codes d'erreur métier renvoyés par les fonctions SQL (champ `details`) -> codes du front. */
const CODE_MAP: Record<string, string> = { invalid_phone: "phone", promo_invalid: "promo", empty_cart: "empty" };
function fail(error: PostgrestError | { message: string; code?: string; details?: string | null }): never {
  const business = error.code === "P0001";
  const detail = (error as PostgrestError).details ?? "";
  throw new BackendError(business ? error.message : "Le service est momentanément indisponible. Réessayez dans un instant.", business ? CODE_MAP[detail] ?? (detail.startsWith("promo") ? "promo" : detail) : "network");
}
const AUTH_MESSAGES: [RegExp, string][] = [
  [/invalid login credentials/i, "E-mail ou mot de passe incorrect."],
  [/email not confirmed/i, "Votre e-mail n'est pas encore confirmé. Ouvrez le message d'activation que nous vous avons envoyé."],
  [/already registered|already been registered/i, "Un compte existe déjà avec cet e-mail. Connectez-vous."],
  [/password should be at least/i, "Le mot de passe est trop court."],
  [/different from the old password/i, "Choisissez un mot de passe différent de l'ancien."],
  [/weak|pwned/i, "Ce mot de passe est trop simple. Choisissez-en un plus long."],
  [/rate limit|too many|security purposes/i, "Trop de tentatives. Patientez quelques minutes avant de réessayer."],
  [/sending|send email|hook|smtp/i, "Nous n'avons pas pu envoyer l'e-mail de confirmation. Réessayez dans quelques minutes."],
  [/signups? not allowed|signup is disabled/i, "Les inscriptions sont momentanément fermées."],
];
const RATE = /rate limit|too many|security purposes/i;
type AuthFailure = { message: string; status?: number };
/** Réseau coupé ou service en panne : ce n'est pas une réponse, il ne faut donc rien reprocher à ce que le client a saisi. */
const unreachable = (e: AuthFailure) => !e.status || e.status >= 500;
const NO_ANSWER = "Le service n'a pas répondu. Vérifiez votre connexion, puis réessayez.";
const authFail = (e: AuthFailure): never => {
  throw new BackendError(AUTH_MESSAGES.find(([rx]) => rx.test(e.message))?.[1] ?? (unreachable(e) ? NO_ANSWER : "La connexion n'a pas abouti. Vérifiez vos informations et réessayez."), "auth");
};

/** Adresse d'arrivée, lue avant que le client Supabase n'efface les jetons du lien reçu par e-mail. */
const arrival = new URLSearchParams(typeof window === "undefined" ? "" : window.location.hash.slice(1));
const RECOVERY = "aura-recovery";
let recoveryOf: string | null = null; // compte dont le lien « mot de passe oublié » a ouvert la session, le temps de l'onglet
const setRecovery = (id: string | null) => {
  recoveryOf = id;
  try { if (id) sessionStorage.setItem(RECOVERY, id); else sessionStorage.removeItem(RECOVERY); } catch { /* stockage indisponible */ }
};

let govCache: Promise<{ id: number; name: string }[]> | null = null;
const governorates = () => (govCache ??= Promise.resolve(sb().from("governorates").select("id,name").order("id")).then(({ data, error }) => { if (error) { govCache = null; fail(error); } return data ?? []; }));
let refCache: Promise<Map<string, string>> | null = null; // ref produit (AURA-0001) -> uuid
const productIds = () => (refCache ??= Promise.resolve(sb().from("products").select("id,ref")).then(({ data, error }) => { if (error) { refCache = null; fail(error); } return new Map((data ?? []).map((r) => [r.ref as string, r.id as string])); }));

interface OrderRow {
  number: string; public_token?: string | null; created_at: string; status: OrderStatus; delivery_method: "delivery" | "pickup";
  subtotal_millimes: number; discount_millimes: number; shipping_millimes: number | null; total_millimes: number;
  customer_first_name?: string; customer_last_name?: string; phone?: string; city?: string | null; address?: string | null;
  governorate?: string | null; governorates?: { name: string } | null;
  items?: ItemRow[]; order_items?: ItemRow[]; history?: HistRow[]; order_status_history?: HistRow[];
}
interface ItemRow { id?: string; sku: string; name: string; variant_label: string | null; quantity: number; unit_price_millimes: number; total_millimes: number; position?: number }
interface HistRow { status: OrderStatus; note: string | null; created_at: string }

async function toOrder(r: OrderRow, reviews: Map<string, "pending" | "approved" | "rejected"> = new Map()): Promise<Order> {
  const index = await loadVariants().catch(() => ({} as Awaited<ReturnType<typeof loadVariants>>));
  const items = [...(r.items ?? r.order_items ?? [])].sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
  const history = [...(r.history ?? r.order_status_history ?? [])].sort((a, b) => a.created_at.localeCompare(b.created_at));
  return {
    number: r.number, token: r.public_token ?? null, createdAt: r.created_at, status: r.status, deliveryMethod: r.delivery_method,
    subtotal: r.subtotal_millimes, discount: r.discount_millimes, shipping: r.shipping_millimes, total: r.total_millimes,
    lines: items.map((i) => ({ sku: i.sku, name: i.name, label: i.variant_label ?? "Format unique", qty: i.quantity, unitPrice: i.unit_price_millimes, total: i.total_millimes, image: index[i.sku]?.i ?? null, slug: index[i.sku]?.s ?? null, itemId: i.id, review: i.id ? reviews.get(i.id) ?? null : null })),
    customer: { firstName: r.customer_first_name ?? "", lastName: r.customer_last_name ?? "", phone: r.phone ?? "", governorate: r.governorate ?? r.governorates?.name ?? "", city: r.city ?? "", address: r.address ?? "" },
    history: history.map((h) => ({ status: h.status, at: h.created_at, note: h.note })),
  };
}

/** Personne connectée, ou null. Une session qui n'a pas pu être renouvelée (réseau coupé) n'est pas fermée : c'est une erreur, et
 *  personne n'est traité comme déconnecté. */
async function sessionUser() {
  const { data, error } = await sb().auth.getSession();
  if (error && unreachable(error)) authFail(error);
  return data.session?.user ?? null;
}
const sessionId = async () => (await sessionUser())?.id ?? null;
async function userId(): Promise<string> {
  const id = await sessionId();
  if (!id) throw new BackendError("Connectez-vous pour continuer.", "auth");
  return id;
}

export const supabaseBackend: Backend = {
  demo: false,
  async currentAccount(): Promise<Account | null> {
    const user = await sessionUser();
    if (!user) return null;
    const { data: p, error } = await sb().from("profiles").select("first_name,last_name,phone,marketing_email,marketing_whatsapp").eq("id", user.id).maybeSingle();
    return { id: user.id, email: user.email ?? "", firstName: p?.first_name ?? "", lastName: p?.last_name ?? "", phone: p?.phone ?? "", marketingEmail: !!p?.marketing_email, marketingWhatsapp: !!p?.marketing_whatsapp, partial: !!error };
  },
  onAuthChange(cb) {
    // Différé : la doc Supabase déconseille d'appeler d'autres méthodes du client pendant la notification elle-même.
    const { data } = sb().auth.onAuthStateChange(() => { setTimeout(cb, 0); });
    return () => data.subscription.unsubscribe();
  },
  onSignedOut(cb) {
    const { data } = sb().auth.onAuthStateChange((event) => { if (event === "SIGNED_OUT") { setRecovery(null); cb(); } });
    return () => data.subscription.unsubscribe();
  },
  async signUp(i) {
    const { data, error } = await sb().auth.signUp({
      email: i.email.trim(), password: i.password,
      options: { data: { first_name: i.firstName.trim(), last_name: i.lastName.trim(), phone: i.phone || null, marketing_email: i.marketing }, emailRedirectTo: `${window.location.origin}${basePath}/compte/` },
    });
    if (error) authFail(error);
    // Adresse déjà inscrite et confirmée : Supabase répond sans erreur, avec un compte vide de toute identité.
    if (data.user && !data.session && Array.isArray(data.user.identities) && data.user.identities.length === 0) throw new BackendError("Un compte existe déjà avec cet e-mail. Connectez-vous.", "exists");
    return { needsEmailConfirmation: !data.session };
  },
  async verifyEmail(email, code) {
    const e = email.trim(), token = code.replace(/\s/g, "");
    let { error } = await sb().auth.verifyOtp({ email: e, token, type: "signup" });
    // Selon la version du service, le code d'inscription se valide sous le type « signup » ou « email ».
    if (error && !RATE.test(error.message) && !unreachable(error)) ({ error } = await sb().auth.verifyOtp({ email: e, token, type: "email" }));
    if (error) throw new BackendError(RATE.test(error.message) ? "Trop de tentatives. Patientez quelques minutes avant de réessayer." : unreachable(error) ? NO_ANSWER : "Ce code est incorrect ou a expiré. Demandez-en un nouveau.", "code");
  },
  async resendVerification(email) {
    const { error } = await sb().auth.resend({ type: "signup", email: email.trim(), options: { emailRedirectTo: `${window.location.origin}${basePath}/compte/` } });
    if (error) authFail(error);
  },
  async signIn(email, password) {
    const { error } = await sb().auth.signInWithPassword({ email: email.trim(), password });
    if (error && /email not confirmed/i.test(error.message)) throw new BackendError("Votre adresse e-mail n'est pas encore confirmée. Saisissez le code reçu par e-mail.", "unverified");
    if (error) authFail(error);
  },
  // Cet appareil seulement : la session y est retirée d'abord, le serveur la révoque ensuite (sur un réseau muet, on n'attend pas sa réponse).
  async signOut() { await Promise.race([sb().auth.signOut({ scope: "local" }), new Promise((done) => setTimeout(done, 3000))]); },
  async resetPassword(email) {
    const { error } = await sb().auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}${basePath}/connexion/?mode=nouveau-mot-de-passe` });
    if (error && RATE.test(error.message)) authFail(error);
    if (error) throw new BackendError("Le lien n'a pas pu être envoyé. Vérifiez votre connexion, puis réessayez.", "auth");
  },
  async updatePassword(password) {
    const { error } = await sb().auth.updateUser({ password });
    if (error) authFail(error);
    setRecovery(null);
  },
  async recoverySession() {
    const { data } = await sb().auth.getSession(); // attend que le lien reçu soit échangé contre une session
    if (!data.session) return false;
    if (arrival.get("type") === "recovery" && arrival.get("access_token") === data.session.access_token) { arrival.delete("type"); setRecovery(data.session.user.id); }
    try { recoveryOf ??= sessionStorage.getItem(RECOVERY); } catch { /* stockage indisponible */ }
    return recoveryOf === data.session.user.id;
  },
  async changePassword(current, next) {
    const { data } = await sb().auth.getSession();
    const email = data.session?.user.email;
    if (!email) throw new BackendError("Connectez-vous pour continuer.", "auth");
    // Le mot de passe actuel est vérifié par une reconnexion : personne ne change le mot de passe d'un compte resté ouvert.
    const check = await sb().auth.signInWithPassword({ email, password: current });
    if (check.error) {
      if (/invalid login credentials/i.test(check.error.message)) throw new BackendError("Le mot de passe actuel est incorrect.", "credentials");
      authFail(check.error);
    }
    const { error } = await sb().auth.updateUser({ password: next });
    if (error) authFail(error);
  },
  async signOutEverywhere() {
    const { error } = await sb().auth.signOut({ scope: "global" });
    if (error) authFail(error);
  },
  async updateAccount(patch) {
    const id = await userId();
    const { error } = await sb().from("profiles").update({
      ...(patch.firstName !== undefined ? { first_name: patch.firstName.trim() } : {}), ...(patch.lastName !== undefined ? { last_name: patch.lastName.trim() } : {}),
      ...(patch.phone !== undefined ? { phone: patch.phone || null } : {}), ...(patch.marketingEmail !== undefined ? { marketing_email: patch.marketingEmail } : {}),
      ...(patch.marketingWhatsapp !== undefined ? { marketing_whatsapp: patch.marketingWhatsapp } : {}),
    }).eq("id", id);
    if (error) fail(error);
  },

  async quote(input: QuoteInput): Promise<Quote> {
    const gov = input.deliveryMethod === "delivery" && input.governorate ? (await governorates()).find((g) => g.name === input.governorate)?.id ?? null : null;
    const { data, error } = await sb().rpc("quote_cart", {
      p_items: input.items.map((i) => ({ sku: i.sku, quantity: i.qty })), p_delivery_method: input.deliveryMethod, p_governorate_id: gov, p_promo_code: input.promoCode.trim() || null,
    });
    if (error) fail(error);
    const reason = data.shipping_to_confirm ? (data.shipping_to_confirm_reason === "unknown_weight" ? "unknown-weight" : "heavy") : null;
    return {
      subtotal: data.subtotal_millimes, discount: data.discount_millimes, shipping: data.shipping_millimes, shippingReason: reason, shippingLabel: data.shipping_rate_name ?? null,
      total: data.total_millimes,
      promo: data.promo ? { code: data.promo.code, valid: !!data.promo.valid, message: data.promo.valid ? null : data.promo.message ?? "Code promo invalide.", freeShipping: !!data.promo.free_shipping } : null,
      errors: ((data.messages ?? []) as { level: string; code: string; message: string }[]).filter((m) => m.level === "error" && m.code !== "promo_invalid").map((m) => m.message),
    };
  },
  async placeOrder(input: OrderInput): Promise<PlacedOrder> {
    const delivery = input.deliveryMethod === "delivery";
    const gov = delivery ? (await governorates()).find((g) => g.name === input.governorate)?.id ?? null : null;
    const { data, error } = await sb().rpc("create_order", {
      p_payload: {
        idempotency_key: input.key, expected_total_millimes: input.expectedTotal, items: input.items.map((i) => ({ sku: i.sku, quantity: i.qty })),
        // Le téléphone part sous la forme que la base attend (8 chiffres). En retrait, l'adresse n'est pas envoyée :
        // un code postal commencé puis laissé dans un champ masqué ne doit pas faire refuser la commande.
        delivery_method: input.deliveryMethod, first_name: input.firstName.trim(), last_name: input.lastName.trim(), phone: normalizeTnPhone(input.phone) ?? input.phone, email: input.email.trim() || null,
        governorate_id: gov, city: delivery ? input.city.trim() || null : null, postal_code: delivery && /^\d{4}$/.test(input.postalCode.trim()) ? input.postalCode.trim() : null,
        address: delivery ? input.address.trim() || null : null, notes: input.notes || null,
        promo_code: input.promoCode.trim() || null,
      },
    });
    if (error) fail(error);
    return { number: data.number, token: data.public_token, status: data.status, shippingToConfirm: !!data.shipping_to_confirm, alreadyCreated: data.already_created === true, changed: data.changed === true };
  },
  async trackOrder(number, tokenOrPhone) {
    const isToken = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(tokenOrPhone.trim());
    const { data, error } = isToken
      ? await sb().rpc("get_order_tracking", { p_number: number.trim(), p_token: tokenOrPhone.trim() })
      : await sb().rpc("get_order_tracking_by_phone", { p_number: number.trim(), p_phone: normalizeTnPhone(tokenOrPhone) ?? tokenOrPhone });
    if (error) fail(error);
    if (!data) return null;
    return toOrder({ ...(data as OrderRow), public_token: isToken ? tokenOrPhone.trim() : null });
  },
  async sendContactMessage(i) {
    const { error } = await sb().rpc("send_contact_message", { p_name: i.name, p_contact: i.contact, p_message: i.message, p_topic: i.topic, p_order_number: i.orderNumber.trim() || null });
    if (error) fail(error);
  },
  async cancelOrder(number, key) {
    // La clé est le lien secret de la commande, ou le téléphone : ce dernier part sous la forme que la base attend.
    const { data, error } = await sb().rpc("cancel_my_order", { p_number: number.trim(), p_key: key && normalizeTnPhone(key) ? normalizeTnPhone(key) : key });
    if (error) fail(error);
    const isToken = !!key && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(key.trim());
    return toOrder({ ...(data as OrderRow), public_token: isToken ? key!.trim() : null });
  },
  // Chaque lecture du compte est limitée à la personne connectée : les droits d'un compte d'équipe lui ouvrent
  // toutes les lignes, et « Mon compte » ne doit jamais montrer ni modifier celles d'un client.
  async myOrders() {
    const uid = await userId();
    const { data, error } = await sb().from("orders")
      .select("number,public_token,created_at,status,delivery_method,subtotal_millimes,discount_millimes,shipping_millimes,total_millimes,customer_first_name,customer_last_name,phone,city,address,governorates(name),order_items(id,sku,name,variant_label,quantity,unit_price_millimes,total_millimes,position),order_status_history(status,note,created_at)")
      .eq("user_id", uid).order("created_at", { ascending: false }).limit(50);
    if (error) fail(error);
    const { data: mine } = await sb().from("reviews").select("order_item_id,status").eq("user_id", uid);
    const reviews = new Map((mine ?? []).map((r) => [r.order_item_id as string, r.status as "pending" | "approved" | "rejected"]));
    return Promise.all(((data ?? []) as unknown as OrderRow[]).map((o) => toOrder(o, reviews)));
  },

  async reviews(productRef) {
    const { data, error } = await sb().rpc("product_reviews", { p_ref: productRef });
    if (error || !data) return { count: 0, average: null, items: [] };
    return { count: data.count ?? 0, average: data.average ?? null, items: data.items ?? [] };
  },
  async submitReview(input) {
    await userId();
    const { error } = await sb().from("reviews").insert({ order_item_id: input.itemId, rating: input.rating, title: input.title.trim() || null, body: input.body.trim() || null });
    if (error) {
      if (error.code === "23505") throw new BackendError("Vous avez déjà donné votre avis sur cet article.", "exists");
      throw new BackendError("Votre avis n'a pas pu être enregistré. Seuls les articles d'une commande livrée peuvent être notés.", "review");
    }
  },
  async myReviews() {
    const uid = await userId();
    const { data, error } = await sb().from("reviews").select("id,rating,title,body,status,created_at,order_items(sku,name,variant_label)").eq("user_id", uid).order("created_at", { ascending: false }).limit(100);
    if (error) fail(error);
    const index = await loadVariants().catch(() => ({} as Awaited<ReturnType<typeof loadVariants>>));
    type Row = { id: string; rating: number; title: string | null; body: string | null; status: MyReview["status"]; created_at: string; order_items: { sku: string; name: string; variant_label: string | null } | null };
    return ((data ?? []) as unknown as Row[]).map((r): MyReview => ({
      id: r.id, productName: r.order_items?.name ?? "Article", label: r.order_items?.variant_label ?? "Format unique",
      slug: (r.order_items && index[r.order_items.sku]?.s) || null, image: (r.order_items && index[r.order_items.sku]?.i) || null,
      rating: r.rating, title: r.title, body: r.body, status: r.status, createdAt: r.created_at,
    }));
  },
  async myAlerts() {
    const uid = await userId();
    const { data, error } = await sb().from("stock_alerts").select("id,created_at,notified_at,product_variants(sku,label,products(name))").eq("user_id", uid).eq("kind", "back_in_stock").order("created_at", { ascending: false }).limit(100);
    if (error) fail(error);
    const index = await loadVariants().catch(() => ({} as Awaited<ReturnType<typeof loadVariants>>));
    type Row = { id: string; created_at: string; notified_at: string | null; product_variants: { sku: string; label: string | null; products: { name: string } | null } | null };
    return ((data ?? []) as unknown as Row[]).filter((r) => r.product_variants).map((r): StockAlertItem => {
      const v = r.product_variants!; const e = index[v.sku];
      return { id: r.id, sku: v.sku, productName: e?.n ?? v.products?.name ?? "Article", label: e?.l ?? v.label ?? "Format unique", slug: e?.s ?? null, image: e?.i ?? null, createdAt: r.created_at, notifiedAt: r.notified_at };
    });
  },
  async deleteAlert(id) {
    await userId();
    const { error } = await sb().from("stock_alerts").delete().eq("id", id).eq("user_id", await userId());
    if (error) fail(error);
  },
  async stockAlert(sku, contact) {
    const { data: v } = await sb().from("product_variants").select("id").eq("sku", sku).maybeSingle();
    if (!v) throw new BackendError("Article introuvable.", "variant");
    const { data: s } = await sb().auth.getSession();
    const uid = s.session?.user.id;
    const c = contact.trim();
    const isEmail = c.includes("@");
    const phone = isEmail ? null : normalizeTnPhone(c);
    if (!uid && !isEmail && !phone) throw new BackendError("Indiquez un e-mail ou un numéro tunisien à 8 chiffres.", "contact");
    const row: Record<string, string | null> = uid ? { user_id: uid, variant_id: v.id, kind: "back_in_stock" } : { variant_id: v.id, kind: "back_in_stock", email: isEmail ? c.toLowerCase() : null, phone };
    const { error } = await sb().from("stock_alerts").insert(row);
    // La base explique elle-même un refus (trop d'alertes en attente) ; un doublon n'est pas une erreur.
    if (error && error.code === "P0001") throw new BackendError(error.message, "alert");
    if (error && error.code !== "23505") throw new BackendError("L'alerte n'a pas pu être enregistrée. Réessayez.", "alert");
  },

  async pets() {
    const uid = await userId();
    const { data, error } = await sb().from("pets").select("id,name,species,breed,birth_date,weight_kg,sterilised,special_needs").eq("user_id", uid).order("created_at");
    if (error) fail(error);
    return (data ?? []).map((p): Pet => ({ id: p.id, name: p.name, species: p.species, breed: p.breed ?? "", birthDate: p.birth_date, weightKg: p.weight_kg == null ? null : Number(p.weight_kg), sterilised: p.sterilised, notes: p.special_needs ?? "" }));
  },
  async savePet(p) {
    const uid = await userId();
    const row = { name: p.name, species: p.species, breed: p.breed || null, birth_date: p.birthDate, weight_kg: p.weightKg, sterilised: p.sterilised, special_needs: p.notes || null, consent_at: new Date().toISOString() };
    const { error } = p.id ? await sb().from("pets").update(row).eq("id", p.id).eq("user_id", uid) : await sb().from("pets").insert(row);
    if (error) fail(error);
  },
  async deletePet(id) { const { error } = await sb().from("pets").delete().eq("id", id).eq("user_id", await userId()); if (error) fail(error); },
  async addresses() {
    const uid = await userId();
    const { data, error } = await sb().from("addresses").select("id,label,full_name,phone,city,postal_code,street,is_default,governorates(name)").eq("user_id", uid).order("is_default", { ascending: false }).order("created_at");
    if (error) fail(error);
    return ((data ?? []) as unknown as { id: string; label: string | null; full_name: string; phone: string; city: string; postal_code: string | null; street: string; is_default: boolean; governorates: { name: string } | null }[])
      .map((a): Address => ({ id: a.id, label: a.label ?? "Adresse", fullName: a.full_name, phone: a.phone, governorate: a.governorates?.name ?? "", city: a.city, postalCode: a.postal_code ?? "", street: a.street, isDefault: a.is_default }));
  },
  async saveAddress(a) {
    const uid = await userId();
    const gov = (await governorates()).find((g) => g.name === a.governorate)?.id;
    if (!gov) throw new BackendError("Gouvernorat inconnu.", "governorate");
    // Adresse par défaut : la base retire la mention à l'ancienne dans la même opération. Si celle-ci est refusée, rien n'a changé.
    const row = { label: a.label || null, full_name: a.fullName, phone: a.phone, governorate_id: gov, city: a.city, postal_code: a.postalCode || null, street: a.street, is_default: a.isDefault };
    const { error } = a.id ? await sb().from("addresses").update(row).eq("id", a.id).eq("user_id", uid) : await sb().from("addresses").insert(row);
    if (error) fail(error);
  },
  async deleteAddress(id) { const { error } = await sb().from("addresses").delete().eq("id", id).eq("user_id", await userId()); if (error) fail(error); },
  async notices() {
    const uid = await userId();
    const { data, error } = await sb().from("notifications").select("id,title,body,url,created_at,read_at").eq("user_id", uid).order("created_at", { ascending: false }).limit(50);
    if (error) fail(error);
    return (data ?? []).map((n): Notice => ({ id: n.id, title: n.title, body: n.body ?? "", url: n.url, createdAt: n.created_at, readAt: n.read_at }));
  },
  async markNoticesRead() {
    const uid = await userId();
    const { error } = await sb().from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", uid).is("read_at", null);
    if (error) fail(error);
  },
  async subscribeNewsletter(email, source) {
    const { error } = await sb().rpc("subscribe_newsletter", { p_email: email.trim().toLowerCase(), p_source: source });
    if (error) fail(error);
  },
  async confirmNewsletter(token) { const { data, error } = await sb().rpc("confirm_newsletter", { p_token: token }); if (error) fail(error); return data as string; },
  async unsubscribe(token) { const { data, error } = await sb().rpc("unsubscribe_email", { p_token: token }); if (error) fail(error); return data as string; },
  async resubscribe(token) { const { data, error } = await sb().rpc("resubscribe_email", { p_token: token }); if (error) fail(error); return data as string; },
  async loadCart() {
    const account = await sessionId();
    if (!account) return null;
    const { data, error } = await sb().from("carts").select("items,updated_at").eq("user_id", account).maybeSingle();
    if (error) fail(error);
    if ((await sessionId()) !== account) return null;
    const items = Array.isArray(data?.items) ? (data.items as { sku?: unknown; qty?: unknown }[]) : [];
    return { account, at: data?.updated_at ?? null, lines: items.filter((i) => typeof i?.sku === "string" && Number.isInteger(i.qty) && (i.qty as number) > 0).map((i) => ({ sku: i.sku as string, qty: Math.min(i.qty as number, 20) })) };
  },
  async saveCart(account, lines) {
    const { data, error } = await sb().from("carts").upsert({ user_id: account, items: lines.slice(0, 40).map((l) => ({ sku: l.sku, qty: l.qty })) }, { onConflict: "user_id" }).select("updated_at").single();
    if (error) fail(error);
    return (await sessionId()) === account ? data.updated_at : null;
  },
  async syncFavorites(local) {
    const account = await sessionId();
    if (!account) return null;
    const ids = await productIds();
    const refs = new Map([...ids].map(([ref, id]) => [id, ref]));
    const { data, error } = await sb().from("favorites").select("product_id").eq("user_id", account);
    if (error) fail(error);
    const remote = (data ?? []).map((f) => refs.get(f.product_id)).filter(Boolean) as string[];
    const missing = local.filter((ref) => !remote.includes(ref) && ids.has(ref));
    if (missing.length) {
      const { error: refused } = await sb().from("favorites").upsert(missing.map((ref) => ({ user_id: account, product_id: ids.get(ref)! })), { onConflict: "user_id,product_id", ignoreDuplicates: true });
      if (refused) fail(refused);
    }
    return (await sessionId()) === account ? { account, refs: [...new Set([...remote, ...local])] } : null;
  },
  async setFavorite(productRef, on) {
    const { data: s } = await sb().auth.getSession();
    if (!s.session) return;
    const id = (await productIds()).get(productRef);
    if (!id) return;
    const { error } = on ? await sb().from("favorites").upsert({ product_id: id }, { onConflict: "user_id,product_id", ignoreDuplicates: true }) : await sb().from("favorites").delete().eq("product_id", id).eq("user_id", await userId());
    if (error) fail(error);
  },
};
