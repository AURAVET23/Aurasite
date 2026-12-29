"use client";
import { asset } from "@/lib/config";
import { useEffect, useMemo, useState } from "react";
import { ChevronDown, ExternalLink, Search } from "lucide-react";
import { admin, parsePrice, priceInput, type AdminProduct, type AdminVariant } from "@/lib/admin";
import { AVAILABILITY, type Availability } from "@/lib/availability";
import { formatPrice } from "@/lib/format";
import { AdminError, AdminTitle } from "@/components/admin/AdminShell";

const AVAIL_LABEL: Record<Availability, string> = {
  in_stock: "En stock (AURA)", consignment: "En stock (consignation)", supplier: "En stock (fournisseur)", on_order: "Disponible (stock non suivi)",
  unavailable: "Temporairement indisponible", out_of_stock: "En rupture", discontinued: "N'est plus commercialisé",
};
const STATUS_LABEL = { published: "En vente", draft: "Brouillon (masqué)", archived: "Archivé (masqué)" } as const;
const PAGE = 40;

export default function AdminProducts() {
  const [list, setList] = useState<AdminProduct[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<"all" | "promo" | "off" | "hidden" | "vet">("all");
  const [open, setOpen] = useState<string | null>(null);
  const [shown, setShown] = useState(PAGE);
  const load = () => admin.products().then(setList).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  const rows = useMemo(() => {
    if (!list) return [];
    const terms = norm(q).split(/\s+/).filter(Boolean);
    return list.filter((p) => {
      const hay = norm(`${p.ref} ${p.name} ${p.brands?.name ?? ""} ${p.product_variants.map((v) => v.sku + " " + v.label).join(" ")}`);
      if (!terms.every((t) => hay.includes(t))) return false;
      if (filter === "promo") return p.product_variants.some((v) => v.compare_at_price_millimes != null);
      if (filter === "off") return p.product_variants.some((v) => !AVAILABILITY[v.availability].orderable || !v.is_active);
      if (filter === "hidden") return p.status !== "published";
      if (filter === "vet") return p.is_vet;
      return true;
    });
  }, [list, q, filter]);

  return (
    <>
      <AdminTitle title="Produits et prix" />
      <p className="-mt-3 mb-5 max-w-3xl text-sm text-navy-600">Un prix, une promotion ou une disponibilité modifiés ici s'affichent sur la boutique en moins de deux minutes. Les noms, descriptions et photos viennent du fichier catalogue.</p>
      <AdminError error={error} />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <label className="relative w-full sm:w-80">
          <span className="sr-only">Rechercher un produit</span>
          <Search size={17} aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-navy-500" />
          <input className="field !min-h-10 !pl-10" placeholder="Nom, marque, référence ou SKU" value={q} onChange={(e) => { setQ(e.target.value); setShown(PAGE); }} />
        </label>
        {([["all", "Tous"], ["promo", "En promotion"], ["off", "Indisponibles"], ["hidden", "Masqués"], ["vet", "Gamme vétérinaire"]] as const).map(([k, l]) => (
          <button key={k} type="button" className="chip" aria-pressed={filter === k} onClick={() => { setFilter(k); setShown(PAGE); }}>{l}</button>
        ))}
        {list && <span className="ml-auto text-sm text-navy-600">{rows.length} produit{rows.length > 1 ? "s" : ""}</span>}
      </div>

      {list == null ? <div className="h-64 animate-pulse rounded-[var(--radius-card)] bg-white" aria-busy="true" /> : rows.length === 0 ? (
        <p className="rounded-[var(--radius-card)] bg-white p-8 text-center text-navy-600 shadow-[var(--shadow-card)]">Aucun produit ne correspond.</p>
      ) : (
        <ul className="space-y-2">
          {rows.slice(0, shown).map((p) => {
            const prices = p.product_variants.map((v) => v.price_millimes);
            const promo = p.product_variants.some((v) => v.compare_at_price_millimes != null);
            const isOpen = open === p.id;
            return (
              <li key={p.id} className="rounded-2xl bg-white shadow-[var(--shadow-card)]">
                <button type="button" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : p.id)} className="flex w-full items-center gap-3 p-4 text-left">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{p.name}</span>
                    <span className="text-xs text-navy-500">{p.ref} · {p.brands?.name} · {p.categories?.name} · {p.product_variants.length} variante{p.product_variants.length > 1 ? "s" : ""}</span>
                  </span>
                  {p.status !== "published" && <span className="badge badge-mute">{STATUS_LABEL[p.status]}</span>}
                  {promo && <span className="badge bg-coral-500 font-bold text-navy-950">Promo</span>}
                  <span className="hidden shrink-0 text-sm font-semibold tabular-nums sm:block">{Math.min(...prices) === Math.max(...prices) ? formatPrice(prices[0]) : `${formatPrice(Math.min(...prices))} – ${formatPrice(Math.max(...prices))}`}</span>
                  <ChevronDown size={18} aria-hidden className={`shrink-0 transition-transform ${isOpen ? "rotate-180" : ""}`} />
                </button>
                {isOpen && <ProductEditor product={p} onSaved={load} onError={setError} />}
              </li>
            );
          })}
        </ul>
      )}
      {rows.length > shown && <div className="mt-5 text-center"><button type="button" className="btn btn-outline" onClick={() => setShown((n) => n + PAGE)}>Afficher plus ({rows.length - shown} restants)</button></div>}
    </>
  );
}

function ProductEditor({ product, onSaved, onError }: { product: AdminProduct; onSaved: () => void; onError: (m: string | null) => void }) {
  const variants = [...product.product_variants].sort((a, b) => a.position - b.position);
  const [status, setStatus] = useState(product.status);
  return (
    <div className="border-t border-line p-4">
      <div className="mb-4 flex flex-wrap items-center gap-3 text-sm">
        <label className="flex items-center gap-2"><span className="font-semibold">Fiche :</span>
          <select className="field !min-h-9 !w-auto !py-1" value={status} onChange={async (e) => { const v = e.target.value as AdminProduct["status"]; setStatus(v); try { await admin.updateProduct(product.id, { status: v }); onError(null); onSaved(); } catch (err) { onError((err as Error).message); } }}>
            {Object.entries(STATUS_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </label>
        <a href={asset(`/p/${product.slug}/`)} target="_blank" rel="noopener" className="inline-flex items-center gap-1 font-semibold text-coral-700 underline underline-offset-2">Voir sur la boutique <ExternalLink size={14} aria-hidden /></a>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[44rem] text-sm">
          <thead><tr className="text-left text-xs font-semibold text-navy-500"><th className="pb-2 pr-3" scope="col">Variante</th><th className="pb-2 pr-3" scope="col">Prix de vente (DT)</th><th className="pb-2 pr-3" scope="col">Prix barré (DT)</th><th className="pb-2 pr-3" scope="col">Disponibilité</th><th className="pb-2 pr-3" scope="col">Stock</th><th className="pb-2" scope="col"><span className="sr-only">Enregistrer</span></th></tr></thead>
          <tbody>{variants.map((v) => <VariantRow key={v.id} v={v} onSaved={onSaved} onError={onError} />)}</tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-navy-500">Prix barré : l'ancien prix, à renseigner uniquement pour une vraie promotion (il doit être supérieur au prix de vente). Laissez vide hors promotion.</p>
    </div>
  );
}

function VariantRow({ v, onSaved, onError }: { v: AdminVariant; onSaved: () => void; onError: (m: string | null) => void }) {
  const [f, setF] = useState({ price: priceInput(v.price_millimes), compare: priceInput(v.compare_at_price_millimes), availability: v.availability, stock: String(v.stock_qty), active: v.is_active });
  const [state, setState] = useState<"idle" | "busy" | "saved">("idle");
  const dirty = f.price !== priceInput(v.price_millimes) || f.compare !== priceInput(v.compare_at_price_millimes) || f.availability !== v.availability || f.stock !== String(v.stock_qty) || f.active !== v.is_active;

  async function save() {
    const price = parsePrice(f.price);
    const compare = f.compare.trim() ? parsePrice(f.compare) : null;
    const stock = Number(f.stock);
    if (price == null || price <= 0) return onError(`${v.sku} : le prix de vente doit être un montant positif, par exemple 45,000.`);
    if (f.compare.trim() && (compare == null || compare <= price)) return onError(`${v.sku} : le prix barré doit être supérieur au prix de vente (${f.price}).`);
    if (!Number.isInteger(stock) || stock < 0) return onError(`${v.sku} : le stock doit être un nombre entier positif ou nul.`);
    setState("busy");
    try { await admin.updateVariant(v.id, { price_millimes: price, compare_at_price_millimes: compare, availability: f.availability, stock_qty: stock, is_active: f.active }); onError(null); setState("saved"); onSaved(); }
    catch (e) { onError((e as Error).message); setState("idle"); }
  }
  return (
    <tr className="border-t border-line align-middle">
      <td className="py-2 pr-3"><span className="font-medium">{v.label}</span><br /><span className="text-xs text-navy-500">{v.sku}</span>
        <label className="mt-1 flex items-center gap-1.5 text-xs text-navy-600"><input type="checkbox" checked={f.active} onChange={(e) => { setF({ ...f, active: e.target.checked }); setState("idle"); }} className="accent-navy-900" /> En vente</label></td>
      <td className="py-2 pr-3"><input aria-label={`Prix de vente ${v.sku}`} className="field !min-h-9 w-28 !py-1 tabular-nums" inputMode="decimal" value={f.price} onChange={(e) => { setF({ ...f, price: e.target.value }); setState("idle"); }} /></td>
      <td className="py-2 pr-3"><input aria-label={`Prix barré ${v.sku}`} className="field !min-h-9 w-28 !py-1 tabular-nums" inputMode="decimal" value={f.compare} placeholder="—" onChange={(e) => { setF({ ...f, compare: e.target.value }); setState("idle"); }} /></td>
      <td className="py-2 pr-3"><select aria-label={`Disponibilité ${v.sku}`} className="field !min-h-9 !py-1" value={f.availability} onChange={(e) => { setF({ ...f, availability: e.target.value as Availability }); setState("idle"); }}>{Object.entries(AVAIL_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></td>
      <td className="py-2 pr-3"><input aria-label={`Stock ${v.sku}`} className="field !min-h-9 w-20 !py-1 tabular-nums" inputMode="numeric" value={f.stock} onChange={(e) => { setF({ ...f, stock: e.target.value }); setState("idle"); }} /></td>
      <td className="py-2 text-right">{state === "saved" && !dirty ? <span className="text-xs font-semibold text-leaf-600" role="status">Enregistré</span> : <button type="button" className="btn btn-navy btn-sm" disabled={!dirty || state === "busy"} onClick={save}>Enregistrer</button>}</td>
    </tr>
  );
}
