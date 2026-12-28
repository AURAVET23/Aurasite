"use client";
import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { MessageCircle, Phone, Printer, RefreshCw, Search, X } from "lucide-react";
import { admin, NEXT_STATUS, STATUS_ACTION, parsePrice, priceInput, type AdminOrder, type AdminOrderRow } from "@/lib/admin";
import { ORDER_STATUS, type OrderStatus } from "@/lib/backend/types";
import { formatPrice, formatWeight } from "@/lib/format";
import { site } from "@/lib/config";
import { StatusBadge } from "@/components/account/OrderCard";
import { AdminError, AdminTitle } from "@/components/admin/AdminShell";

const TABS: { key: string; label: string; statuses: OrderStatus[] | null }[] = [
  { key: "a-traiter", label: "À confirmer", statuses: ["new", "pending_confirmation"] },
  { key: "en-cours", label: "En préparation", statuses: ["confirmed", "preparing", "awaiting_supplier", "ready_to_ship"] },
  { key: "expediees", label: "Expédiées", statuses: ["shipped"] },
  { key: "livrees", label: "Livrées", statuses: ["delivered"] },
  { key: "problemes", label: "Refusées, annulées, retours", statuses: ["refused", "cancelled", "returned"] },
  { key: "toutes", label: "Toutes", statuses: null },
];
const when = (iso: string) => new Date(iso).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const tel = (p: string) => p.replace(/^\+216/, "").replace(/(\d{2})(\d{3})(\d{3})/, "$1 $2 $3");

export default function AdminOrders() {
  const [tab, setTab] = useState(TABS[0]);
  const [search, setSearch] = useState("");
  const [rows, setRows] = useState<AdminOrderRow[] | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => admin.orders(search.trim() ? null : tab.statuses, search).then((r) => { setRows(r); setError(null); }).catch((e) => setError(e.message)), [tab, search]);
  useEffect(() => { setRows(null); const t = setTimeout(load, search ? 300 : 0); return () => clearTimeout(t); }, [load, search]);
  useEffect(() => { const t = setInterval(load, 45_000); return () => clearInterval(t); }, [load]);

  return (
    <>
      <AdminTitle title="Commandes">
        <button type="button" className="btn btn-outline btn-sm" onClick={load}><RefreshCw size={15} aria-hidden /> Actualiser</button>
      </AdminTitle>
      <AdminError error={error} />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="scroll-row !gap-2" role="tablist" aria-label="Filtrer par état">
          {TABS.map((t) => <button key={t.key} type="button" role="tab" aria-selected={tab.key === t.key} aria-current={tab.key === t.key ? "true" : undefined} className="chip" onClick={() => { setTab(t); setSearch(""); }}>{t.label}</button>)}
        </div>
        <label className="relative ml-auto w-full sm:w-72">
          <span className="sr-only">Rechercher une commande</span>
          <Search size={17} aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-navy-500" />
          <input className="field !min-h-10 !pl-10" placeholder="Numéro, téléphone ou nom" value={search} onChange={(e) => setSearch(e.target.value)} />
        </label>
      </div>

      {rows == null ? <div className="h-48 animate-pulse rounded-[var(--radius-card)] bg-white" aria-busy="true" /> : rows.length === 0 ? (
        <p className="rounded-[var(--radius-card)] bg-white p-8 text-center text-navy-600 shadow-[var(--shadow-card)]">{search ? "Aucune commande ne correspond à cette recherche." : "Aucune commande dans cet état."}</p>
      ) : (
        <div className="overflow-x-auto rounded-[var(--radius-card)] bg-white shadow-[var(--shadow-card)]">
          <table className="w-full min-w-[46rem] text-sm">
            <thead><tr className="border-b border-line text-left text-xs font-semibold text-navy-500"><th className="p-3 pl-5" scope="col">Commande</th><th className="p-3" scope="col">Client</th><th className="p-3" scope="col">Réception</th><th className="p-3 text-right" scope="col">Total</th><th className="p-3 pr-5" scope="col">État</th></tr></thead>
            <tbody>
              {rows.map((o) => (
                <tr key={o.id} className="cursor-pointer border-b border-line last:border-0 hover:bg-navy-50" onClick={() => setOpenId(o.id)}>
                  <td className="p-3 pl-5"><button type="button" className="font-display font-bold underline-offset-2 hover:underline" onClick={(e) => { e.stopPropagation(); setOpenId(o.id); }}>{o.number}</button>{o.is_test && <span className="badge badge-mute ml-2">Test</span>}{o.needs_review && (o.status === "new" || o.status === "pending_confirmation") && <span className="badge badge-wait ml-2" title="Commande reçue pendant un afflux inhabituel : aucun e-mail automatique n'a été envoyé. Appelez le client avant de la confirmer.">À vérifier</span>}<br /><span className="text-xs text-navy-500">{when(o.created_at)}</span></td>
                  <td className="p-3">{o.customer_first_name} {o.customer_last_name}<br /><span className="text-xs tabular-nums text-navy-500">{tel(o.phone)}</span></td>
                  <td className="p-3">{o.delivery_method === "pickup" ? "Retrait à la clinique" : <>Livraison<br /><span className="text-xs text-navy-500">{[o.city, o.governorates?.name].filter(Boolean).join(", ")}</span></>}</td>
                  <td className="p-3 text-right font-semibold tabular-nums">{formatPrice(o.total_millimes)}{o.delivery_method === "delivery" && o.shipping_millimes == null && <><br /><span className="text-xs font-medium text-amber-600">+ livraison à fixer</span></>}</td>
                  <td className="p-3 pr-5"><StatusBadge status={o.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {openId && <OrderPanel id={openId} onClose={() => setOpenId(null)} onChanged={load} />}
    </>
  );
}

function OrderPanel({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const [o, setO] = useState<AdminOrder | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [ship, setShip] = useState("");
  const [track, setTrack] = useState({ carrier: "", tracking_number: "" });
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => admin.order(id).then((x) => { setO(x); setShip(priceInput(x.shipping_millimes)); setTrack({ carrier: x.carrier ?? "", tracking_number: x.tracking_number ?? "" }); }).catch((e) => setError(e.message)), [id]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === "Escape" && onClose(); window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [onClose]);

  const run = async (fn: () => Promise<void>) => { setBusy(true); setError(null); try { await fn(); await load(); onChanged(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); } };
  const next = o ? NEXT_STATUS[o.status].filter((s) => !(o.delivery_method === "pickup" && s === "shipped")) : [];
  const danger = (s: OrderStatus) => s === "cancelled" || s === "refused" || s === "returned";
  const wa = o ? `https://wa.me/${o.phone.replace("+", "")}?text=${encodeURIComponent(`Bonjour ${o.customer_first_name}, ici AURA PET SHOP au sujet de votre commande ${o.number}.`)}` : "#";

  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="Détail de la commande">
      <button className="absolute inset-0 bg-navy-950/50" aria-label="Fermer" onClick={onClose} />
      <div className="absolute inset-y-0 right-0 flex w-full max-w-2xl flex-col overflow-y-auto bg-cream shadow-[var(--shadow-pop)]" style={{ animation: "drawer-in 0.25s var(--ease-out-soft)" }}>
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-line bg-cream px-5 py-4">
          <div><h2 className="font-display text-xl font-extrabold">{o ? `Commande ${o.number}` : "Chargement…"}</h2>{o && <p className="text-sm text-navy-600">{when(o.created_at)} · {o.delivery_method === "pickup" ? "Retrait à la clinique vétérinaire AURA" : "Livraison à domicile"}</p>}</div>
          <div className="flex items-center gap-1">
            {o && <button type="button" className="btn btn-outline btn-sm" onClick={() => window.print()}><Printer size={15} aria-hidden /> <span className="max-sm:sr-only">Bon de livraison</span></button>}
            <button type="button" className="grid h-10 w-10 place-items-center rounded-full hover:bg-navy-50" onClick={onClose} aria-label="Fermer"><X size={22} aria-hidden /></button>
          </div>
        </div>
        {!o ? <div className="p-5"><AdminError error={error} /></div> : (
          <div className="space-y-5 p-5">
            <AdminError error={error} />
            <section className="rounded-[var(--radius-card)] bg-white p-5 shadow-[var(--shadow-card)]" aria-labelledby="o-etat">
              <div className="flex flex-wrap items-center justify-between gap-3"><h3 id="o-etat" className="font-display font-bold">État</h3><StatusBadge status={o.status} /></div>
              <p className="mt-1 text-sm text-navy-600">{ORDER_STATUS[o.status].help}</p>
              {next.length > 0 ? (
                <>
                  <label className="field-label mt-4" htmlFor="o-note">Message au client <span className="font-normal text-navy-500">(facultatif)</span></label>
                  <input id="o-note" className="field" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ex. : Votre colis part demain matin." maxLength={200} aria-describedby="o-note-aide" />
                  <p id="o-note-aide" className="field-hint">Le client lit ce message dans son e-mail, dans son compte et sur sa page de suivi. N'y écrivez rien de réservé à l'équipe.</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {next.map((s) => (
                      <button key={s} type="button" disabled={busy} className={`btn btn-sm ${danger(s) ? "btn-outline !text-coral-700" : "btn-navy"}`}
                        onClick={() => { if (!danger(s) || confirm(`${STATUS_ACTION[s]} : confirmer pour la commande ${o.number} ?`)) run(async () => { await admin.setStatus(o.id, s, note); setNote(""); }); }}>
                        {STATUS_ACTION[s]}
                      </button>
                    ))}
                  </div>
                </>
              ) : <p className="mt-3 text-sm font-medium text-navy-700">Cette commande est dans un état final.</p>}
            </section>

            <section className="rounded-[var(--radius-card)] bg-white p-5 shadow-[var(--shadow-card)]" aria-labelledby="o-client">
              <h3 id="o-client" className="font-display font-bold">Client</h3>
              <p className="mt-2 text-[0.9375rem]">{o.customer_first_name} {o.customer_last_name}{o.user_id ? <span className="badge badge-soft ml-2">Compte client</span> : <span className="badge badge-mute ml-2">Sans compte</span>}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <a href={`tel:${o.phone}`} className="btn btn-primary btn-sm"><Phone size={15} aria-hidden /> {tel(o.phone)}</a>
                <a href={wa} target="_blank" rel="noopener" className="btn btn-outline btn-sm"><MessageCircle size={15} aria-hidden /> WhatsApp</a>
                {o.email && <a href={`mailto:${o.email}`} className="btn btn-ghost btn-sm">{o.email}</a>}
              </div>
              {o.delivery_method === "delivery" && <p className="mt-3 text-sm text-navy-700"><strong className="font-semibold">Adresse :</strong> {o.address}, {[o.postal_code, o.city, o.governorates?.name].filter(Boolean).join(" ")}</p>}
              {o.notes && <p className="mt-2 rounded-xl bg-amber-50 p-3 text-sm text-navy-800"><strong className="font-semibold">Message du client :</strong> {o.notes}</p>}
            </section>

            <section className="rounded-[var(--radius-card)] bg-white p-5 shadow-[var(--shadow-card)]" aria-labelledby="o-articles">
              <h3 id="o-articles" className="font-display font-bold">Articles</h3>
              <ul className="mt-3 divide-y divide-line text-sm">
                {[...o.order_items].sort((a, b) => a.position - b.position).map((i) => (
                  <li key={i.id} className="flex items-start justify-between gap-4 py-2.5">
                    <span><span className="font-medium">{i.quantity} × {i.name}</span>{i.variant_label && i.variant_label !== "Format unique" && <><br /><span className="text-navy-600">{i.variant_label}</span></>}<br /><span className="text-xs text-navy-500">{i.sku}</span></span>
                    <span className="shrink-0 font-semibold tabular-nums">{formatPrice(i.total_millimes)}</span>
                  </li>
                ))}
              </ul>
              <dl className="mt-3 space-y-1.5 border-t border-line pt-3 text-sm">
                <div className="flex justify-between"><dt className="text-navy-600">Sous-total</dt><dd className="tabular-nums">{formatPrice(o.subtotal_millimes)}</dd></div>
                {o.discount_millimes > 0 && <div className="flex justify-between"><dt className="text-navy-600">Remise {o.promo_code ? `(${o.promo_code})` : ""}</dt><dd className="tabular-nums text-leaf-600">− {formatPrice(o.discount_millimes)}</dd></div>}
                <div className="flex justify-between"><dt className="text-navy-600">{o.delivery_method === "pickup" ? "Retrait" : `Livraison${o.total_weight_g ? ` (${formatWeight(o.total_weight_g)})` : ""}`}</dt><dd className="tabular-nums">{o.delivery_method === "pickup" ? "Gratuit" : o.shipping_millimes == null ? "À fixer" : formatPrice(o.shipping_millimes)}</dd></div>
                <div className="flex justify-between pt-1 font-display text-base font-extrabold"><dt>À encaisser</dt><dd className="tabular-nums">{formatPrice(o.total_millimes)}</dd></div>
              </dl>
              {o.delivery_method === "delivery" && next.length > 0 && (
                <form className="mt-4 flex flex-wrap items-end gap-2 rounded-xl bg-sand p-3" onSubmit={(e) => { e.preventDefault(); const m = parsePrice(ship); if (m == null) return setError("Frais de livraison : saisissez un montant, par exemple 12,000."); run(() => admin.setShipping(o.id, m)); }}>
                  <div className="min-w-0 flex-1"><label className="field-label" htmlFor="o-ship">Frais de livraison confirmés avec le client (DT)</label><input id="o-ship" className="field" inputMode="decimal" value={ship} onChange={(e) => setShip(e.target.value)} placeholder="9,000" /></div>
                  <button type="submit" className="btn btn-navy" disabled={busy}>Enregistrer</button>
                </form>
              )}
            </section>

            {o.delivery_method === "delivery" && (
              <form className="rounded-[var(--radius-card)] bg-white p-5 shadow-[var(--shadow-card)]" onSubmit={(e) => { e.preventDefault(); run(() => admin.updateOrder(o.id, { carrier: track.carrier.trim() || null, tracking_number: track.tracking_number.trim() || null })); }}>
                <h3 className="font-display font-bold">Expédition</h3>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <div><label className="field-label" htmlFor="o-carrier">Transporteur</label><input id="o-carrier" className="field" value={track.carrier} onChange={(e) => setTrack({ ...track, carrier: e.target.value })} /></div>
                  <div><label className="field-label" htmlFor="o-track">Numéro de suivi</label><input id="o-track" className="field" value={track.tracking_number} onChange={(e) => setTrack({ ...track, tracking_number: e.target.value })} /></div>
                </div>
                <button type="submit" className="btn btn-outline btn-sm mt-3" disabled={busy}>Enregistrer l'expédition</button>
              </form>
            )}

            <section className="rounded-[var(--radius-card)] bg-white p-5 shadow-[var(--shadow-card)]" aria-labelledby="o-histo">
              <h3 id="o-histo" className="font-display font-bold">Historique</h3>
              <ol className="mt-3 space-y-2 text-sm">
                {[...o.order_status_history].sort((a, b) => a.created_at.localeCompare(b.created_at)).map((h, i) => (
                  <li key={i} className="flex gap-3"><span className="w-28 shrink-0 text-xs text-navy-500">{when(h.created_at)}</span><span><span className="font-medium">{ORDER_STATUS[h.status].label}</span>{h.note && <span className="text-navy-600"> — {h.note}</span>}</span></li>
                ))}
              </ol>
              <label className="mt-4 flex cursor-pointer items-center gap-3 border-t border-line pt-4 text-sm">
                <input type="checkbox" checked={o.is_test} disabled={busy} onChange={(e) => run(() => admin.updateOrder(o.id, { is_test: e.target.checked }))} className="h-[1.125rem] w-[1.125rem] accent-navy-900" />
                Commande de test (exclue des chiffres du tableau de bord)
              </label>
            </section>
          </div>
        )}
      </div>
      {o && createPortal(<DeliverySlip o={o} />, document.body)}
    </div>
  );
}

/** Bon de livraison : invisible à l'écran, seul élément imprimé (voir « print-slip » dans globals.css).
 *  À glisser dans le colis ou à remettre au livreur : ce qu'il contient, à qui, et le montant à encaisser. */
function DeliverySlip({ o }: { o: AdminOrder }) {
  const pickup = o.delivery_method === "pickup";
  return (
    <div className="print-slip" aria-hidden>
      <header>
        <div><p className="slip-brand">{site.name}</p>{site.address && <p>{site.address.charAt(0).toUpperCase() + site.address.slice(1)}</p>}{site.phone && <p>{site.phone}</p>}</div>
        <div className="slip-right"><p className="slip-title">Bon de livraison</p><p>Commande <strong>{o.number}</strong></p><p>{new Date(o.created_at).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })}</p></div>
      </header>
      <section className="slip-cols">
        <div>
          <h2>Client</h2>
          <p><strong>{o.customer_first_name} {o.customer_last_name}</strong></p>
          <p>{tel(o.phone)}</p>
        </div>
        <div>
          <h2>{pickup ? "Retrait" : "Adresse de livraison"}</h2>
          {pickup ? <p>Retrait à la clinique vétérinaire AURA{site.address ? ` : ${site.address}` : ""}</p> : <><p>{o.address}</p><p>{[o.postal_code, o.city].filter(Boolean).join(" ")}</p><p>{o.governorates?.name}</p></>}
          {o.carrier && <p>Transporteur : {o.carrier}{o.tracking_number ? ` · ${o.tracking_number}` : ""}</p>}
        </div>
      </section>
      {o.notes && <p className="slip-note"><strong>Message du client :</strong> {o.notes}</p>}
      <table>
        <thead><tr><th>Qté</th><th>Article</th><th>Réf.</th><th className="slip-num">Prix</th><th className="slip-num">Total</th></tr></thead>
        <tbody>
          {[...o.order_items].sort((a, b) => a.position - b.position).map((i) => (
            <tr key={i.id}><td>{i.quantity}</td><td>{i.name}{i.variant_label && i.variant_label !== "Format unique" ? ` – ${i.variant_label}` : ""}</td><td>{i.sku}</td><td className="slip-num">{formatPrice(i.unit_price_millimes)}</td><td className="slip-num">{formatPrice(i.total_millimes)}</td></tr>
          ))}
        </tbody>
      </table>
      <dl>
        <div><dt>Sous-total</dt><dd>{formatPrice(o.subtotal_millimes)}</dd></div>
        {o.discount_millimes > 0 && <div><dt>Remise{o.promo_code ? ` (${o.promo_code})` : ""}</dt><dd>− {formatPrice(o.discount_millimes)}</dd></div>}
        <div><dt>{pickup ? "Retrait" : "Livraison"}</dt><dd>{pickup ? "Gratuit" : o.shipping_millimes == null ? "À confirmer" : formatPrice(o.shipping_millimes)}</dd></div>
        <div className="slip-total"><dt>À encaisser{!pickup && o.shipping_millimes == null ? " (hors livraison)" : ""}</dt><dd>{formatPrice(o.total_millimes)}</dd></div>
      </dl>
      <p className="slip-foot">Paiement en espèces à la {pickup ? "remise" : "livraison"}. Merci de votre confiance.</p>
    </div>
  );
}
