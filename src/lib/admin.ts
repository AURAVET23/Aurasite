"use client";
/** Accès aux données de l'administration. Toutes les requêtes passent par la session de l'utilisateur :
 *  c'est la base (RLS + fonctions) qui vérifie qu'il fait partie de l'équipe. */
import { getSupabase } from "./supabase";
import type { Availability } from "./availability";
import type { OrderStatus } from "./backend/types";

const db = () => { const c = getSupabase(); if (!c) throw new Error("Base non reliée."); return c; };
const ok = <T,>(r: { data: T | null; error: { message: string; code?: string; details?: string | null } | null }): T => {
  if (r.error) throw new Error(r.error.code === "P0001" ? r.error.message : r.error.code === "42501" ? "Action réservée à l'équipe." : `Erreur de la base : ${r.error.message}`);
  return r.data as T;
};

/** Circuit des statuts — identique à la fonction SQL set_order_status. */
export const NEXT_STATUS: Record<OrderStatus, OrderStatus[]> = {
  new: ["pending_confirmation", "cancelled", "refused"],
  pending_confirmation: ["confirmed", "cancelled", "refused"],
  confirmed: ["preparing", "awaiting_supplier", "cancelled"],
  preparing: ["awaiting_supplier", "ready_to_ship", "cancelled"],
  awaiting_supplier: ["preparing", "ready_to_ship", "cancelled"],
  ready_to_ship: ["shipped", "delivered", "cancelled"],
  shipped: ["delivered", "refused", "returned"],
  delivered: ["returned"],
  refused: ["returned"],
  cancelled: [],
  returned: [],
};
export const STATUS_ACTION: Record<OrderStatus, string> = {
  new: "Nouvelle", pending_confirmation: "J'appelle le client", confirmed: "Le client a confirmé", preparing: "Je prépare la commande",
  awaiting_supplier: "J'attends le fournisseur", ready_to_ship: "La commande est prête", shipped: "Remise au transporteur",
  delivered: "Livrée / remise au client", refused: "Refusée par le client", cancelled: "Annuler la commande", returned: "Colis retourné",
};

export interface AdminOrderRow {
  id: string; number: string; created_at: string; status: OrderStatus; delivery_method: "delivery" | "pickup";
  customer_first_name: string; customer_last_name: string; phone: string; city: string | null;
  total_millimes: number; shipping_millimes: number | null; is_test: boolean; governorates: { name: string } | null;
}
export interface AdminOrder extends AdminOrderRow {
  email: string | null; address: string | null; postal_code: string | null; notes: string | null; user_id: string | null;
  subtotal_millimes: number; discount_millimes: number; promo_code: string | null; total_weight_g: number | null;
  tracking_number: string | null; carrier: string | null; payment_method: string;
  order_items: { id: string; sku: string; name: string; variant_label: string | null; quantity: number; unit_price_millimes: number; total_millimes: number; position: number }[];
  order_status_history: { status: OrderStatus; note: string | null; created_at: string }[];
}
const ROW = "id,number,created_at,status,delivery_method,customer_first_name,customer_last_name,phone,city,total_millimes,shipping_millimes,is_test,governorates(name)";

export const admin = {
  async isStaff(): Promise<boolean> { const { data } = await db().rpc("is_staff"); return data === true; },
  async dashboard() { return ok(await db().rpc("admin_dashboard")) as Dashboard; },

  async orders(statuses: OrderStatus[] | null, search: string): Promise<AdminOrderRow[]> {
    let q = db().from("orders").select(ROW).order("created_at", { ascending: false }).limit(200);
    if (statuses) q = q.in("status", statuses);
    const s = search.trim().replace(/[%,()]/g, "");
    if (s) q = q.or(`number.ilike.%${s}%,phone.ilike.%${s.replace(/\s/g, "")}%,customer_last_name.ilike.%${s}%,customer_first_name.ilike.%${s}%`);
    return ok(await q) as unknown as AdminOrderRow[];
  },
  async order(id: string): Promise<AdminOrder> {
    return ok(await db().from("orders").select(`${ROW},email,address,postal_code,notes,user_id,subtotal_millimes,discount_millimes,promo_code,total_weight_g,tracking_number,carrier,payment_method,order_items(id,sku,name,variant_label,quantity,unit_price_millimes,total_millimes,position),order_status_history(status,note,created_at)`).eq("id", id).single()) as unknown as AdminOrder;
  },
  async setStatus(id: string, status: OrderStatus, note: string) { ok(await db().rpc("set_order_status", { p_order_id: id, p_status: status, p_note: note.trim() || null })); },
  async setShipping(id: string, millimes: number) { ok(await db().rpc("set_order_shipping", { p_order_id: id, p_shipping_millimes: millimes })); },
  async updateOrder(id: string, patch: Partial<Pick<AdminOrder, "tracking_number" | "carrier" | "notes" | "is_test">>) { ok(await db().from("orders").update(patch).eq("id", id).select("id")); },

  async products(): Promise<AdminProduct[]> {
    return ok(await db().from("products").select("id,ref,name,slug,status,is_vet,merch_rank,brands(name),categories(path,name),product_variants(id,sku,label,price_millimes,compare_at_price_millimes,availability,stock_qty,is_active,position)").order("ref")) as unknown as AdminProduct[];
  },
  async updateVariant(id: string, patch: Partial<Pick<AdminVariant, "price_millimes" | "compare_at_price_millimes" | "availability" | "stock_qty" | "is_active">>) { ok(await db().from("product_variants").update(patch).eq("id", id).select("id")); },
  async updateProduct(id: string, patch: Partial<Pick<AdminProduct, "status" | "merch_rank">>) { ok(await db().from("products").update(patch).eq("id", id).select("id")); },

  async promoCodes(): Promise<PromoCode[]> { return ok(await db().from("promo_codes").select("*").order("created_at", { ascending: false })) as PromoCode[]; },
  async savePromo(p: Partial<PromoCode> & { code: string; kind: PromoCode["kind"] }) {
    const row = { code: p.code.trim().toUpperCase(), kind: p.kind, value: p.value ?? 0, min_order_millimes: p.min_order_millimes ?? 0, starts_at: p.starts_at || null, ends_at: p.ends_at || null, usage_limit: p.usage_limit ?? null, per_customer_limit: p.per_customer_limit ?? null, is_active: p.is_active ?? true };
    ok(p.id ? await db().from("promo_codes").update(row).eq("id", p.id).select("id") : await db().from("promo_codes").insert(row).select("id"));
  },
  async deletePromo(id: string) { ok(await db().from("promo_codes").delete().eq("id", id).select("id")); },

  async customers(): Promise<Customer[]> { return ok(await db().rpc("admin_customers")) as Customer[]; },

  async reviews(status: "pending" | "approved" | "rejected"): Promise<AdminReview[]> {
    return ok(await db().from("reviews").select("id,rating,title,body,status,created_at,user_id,products(name,slug)").eq("status", status).order("created_at", { ascending: false }).limit(100)) as unknown as AdminReview[];
  },
  async moderate(id: string, status: "approved" | "rejected") { ok(await db().from("reviews").update({ status }).eq("id", id).select("id")); },

  async settings(): Promise<Record<string, unknown>> {
    const rows = ok(await db().from("settings").select("key,value")) as { key: string; value: unknown }[];
    return Object.fromEntries(rows.map((r) => [r.key, r.value]));
  },
  async setSetting(key: string, value: unknown) { ok(await db().rpc("set_setting", { p_key: key, p_value: value ?? null })); },
  async shippingRates(): Promise<ShippingRate[]> { return ok(await db().from("shipping_rates").select("id,name,governorate_id,min_weight_g,max_weight_g,min_order_millimes,price_millimes,is_active,governorates(name)").order("min_weight_g")) as unknown as ShippingRate[]; },
  async saveRate(r: Partial<ShippingRate> & { name: string; price_millimes: number }) {
    const row = { name: r.name.trim(), governorate_id: r.governorate_id ?? null, min_weight_g: r.min_weight_g ?? 0, max_weight_g: r.max_weight_g ?? null, min_order_millimes: r.min_order_millimes ?? 0, price_millimes: r.price_millimes, is_active: r.is_active ?? true };
    ok(r.id ? await db().from("shipping_rates").update(row).eq("id", r.id).select("id") : await db().from("shipping_rates").insert(row).select("id"));
  },
  async deleteRate(id: string) { ok(await db().from("shipping_rates").delete().eq("id", id).select("id")); },
  async governorates(): Promise<{ id: number; name: string }[]> { return ok(await db().from("governorates").select("id,name").order("name")) as { id: number; name: string }[]; },
  async emails(): Promise<OutboxEmail[]> {
    return ok(await db().from("email_outbox").select("id,kind,to_email,subject,status,last_error,created_at,sent_at").order("created_at", { ascending: false }).limit(60)) as OutboxEmail[];
  },
  /** Dépose un e-mail d'essai à l'adresse de l'équipe ; renvoie cette adresse. */
  async sendTestEmail(): Promise<string> { return ok(await db().rpc("send_test_email")) as string; },
  async emailResults(days = 30): Promise<EmailResults> { return ok(await db().rpc("email_results", { p_days: days })) as EmailResults; },
  async campaigns(): Promise<Campaign[]> {
    return ok(await db().from("email_campaigns").select("id,subject,preheader,intro,include_promotions,product_refs,audience,cta_label,cta_path,status,recipients,sent_at,created_at").order("created_at", { ascending: false }).limit(50)) as Campaign[];
  },
  async saveCampaign(c: CampaignDraft & { id?: string }): Promise<string> {
    const row = { subject: c.subject.trim(), preheader: c.preheader.trim() || null, intro: c.intro.trim(), include_promotions: c.include_promotions, product_refs: c.product_refs, audience: c.audience, cta_label: c.cta_label.trim() || null, cta_path: c.cta_path || null };
    const rows = ok(c.id ? await db().from("email_campaigns").update(row).eq("id", c.id).select("id") : await db().from("email_campaigns").insert(row).select("id")) as { id: string }[];
    if (!rows.length) throw new Error("Cette campagne a déjà été envoyée : elle ne peut plus être modifiée.");
    return rows[0].id;
  },
  async deleteCampaign(id: string) { ok(await db().from("email_campaigns").delete().eq("id", id).select("id")); },
  /** Nombre de personnes ayant donné leur accord, pour le public choisi. */
  async campaignAudience(audience: Campaign["audience"]): Promise<number> { return ok(await db().rpc("campaign_audience_count", { p_audience: audience })) as number; },
  async sendCampaignTest(id: string): Promise<string> { return ok(await db().rpc("send_campaign_test", { p_id: id })) as string; },
  async sendCampaign(id: string): Promise<number> { return ok(await db().rpc("send_campaign", { p_id: id })) as number; },
  async stockAlerts(): Promise<StockAlert[]> {
    return ok(await db().from("stock_alerts").select("id,email,phone,user_id,created_at,notified_at,product_variants(sku,label,products(name))").is("notified_at", null).order("created_at", { ascending: false }).limit(100)) as unknown as StockAlert[];
  },
};

export type Audience = "all" | "chat" | "chien" | "clients" | "prospects";
/** Résultats par type d'e-mail. « ordered_7d » : destinataires ayant commandé dans les 7 jours suivant l'envoi. */
export interface EmailResults {
  days: number; subscribers: number; unsubscribed: number;
  kinds: { kind: string; category: "transactional" | "marketing"; sent: number; failed: number; not_sent: number; waiting: number; recipients: number; ordered_7d: number }[];
}
export interface CampaignDraft { subject: string; preheader: string; intro: string; include_promotions: boolean; product_refs: string[]; audience: Audience; cta_label: string; cta_path: string }
export interface Campaign { id: string; subject: string; preheader: string | null; intro: string; include_promotions: boolean; product_refs: string[]; audience: Audience; cta_label: string | null; cta_path: string | null; status: "draft" | "sent"; recipients: number | null; sent_at: string | null; created_at: string }
export type EmailStatus = "pending" | "sending" | "sent" | "failed" | "skipped" | "expired";
export interface OutboxEmail { id: string; kind: string; to_email: string; subject: string; status: EmailStatus; last_error: string | null; created_at: string; sent_at: string | null }

export interface Dashboard {
  by_status: Partial<Record<OrderStatus, number>>;
  today: { orders: number; total: number };
  last_30d: { placed_count: number; placed_total: number; confirmed_count: number; confirmed_total: number; delivered_count: number; delivered_total: number; refused_count: number; cancelled_count: number; returned_count: number };
  daily: { day: string; orders: number; total: number }[];
  top_products: { name: string; quantity: number; total: number }[];
  pending_reviews: number; open_stock_alerts: number; customers: number; newsletter: number;
}
export interface AdminVariant { id: string; sku: string; label: string; price_millimes: number; compare_at_price_millimes: number | null; availability: Availability; stock_qty: number; is_active: boolean; position: number }
export interface AdminProduct { id: string; ref: string; name: string; slug: string; status: "draft" | "published" | "archived"; is_vet: boolean; merch_rank: number | null; brands: { name: string } | null; categories: { path: string; name: string } | null; product_variants: AdminVariant[] }
export interface PromoCode { id: string; code: string; kind: "percent" | "fixed" | "free_shipping"; value: number; min_order_millimes: number; starts_at: string | null; ends_at: string | null; usage_limit: number | null; used_count: number; per_customer_limit: number | null; is_active: boolean; created_at: string }
export interface Customer { id: string; first_name: string | null; last_name: string | null; phone: string | null; email: string; created_at: string; marketing_email: boolean; orders_count: number; delivered_total: number; last_order_at: string | null; pets_count: number }
export interface AdminReview { id: string; rating: number; title: string | null; body: string | null; status: string; created_at: string; user_id: string; products: { name: string; slug: string } | null }
export interface ShippingRate { id: string; name: string; governorate_id: number | null; min_weight_g: number; max_weight_g: number | null; min_order_millimes: number; price_millimes: number; is_active: boolean; governorates: { name: string } | null }
export interface StockAlert { id: string; email: string | null; phone: string | null; user_id: string | null; created_at: string; notified_at: string | null; product_variants: { sku: string; label: string; products: { name: string } | null } | null }

/** « 119,999 » ou « 119.999 » -> 119999 millimes ; null si la saisie n'est pas un montant. */
export function parsePrice(input: string): number | null {
  const t = input.trim().replace(/\s/g, "").replace(/dt$/i, "").replace(",", ".");
  if (!/^\d+(\.\d{1,3})?$/.test(t)) return null;
  return Math.round(Number(t) * 1000);
}
export const priceInput = (millimes: number | null) => (millimes == null ? "" : (millimes / 1000).toFixed(3).replace(".", ","));
