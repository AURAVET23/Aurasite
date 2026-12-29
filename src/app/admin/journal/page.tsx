"use client";
import { useEffect, useState } from "react";
import { admin, type AuditEntry } from "@/lib/admin";
import { ORDER_STATUS, type OrderStatus } from "@/lib/backend/types";
import { formatPrice } from "@/lib/format";
import { STAFF_AVAILABILITY } from "@/lib/availability";
import { AdminError, AdminTitle } from "@/components/admin/AdminShell";

const FILTERS: [string | null, string][] = [[null, "Tout"], ["product_variants", "Prix et stock"], ["products", "Produits"], ["orders", "Commandes"], ["promo_codes", "Codes promo"], ["shipping_rates", "Livraison"], ["settings", "Réglages"], ["staff", "Équipe"]];
const ENTITY: Record<string, string> = { product_variants: "la variante", products: "le produit", orders: "la commande", promo_codes: "le code promo", shipping_rates: "le tarif de livraison", settings: "le réglage", staff: "l'accès de", variant_suppliers: "le lien fournisseur de", order_item_costs: "le coût de", bundles: "le lot" };
const VERB = { INSERT: "a créé", UPDATE: "a modifié", DELETE: "a supprimé" } as const;
const FIELD: Record<string, string> = {
  price_millimes: "Prix", compare_at_price_millimes: "Prix barré", availability: "Disponibilité", stock_qty: "Stock", is_active: "Actif", status: "État", merch_rank: "Mise en avant",
  shipping_millimes: "Frais de livraison", total_millimes: "Total", tracking_number: "Numéro de suivi", carrier: "Transporteur", notes: "Note", is_test: "Commande de test",
  confirmed_at: "Confirmée le", shipped_at: "Expédiée le", delivered_at: "Livrée le", cancelled_at: "Annulée le",
  role: "Rôle", value: "Valeur", code: "Code", kind: "Type", usage_limit: "Nombre d'utilisations", used_count: "Utilisations", min_order_millimes: "Minimum de commande",
  starts_at: "Début", ends_at: "Fin", name: "Nom", cost_millimes: "Prix d'achat", supplier_ref: "Référence fournisseur",
};
const SETTING: Record<string, string> = {
  "site.url": "adresse du site", "notifications.staff_email": "e-mail de l'équipe", "pickup.location": "lieu de retrait", "contact.phone": "téléphone", "contact.whatsapp": "WhatsApp", "contact.address": "adresse de la boutique",
  "shipping.free_threshold_millimes": "seuil de livraison offerte", "shipping.reference_note": "texte des tarifs de livraison",
  "supplier_stock.enabled": "relevé du stock fournisseur", "supplier_stock.batch_size": "articles relevés par passage", "supplier_stock.min_interval_seconds": "délai entre deux relevés", "supplier_catalog.enabled": "recherche des nouveautés du fournisseur",
};
/** Colonnes calculées par la base : sans intérêt pour l'équipe, elles suivent un autre changement déjà affiché. */
const HIDDEN = new Set(["unit_price_millimes", "decided_by", "id"]);
const when = (iso: string) => new Date(iso).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

function show(key: string, v: unknown): string {
  if (v == null || v === "") return "vide";
  if (typeof v === "boolean") return v ? "oui" : "non";
  if (typeof v === "number" && key.endsWith("_millimes")) return formatPrice(v);
  if (key === "availability" && typeof v === "string") return STAFF_AVAILABILITY[v as keyof typeof STAFF_AVAILABILITY] ?? v;
  if (key === "status" && typeof v === "string" && v in ORDER_STATUS) return ORDER_STATUS[v as OrderStatus].label;
  if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}T/.test(v)) return when(v);
  const s = typeof v === "object" ? JSON.stringify(v) : String(v);
  return s.length > 90 ? `${s.slice(0, 90)}…` : s;
}
/** Champs modifiés d'une ligne « UPDATE » : {colonne: {old, new}}. Les colonnes techniques inconnues gardent leur nom. */
function changes(e: AuditEntry): [string, string, string][] {
  if (e.action !== "UPDATE" || !e.diff) return [];
  return Object.entries(e.diff).filter(([k, v]) => !HIDDEN.has(k) && v && typeof v === "object" && "new" in (v as object))
    .map(([k, v]) => [FIELD[k] ?? k, show(k, (v as { old: unknown }).old), show(k, (v as { new: unknown }).new)] as [string, string, string]);
}

/** Qui a modifié quoi : prix, stocks, commandes, codes promo, réglages, accès de l'équipe. */
export default function AdminJournal() {
  const [entity, setEntity] = useState<string | null>(null);
  const [list, setList] = useState<AuditEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { setList(null); admin.auditLog(entity).then((l) => { setList(l); setError(null); }).catch((e) => setError(e.message)); }, [entity]);

  return (
    <>
      <AdminTitle title="Journal" />
      <p className="-mt-3 mb-5 max-w-3xl text-sm text-navy-600">Les 150 dernières modifications : qui a changé un prix, un stock, une commande, un code promo, un réglage ou un accès, avec la valeur d'avant et celle d'après. Le journal se remplit tout seul et ne se modifie pas.</p>
      <AdminError error={error} />
      <div className="scroll-row mb-4 !gap-2" role="tablist" aria-label="Filtrer par type">
        {FILTERS.map(([k, l]) => <button key={l} type="button" role="tab" aria-selected={entity === k} aria-current={entity === k ? "true" : undefined} className="chip shrink-0" onClick={() => setEntity(k)}>{l}</button>)}
      </div>
      {list == null ? (!error && <div className="h-40 animate-pulse rounded-[var(--radius-card)] bg-white" aria-busy="true" />) : list.length === 0 ? (
        <p className="rounded-[var(--radius-card)] bg-white p-8 text-center text-navy-600 shadow-[var(--shadow-card)]">Aucune modification enregistrée{entity ? " dans cette catégorie" : ""}.</p>
      ) : (
        <ol className="divide-y divide-line rounded-[var(--radius-card)] bg-white px-5 shadow-[var(--shadow-card)]">
          {list.map((e) => {
            const ch = changes(e);
            return (
              <li key={e.id} className="grid gap-x-4 gap-y-1 py-3.5 text-sm sm:grid-cols-[8.5rem_1fr]">
                <time className="text-xs text-navy-500 sm:pt-0.5" dateTime={e.created_at}>{when(e.created_at)}</time>
                <div className="min-w-0">
                  <p><span className="font-semibold">{e.actor_name ?? "Automatique"}</span>{e.actor_name && !e.actor_is_staff && <span className="badge badge-mute ml-1.5 align-middle">Client</span>} {VERB[e.action]} {ENTITY[e.entity] ?? e.entity} <span className="break-words font-semibold">{e.entity === "settings" ? SETTING[e.label ?? ""] ?? e.label : e.label ?? ""}</span></p>
                  {ch.length > 0 && (
                    <ul className="mt-1 space-y-0.5 text-navy-700">
                      {ch.slice(0, 8).map(([f, a, b]) => <li key={f} className="break-words"><span className="text-navy-500">{f} :</span> {a} <span aria-hidden>→</span><span className="sr-only"> devient </span> <span className="font-medium text-navy-900">{b}</span></li>)}
                      {ch.length > 8 && <li className="text-navy-500">et {ch.length - 8} autre{ch.length - 8 > 1 ? "s" : ""} champ{ch.length - 8 > 1 ? "s" : ""}</li>}
                    </ul>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </>
  );
}
