"use client";
/** Accès aux données de l'administration. Toutes les requêtes passent par la session de l'utilisateur :
 *  c'est la base (RLS + fonctions) qui vérifie qu'il fait partie de l'équipe. */
import { getSupabase } from "./supabase";
import type { Availability } from "./availability";
import type { OrderStatus } from "./backend/types";
import { formatPrice, normalizeTnPhone } from "./format";

const db = () => { const c = getSupabase(); if (!c) throw new Error("Base non reliée."); return c; };
const ok = <T,>(r: { data: T | null; status?: number; error: { message: string; code?: string; details?: string | null } | null }): T => {
  if (r.error) throw new Error(r.status === 0 ? "Connexion impossible : vérifiez votre accès à internet, puis réessayez." : r.error.code === "P0001" ? r.error.message : r.error.code === "42501" ? "Action réservée à l'équipe." : `Erreur de la base : ${r.error.message}`);
  return r.data as T;
};
/** Une modification que la base ne permet pas ne touche aucune ligne et ne signale rien : sans ce contrôle, la page dirait « Enregistré ». */
const NOTHING = "Rien n'a été enregistré : cette ligne n'existe plus, ou votre accès a changé. Rechargez la page.";
const saved = (r: Parameters<typeof ok>[0]) => { if (!(ok(r) as unknown[]).length) throw new Error(NOTHING); };

/** Enregistre `patch` seulement si la ligne porte encore les valeurs vues à l'écran (`seen`) : le relevé du stock et les collègues
 *  modifient les mêmes lignes. Rend null si c'est fait, sinon ces champs tels qu'ils sont maintenant dans la base. */
async function saveIfUnchanged<T extends object>(table: string, id: string, patch: T, seen: T): Promise<T | null> {
  const before = Object.entries(seen).filter(([k]) => k in patch);
  let q = db().from(table).update(patch).eq("id", id);
  for (const [k, v] of before) q = v == null ? q.is(k, null) : q.eq(k, v);
  if ((ok(await q.select("id")) as unknown[]).length) return null;
  const now = ok(await db().from(table).select(before.map(([k]) => k).join(",")).eq("id", id).maybeSingle()) as unknown as Record<string, unknown> | null;
  if (!now || before.every(([k, v]) => now[k] === v)) throw new Error(NOTHING);
  return now as T;
}

/** Mots d'une recherche, à trouver dans n'importe quel ordre, sans les signes que la base interprète. */
const words = (search: string) => search.replace(/[%*"\\]/g, " ").split(/\s+/).filter(Boolean);
/** La base ne rend jamais plus de lignes d'un coup : au-delà, il faut préciser la recherche. */
export const MAX_ROWS = 1000;
export interface Page<T> { rows: T[]; total: number }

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
/** Étapes que la base accepte pour cette commande : un retrait ne s'expédie pas, une livraison s'expédie avant d'être livrée. */
export const nextStatuses = (o: Pick<AdminOrder, "status" | "delivery_method">) =>
  NEXT_STATUS[o.status].filter((s) => !(o.delivery_method === "pickup" ? s === "shipped" : o.status === "ready_to_ship" && s === "delivered"));
export const STATUS_ACTION: Record<OrderStatus, string> = {
  new: "Nouvelle", pending_confirmation: "J'appelle le client", confirmed: "Le client a confirmé", preparing: "Je prépare la commande",
  awaiting_supplier: "J'attends le fournisseur", ready_to_ship: "La commande est prête", shipped: "Remise au transporteur",
  delivered: "Livrée / remise au client", refused: "Refusée par le client", cancelled: "Annuler la commande", returned: "Colis retourné",
};

export interface AdminOrderRow {
  id: string; number: string; created_at: string; status: OrderStatus; delivery_method: "delivery" | "pickup";
  customer_first_name: string; customer_last_name: string; phone: string; city: string | null;
  total_millimes: number; shipping_millimes: number | null; is_test: boolean; needs_review?: boolean; governorates: { name: string } | null;
}
export interface AdminOrder extends AdminOrderRow {
  email: string | null; address: string | null; postal_code: string | null; notes: string | null; user_id: string | null;
  subtotal_millimes: number; discount_millimes: number; promo_code: string | null; total_weight_g: number | null;
  tracking_number: string | null; carrier: string | null; payment_method: string;
  order_items: { id: string; variant_id: string | null; sku: string; name: string; variant_label: string | null; quantity: number; unit_price_millimes: number; total_millimes: number; position: number }[];
  order_status_history: { status: OrderStatus; note: string | null; created_at: string }[];
}
const ROW = "id,number,created_at,status,delivery_method,customer_first_name,customer_last_name,phone,city,total_millimes,shipping_millimes,is_test,needs_review,governorates(name)";

/** État du relevé automatique du stock fournisseur (RPC admin_supplier_stock). Ni nom ni adresse de fournisseur. */
export interface SupplierStock {
  enabled: boolean; ready: boolean; followed: number; not_followed: number; available: number; out: number; never_read: number;
  oldest_read: string | null; last_read: string | null; changes_24h: { available: number; out: number }; suspect_24h: number;
  last_suspect: { at: string; note: string | null } | null;
  last_run: { at: string; status: "claimed" | "applied" | "suspect"; claimed: number; read_ok: number; read_failed: number; note: string | null } | null;
  failing: { sku: string; name: string; label: string; error: string | null; fails: number }[]; failing_count: number;
  batch: number; interval_seconds: number; requests_24h: number;
}

/** Article vu chez le fournisseur et absent de la boutique (table privée : elle porte le prix d'achat). */
export interface SupplierCandidate {
  id: string; name: string; ean: string | null; price_millimes: number | null; cost_millimes: number | null; stock_qty: number | null;
  image_url: string | null; supplier_url: string; status: CandidateStatus; first_seen_at: string; last_seen_at: string;
}
export type CandidateStatus = "new" | "wanted" | "ignored" | "added";
export interface SupplierCatalog { enabled: boolean; counts: Partial<Record<CandidateStatus, number>>; last_full_scan: string | null; scanning_page: number | null; note: string | null }

export interface SupplierStockRow {
  id: string; stock_seen_qty: number; stock_checked_at: string; supplier_url: string | null;
  product_variants: { sku: string; label: string; availability: string; products: { name: string } };
}

export const admin = {
  /** Rôle du compte connecté dans l'équipe ; null s'il n'en fait pas partie (ou si son accès est suspendu). */
  async myRole(userId: string): Promise<StaffRole | null> {
    const rows = ok(await db().from("staff").select("role,is_active").eq("user_id", userId)) as { role: StaffRole; is_active: boolean }[];
    return rows[0]?.is_active ? rows[0].role : null;
  },
  async dashboard() { return ok(await db().rpc("admin_dashboard")) as Dashboard; },

  async orders(statuses: OrderStatus[] | null, search: string, limit: number): Promise<Page<AdminOrderRow>> {
    let q = db().from("orders").select(ROW, { count: "exact" }).order("created_at", { ascending: false }).limit(limit);
    if (statuses) q = q.in("status", statuses);
    const phone = /^[\d\s+.-]+$/.test(search) ? normalizeTnPhone(search) : null;   // tapé avec des espaces, un numéro reste un seul mot
    for (const w of phone ? [phone] : words(search)) q = q.or(["number", "phone", "customer_last_name", "customer_first_name"].map((c) => `${c}.ilike."%${w}%"`).join(","));
    const r = await q;
    return { rows: ok(r) as unknown as AdminOrderRow[], total: r.count ?? 0 };
  },
  async order(id: string): Promise<AdminOrder> {
    return ok(await db().from("orders").select(`${ROW},email,address,postal_code,notes,user_id,subtotal_millimes,discount_millimes,promo_code,total_weight_g,tracking_number,carrier,payment_method,order_items(id,variant_id,sku,name,variant_label,quantity,unit_price_millimes,total_millimes,position),order_status_history(status,note,created_at)`).eq("id", id).single()) as unknown as AdminOrder;
  },
  async setStatus(id: string, status: OrderStatus, note: string) { ok(await db().rpc("set_order_status", { p_order_id: id, p_status: status, p_note: note.trim() || null })); },
  /** Disponibilité actuelle des articles d'une commande : la base les relit chez le fournisseur peu après chaque commande. */
  async orderStock(variantIds: string[]): Promise<Map<string, { availability: Availability; max_order_qty: number | null }>> {
    const rows = ok(await db().from("product_variants").select("id,availability,max_order_qty").in("id", variantIds)) as { id: string; availability: Availability; max_order_qty: number | null }[];
    return new Map(rows.map((r) => [r.id, r]));
  },
  async setShipping(id: string, millimes: number) { ok(await db().rpc("set_order_shipping", { p_order_id: id, p_shipping_millimes: millimes })); },
  async updateOrder(id: string, patch: Partial<Pick<AdminOrder, "tracking_number" | "carrier">>) { saved(await db().from("orders").update(patch).eq("id", id).select("id")); },
  /** Administrateur seulement : une commande « de test » sort des chiffres et n'envoie aucun e-mail au client. */
  async setTest(id: string, isTest: boolean) { ok(await db().rpc("set_order_test", { p_order_id: id, p_is_test: isTest })); },

  async products(): Promise<AdminProduct[]> {
    return ok(await db().from("products").select("id,ref,name,slug,status,is_vet,merch_rank,brands(name),categories(path,name),product_variants(id,sku,label,price_millimes,compare_at_price_millimes,availability,stock_qty,is_active,position)").order("ref")) as unknown as AdminProduct[];
  },
  updateVariant: (id: string, patch: VariantPatch, seen: VariantPatch) => saveIfUnchanged("product_variants", id, patch, seen),
  async updateProduct(id: string, patch: Partial<Pick<AdminProduct, "status" | "merch_rank">>) { saved(await db().from("products").update(patch).eq("id", id).select("id")); },

  async promoCodes(): Promise<PromoCode[]> { return ok(await db().from("promo_codes").select("*").order("created_at", { ascending: false })) as PromoCode[]; },
  async savePromo(p: Partial<PromoCode> & { code: string; kind: PromoCode["kind"] }) {
    const row = { code: p.code.trim().toUpperCase(), kind: p.kind, value: p.value ?? 0, min_order_millimes: p.min_order_millimes ?? 0, starts_at: p.starts_at || null, ends_at: p.ends_at || null, usage_limit: p.usage_limit ?? null, per_customer_limit: p.per_customer_limit ?? null, is_active: p.is_active ?? true };
    saved(p.id ? await db().from("promo_codes").update(row).eq("id", p.id).select("id") : await db().from("promo_codes").insert(row).select("id"));
  },
  async deletePromo(id: string) {
    const rows = ok(await db().from("promo_codes").delete().eq("id", id).select("id")) as { id: string }[];
    if (!rows.length) throw new Error("Seul un administrateur peut supprimer un code promo. Vous pouvez le désactiver.");
  },

  async customers(search: string, limit: number): Promise<Page<Customer>> {
    const rows = ok(await db().rpc("admin_customers", { p_search: search.trim() || null, p_limit: limit })) as (Customer & { total_count: number })[];
    return { rows, total: rows[0]?.total_count ?? 0 };
  },

  async reviews(status: "pending" | "approved" | "rejected", limit: number): Promise<Page<AdminReview>> {
    const r = await db().from("reviews").select("id,rating,title,body,status,created_at,user_id,products(name,slug)", { count: "exact" }).eq("status", status).order("created_at", { ascending: false }).limit(limit);
    return { rows: ok(r) as unknown as AdminReview[], total: r.count ?? 0 };
  },
  async moderate(id: string, status: "approved" | "rejected") { saved(await db().from("reviews").update({ status }).eq("id", id).select("id")); },

  async settings(): Promise<Record<string, unknown>> {
    const rows = ok(await db().from("settings").select("key,value")) as { key: string; value: unknown }[];
    return Object.fromEntries(rows.map((r) => [r.key, r.value]));
  },
  async supplierStock() { return ok(await db().rpc("admin_supplier_stock")) as SupplierStock; },
  async supplierCatalog() { return ok(await db().rpc("admin_supplier_catalog")) as SupplierCatalog; },
  async supplierCandidates(status: CandidateStatus, search: string): Promise<SupplierCandidate[]> {
    let q = db().from("supplier_candidates").select("id,name,ean,price_millimes,cost_millimes,stock_qty,image_url,supplier_url,status,first_seen_at,last_seen_at")
      .eq("status", status).order("first_seen_at", { ascending: false }).order("supplier_product_id", { ascending: false }).limit(100);
    for (const w of words(search)) q = q.ilike("name", `%${w}%`);
    return ok(await q) as unknown as SupplierCandidate[];
  },
  async decideCandidate(id: string, status: "new" | "wanted" | "ignored") { ok(await db().rpc("admin_decide_candidate", { p_id: id, p_status: status })); },
  /** Stock relevé chez le fournisseur, article par article (50 au plus : la recherche affine). */
  async supplierStockList(search: string, only: "all" | "in" | "out"): Promise<SupplierStockRow[]> {
    let q = db().from("variant_suppliers")
      .select("id,stock_seen_qty,stock_checked_at,supplier_url,product_variants!inner(sku,label,availability,products!inner(name))")
      .not("stock_checked_at", "is", null).order("stock_checked_at", { ascending: false }).limit(50);
    if (only === "in") q = q.gt("stock_seen_qty", 0);
    if (only === "out") q = q.eq("stock_seen_qty", 0);
    const s = search.trim().replace(/[%,()]/g, "");
    if (/^AURA-/i.test(s)) q = q.ilike("product_variants.sku", `${s}%`);
    else for (const word of s.split(/\s+/).filter(Boolean)) q = q.ilike("product_variants.products.name", `%${word}%`);
    return ok(await q) as unknown as SupplierStockRow[];
  },
  async setSetting(key: string, value: unknown) { ok(await db().rpc("set_setting", { p_key: key, p_value: value ?? null })); },
  async shippingRates(): Promise<ShippingRate[]> { return ok(await db().from("shipping_rates").select("id,name,governorate_id,min_weight_g,max_weight_g,min_order_millimes,price_millimes,is_active,governorates(name)").order("min_weight_g")) as unknown as ShippingRate[]; },
  async addRate(r: Pick<ShippingRate, "name" | "governorate_id" | "min_weight_g" | "max_weight_g" | "price_millimes">) { ok(await db().from("shipping_rates").insert({ ...r, name: r.name.trim() }).select("id")); },
  updateRate: (id: string, patch: RatePatch, seen: RatePatch) => saveIfUnchanged("shipping_rates", id, patch, seen),
  async deleteRate(id: string) { saved(await db().from("shipping_rates").delete().eq("id", id).select("id")); },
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
    if (!rows.length) throw new Error("Cette campagne a déjà été envoyée : elle ne peut plus être modifiée.");
    return rows[0].id;
  },
  async deleteCampaign(id: string) { saved(await db().from("email_campaigns").delete().eq("id", id).select("id")); },
  /** Personnes du public choisi qui peuvent recevoir l'e-mail maintenant, et celles qui en ont déjà reçu un depuis moins de 24 h. */
  async campaignAudience(audience: Campaign["audience"]): Promise<{ reachable: number; waiting: number }> { return ok(await db().rpc("campaign_audience_detail", { p_audience: audience })) as { reachable: number; waiting: number }; },
  async sendCampaignTest(id: string): Promise<string> { return ok(await db().rpc("send_campaign_test", { p_id: id })) as string; },
  async sendCampaign(id: string): Promise<number> { return ok(await db().rpc("send_campaign", { p_id: id })) as number; },
  async messages(status: ContactMessage["status"], limit: number): Promise<Page<ContactMessage>> {
    const r = await db().from("contact_messages").select("id,created_at,name,phone,email,topic,order_number,message,status,staff_note,handled_at", { count: "exact" }).eq("status", status).order("created_at", { ascending: false }).limit(limit);
    return { rows: ok(r) as ContactMessage[], total: r.count ?? 0 };
  },
  /** Commandes reçues qui attendent d'être prises en charge (hors commandes d'essai) : leur nombre et l'heure de la dernière. */
  async newOrders(): Promise<{ count: number; last: string }> {
    const r = await db().from("orders").select("created_at", { count: "exact" }).eq("status", "new").eq("is_test", false).order("created_at", { ascending: false }).limit(1);
    return { last: (ok(r) as { created_at: string }[])[0]?.created_at ?? "", count: r.count ?? 0 };
  },
  async newMessages(): Promise<number> {
    const { count, error } = await db().from("contact_messages").select("id", { count: "exact", head: true }).eq("status", "new");
    if (error) throw new Error(error.message);
    return count ?? 0;
  },
  async updateMessage(id: string, patch: { status?: ContactMessage["status"]; staff_note?: string | null }) {
    saved(await db().from("contact_messages").update({ ...patch, ...(patch.status && patch.status !== "new" ? { handled_at: new Date().toISOString() } : {}) }).eq("id", id).select("id"));
  },
  /** Articles des commandes confirmées, en préparation ou en attente du fournisseur (commandes de test exclues). */
  async toPrepare(): Promise<PrepOrder[]> {
    const orders = ok(await db().from("orders").select("id,number,status,delivery_method,created_at,customer_first_name,customer_last_name,order_items(sku,name,variant_label,quantity,variant_id)")
      .in("status", ["confirmed", "preparing", "awaiting_supplier"]).eq("is_test", false).order("created_at").limit(300)) as unknown as (Omit<PrepOrder, "order_items"> & { order_items: Omit<PrepItem, "supplier" | "supplier_ref" | "availability" | "stock_qty">[] })[];
    const ids = [...new Set(orders.flatMap((o) => o.order_items.map((i) => i.variant_id)).filter((x): x is string => !!x))];
    const links = new Map<string, { supplier: string | null; ref: string | null }>();
    const stock = new Map<string, { availability: Availability; stock_qty: number }>();
    for (let i = 0; i < ids.length; i += 80) {
      const part = ids.slice(i, i + 80);
      const [ls, vs] = await Promise.all([
        db().rpc("prep_suppliers", { p_variant_ids: part }),
        db().from("product_variants").select("id,availability,stock_qty").in("id", part),
      ]);
      for (const l of (ok(ls) as { variant_id: string; supplier_ref: string | null; supplier: string | null }[])) if (!links.has(l.variant_id)) links.set(l.variant_id, { supplier: l.supplier, ref: l.supplier_ref });
      for (const v of (ok(vs) as { id: string; availability: Availability; stock_qty: number }[])) stock.set(v.id, { availability: v.availability, stock_qty: v.stock_qty });
    }
    return orders.map((o) => ({ ...o, order_items: o.order_items.map((i) => ({ ...i, supplier: (i.variant_id && links.get(i.variant_id)?.supplier) || null, supplier_ref: (i.variant_id && links.get(i.variant_id)?.ref) || null, availability: (i.variant_id && stock.get(i.variant_id)?.availability) || null, stock_qty: i.variant_id ? stock.get(i.variant_id)?.stock_qty ?? null : null })) }));
  },

  async isAdmin(): Promise<boolean> { const { data } = await db().rpc("is_admin"); return data === true; },
  async staff(): Promise<StaffMember[]> { return ok(await db().rpc("admin_staff_list")) as StaffMember[]; },
  async saveStaff(email: string, role: StaffRole, isActive = true) { ok(await db().rpc("admin_staff_save", { p_email: email, p_role: role, p_is_active: isActive })); },
  async removeStaff(userId: string) { ok(await db().rpc("admin_staff_remove", { p_user_id: userId })); },

  async searchInsights(days = 30): Promise<SearchInsights> { return ok(await db().rpc("admin_search_insights", { p_days: days })) as SearchInsights; },
  async auditLog(entity: string | null): Promise<AuditEntry[]> { return ok(await db().rpc("admin_audit_log", { p_limit: 150, p_entity: entity })) as AuditEntry[]; },

  /** Demandes « prévenez-moi » en attente, articles disponibles d'abord. `phone` : sans compte ni e-mail, à rappeler ; les autres sont prévenues par la base. */
  async stockAlerts(phone: boolean, limit: number): Promise<Page<StockAlert>> {
    const q = db().from("stock_alerts").select("id,email,phone,user_id,created_at,product_variants(sku,label,availability,is_active,products(name,status))", { count: "exact" }).is("notified_at", null)
      .order("product_variants(availability)").order("created_at").limit(limit);
    const r = await (phone ? q.is("user_id", null).is("email", null) : q.or("user_id.not.is.null,email.not.is.null"));
    return { rows: ok(r) as unknown as StockAlert[], total: r.count ?? 0 };
  },
  async closeStockAlert(id: string) { saved(await db().from("stock_alerts").update({ notified_at: new Date().toISOString() }).eq("id", id).select("id")); },
};

export interface ContactMessage { id: string; created_at: string; name: string; phone: string | null; email: string | null; topic: "question" | "commande" | "produit" | "autre"; order_number: string | null; message: string; status: "new" | "answered" | "archived"; staff_note: string | null; handled_at: string | null }
export interface PrepItem { sku: string; name: string; variant_label: string | null; quantity: number; variant_id: string | null; supplier: string | null; supplier_ref: string | null; availability: Availability | null; stock_qty: number | null }
export interface PrepOrder { id: string; number: string; status: "confirmed" | "preparing" | "awaiting_supplier"; delivery_method: "delivery" | "pickup"; created_at: string; customer_first_name: string; customer_last_name: string; order_items: PrepItem[] }
export type StaffRole = "admin" | "manager" | "support";
export interface StaffMember { user_id: string; email: string; first_name: string | null; last_name: string | null; role: StaffRole; is_active: boolean; created_at: string; is_me: boolean }
export interface SearchInsights { days: number; total: number; distinct: number; top: { query: string; count: number; results: number | null; last_at: string }[]; empty: { query: string; count: number; last_at: string }[] }
export interface AuditEntry { id: string; created_at: string; actor_name: string | null; actor_is_staff: boolean; action: "INSERT" | "UPDATE" | "DELETE"; entity: string; entity_id: string | null; label: string | null; diff: Record<string, unknown> | null }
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
export type VariantPatch = Partial<Pick<AdminVariant, "price_millimes" | "compare_at_price_millimes" | "availability" | "stock_qty" | "is_active">>;
export interface AdminVariant { id: string; sku: string; label: string; price_millimes: number; compare_at_price_millimes: number | null; availability: Availability; stock_qty: number; is_active: boolean; position: number }
export interface AdminProduct { id: string; ref: string; name: string; slug: string; status: "draft" | "published" | "archived"; is_vet: boolean; merch_rank: number | null; brands: { name: string } | null; categories: { path: string; name: string } | null; product_variants: AdminVariant[] }
export interface PromoCode { id: string; code: string; kind: "percent" | "fixed" | "free_shipping"; value: number; min_order_millimes: number; starts_at: string | null; ends_at: string | null; usage_limit: number | null; used_count: number; per_customer_limit: number | null; is_active: boolean; created_at: string }
export interface Customer { id: string; first_name: string | null; last_name: string | null; phone: string | null; email: string; created_at: string; marketing_email: boolean; orders_count: number; delivered_total: number; last_order_at: string | null; pets_count: number }
export interface AdminReview { id: string; rating: number; title: string | null; body: string | null; status: string; created_at: string; user_id: string; products: { name: string; slug: string } | null }
export type RatePatch = Partial<Pick<ShippingRate, "price_millimes" | "is_active">>;
export interface ShippingRate { id: string; name: string; governorate_id: number | null; min_weight_g: number; max_weight_g: number | null; min_order_millimes: number; price_millimes: number; is_active: boolean; governorates: { name: string } | null }
export interface StockAlert { id: string; email: string | null; phone: string | null; user_id: string | null; created_at: string; product_variants: { sku: string; label: string; availability: Availability; is_active: boolean; products: { name: string; status: string } | null } | null }

/** « 119,999 » ou « 119.999 » -> 119999 millimes ; null si la saisie n'est pas un montant. */
export function parsePrice(input: string): number | null {
  const t = input.trim().replace(/\s/g, "").replace(/dt$/i, "").replace(",", ".");
  if (!/^\d+(\.\d{1,3})?$/.test(t)) return null;
  return Math.round(Number(t) * 1000);
}
/** Montant improbable (virgule oubliée, zéro de trop) : demande avant d'enregistrer, en proposant la valeur probable, c'est-à-dire
 *  les mêmes chiffres ramenés près du montant habituel. Rend le montant à enregistrer, ou null si la personne préfère corriger. */
export function confirmAmount(what: string, typed: number, usual: number): number | null {
  const likely = Math.round(typed / 10 ** Math.max(-3, Math.min(3, Math.round(Math.log10(typed / usual)))));
  if (likely !== typed && confirm(`${what} : vous avez saisi ${formatPrice(typed)}. Vouliez-vous dire ${formatPrice(likely)} ?`)) return likely;
  return confirm(`${what} : enregistrer ${formatPrice(typed)} ?`) ? typed : null;
}
export const priceInput = (millimes: number | null) => (millimes == null ? "" : (millimes / 1000).toFixed(3).replace(".", ","));
