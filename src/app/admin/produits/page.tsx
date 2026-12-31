"use client";
import { asset } from "@/lib/config";
import { useMemo, useState } from "react";
import { ChevronDown, ExternalLink, Search } from "lucide-react";
import { admin, confirmAmount, parsePrice, priceInput, type AdminProduct, type AdminVariant, type VariantPatch } from "@/lib/admin";
import { AVAILABILITY, STAFF_AVAILABILITY, type Availability } from "@/lib/availability";
import { formatPrice } from "@/lib/format";
import { AdminError, AdminTitle } from "@/components/admin/AdminShell";
import { useAnswer } from "@/components/admin/useAnswer";

const STATUS_LABEL = { published: "En vente", draft: "Brouillon (masqué)", archived: "Archivé (masqué)" } as const;
const PAGE = 40;

export default function AdminProducts() {
  const { data: list, error: unread, reload } = useAnswer("produits", admin.products);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<"all" | "promo" | "off" | "hidden" | "vet">("all");
  const [open, setOpen] = useState<string | null>(null);
  const [shown, setShown] = useState(PAGE);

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
      <AdminError error={error ?? unread} />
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

      {list == null ? (!unread && <div className="h-64 animate-pulse rounded-[var(--radius-card)] bg-white" aria-busy="true" />) : rows.length === 0 ? (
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
                    <span className="block font-medium leading-snug">{p.name}</span>
                    <span className="text-xs text-navy-500">{p.ref} · {p.brands?.name} · {p.categories?.name} · {p.product_variants.length} variante{p.product_variants.length > 1 ? "s" : ""}</span>
                  </span>
                  {p.status !== "published" && <span className="badge badge-mute">{STATUS_LABEL[p.status]}</span>}
                  {promo && <span className="badge bg-coral-500 font-bold text-navy-950">Promo</span>}
                  <span className="hidden shrink-0 text-sm font-semibold tabular-nums sm:block">{Math.min(...prices) === Math.max(...prices) ? formatPrice(prices[0]) : `${formatPrice(Math.min(...prices))} – ${formatPrice(Math.max(...prices))}`}</span>
                  <ChevronDown size={18} aria-hidden className={`shrink-0 transition-transform ${isOpen ? "rotate-180" : ""}`} />
                </button>
                {isOpen && <ProductEditor product={p} onSaved={reload} onError={setError} />}
              </li>
            );
          })}
        </ul>
      )}
      {rows.length > shown && <div className="mt-5 text-center"><button type="button" className="btn btn-outline" onClick={() => setShown((n) => n + PAGE)}>Afficher plus ({rows.length - shown} restants)</button></div>}
    </>
  );
}

function ProductEditor({ product, onSaved, onError }: { product: AdminProduct; onSaved: () => Promise<void>; onError: (m: string | null) => void }) {
  const variants = [...product.product_variants].sort((a, b) => a.position - b.position);
  const [status, setStatus] = useState<AdminProduct["status"] | null>(null); // choix en cours d'enregistrement
  return (
    <div className="border-t border-line p-4">
      <div className="mb-4 flex flex-wrap items-center gap-3 text-sm">
        <label className="flex items-center gap-2"><span className="font-semibold">Fiche :</span>
          <select className="field !min-h-9 !w-auto !py-1" value={status ?? product.status} onChange={async (e) => { const v = e.target.value as AdminProduct["status"]; setStatus(v); try { await admin.updateProduct(product.id, { status: v }); onError(null); await onSaved(); } catch (err) { onError((err as Error).message); } setStatus(null); }}>
            {Object.entries(STATUS_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </label>
        <a href={asset(`/p/${product.slug}/`)} target="_blank" rel="noopener" className="inline-flex items-center gap-1 font-semibold text-coral-700 underline underline-offset-2">Voir sur la boutique <ExternalLink size={14} aria-hidden /></a>
      </div>
      <div className="relative overflow-x-auto">
        <table className="w-full min-w-[44rem] text-sm">
          <thead><tr className="text-left text-xs font-semibold text-navy-500"><th className="pb-2 pr-3" scope="col">Variante</th><th className="pb-2 pr-3" scope="col">Prix de vente (DT)</th><th className="pb-2 pr-3" scope="col">Prix barré (DT)</th><th className="pb-2 pr-3" scope="col">Disponibilité</th><th className="pb-2 pr-3" scope="col">Stock</th><th className="pb-2" scope="col"><span className="sr-only">Enregistrer</span></th></tr></thead>
          <tbody>{variants.map((v) => <VariantRow key={v.id} v={v} onSaved={onSaved} onError={onError} />)}</tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-navy-500">Prix barré : l'ancien prix, à renseigner uniquement pour une vraie promotion (il doit être supérieur au prix de vente). Laissez vide hors promotion.</p>
    </div>
  );
}

const COLUMN = { price: "price_millimes", compare: "compare_at_price_millimes", availability: "availability", stock: "stock_qty", active: "is_active" } as const;
type Field = keyof typeof COLUMN;
const inputs = (v: AdminVariant) => ({ price: priceInput(v.price_millimes), compare: priceInput(v.compare_at_price_millimes), availability: v.availability, stock: String(v.stock_qty), active: v.is_active });
/** Pour dire ce qui a changé : nom du champ et valeur en clair. */
const READ: Record<Field, [string, (v: VariantPatch) => string]> = {
  price: ["prix de vente", (v) => formatPrice(v.price_millimes!)], compare: ["prix barré", (v) => (v.compare_at_price_millimes == null ? "aucun" : formatPrice(v.compare_at_price_millimes))],
  availability: ["disponibilité", (v) => STAFF_AVAILABILITY[v.availability!]], stock: ["stock", (v) => String(v.stock_qty)], active: ["en vente", (v) => (v.is_active ? "oui" : "non")],
};

function VariantRow({ v, onSaved, onError }: { v: AdminVariant; onSaved: () => Promise<void>; onError: (m: string | null) => void }) {
  // Seuls les champs touchés sont gardés ici, avec la valeur vue à ce moment (`seen`) : les autres suivent la base, que le relevé du stock modifie sans cesse.
  const [edit, setEdit] = useState<Partial<ReturnType<typeof inputs>>>({});
  const [seen, setSeen] = useState<VariantPatch>({});
  const [state, setState] = useState<"idle" | "busy" | "saved">("idle");
  const shown = inputs(v), f = { ...shown, ...edit };
  const changed = (Object.keys(edit) as Field[]).filter((k) => f[k] !== shown[k]);
  const dirty = changed.length > 0;
  const set = (k: Field, value: string | boolean) => {
    const next = { ...edit, [k]: value };
    if (value === shown[k]) delete next[k]; else if (!(k in edit)) setSeen({ ...seen, [COLUMN[k]]: v[COLUMN[k]] });
    setEdit(next); setState("idle");
  };

  async function save() {
    let price = parsePrice(f.price);
    if (price == null || price <= 0) return onError(`${v.sku} : le prix de vente doit être un montant positif, par exemple 45,000.`);
    if (changed.includes("price") && (price > v.price_millimes * 3 || price < v.price_millimes / 3)) price = confirmAmount(`Prix de vente ${v.sku}`, price, v.price_millimes);
    if (price === null) return;
    let compare = f.compare.trim() ? parsePrice(f.compare) : null;
    if (compare != null && changed.includes("compare") && compare > price * 3) { compare = confirmAmount(`Prix barré ${v.sku}`, compare, price); if (compare === null) return; }
    if (f.compare.trim() && (compare == null || compare <= price)) return onError(`${v.sku} : le prix barré doit être supérieur au prix de vente (${priceInput(price)}).`);
    const stock = Number(f.stock);
    if (!Number.isInteger(stock) || stock < 0) return onError(`${v.sku} : le stock doit être un nombre entier positif ou nul.`);
    const all: Required<VariantPatch> = { price_millimes: price, compare_at_price_millimes: compare, availability: f.availability, stock_qty: stock, is_active: f.active };
    const patch: VariantPatch = Object.fromEntries(changed.map((k) => [COLUMN[k], all[COLUMN[k]]]));
    setState("busy");
    try {
      const now = await admin.updateVariant(v.id, patch, seen);
      await onSaved();
      if (now) {
        const moved = changed.filter((k) => now[COLUMN[k]] !== seen[COLUMN[k]]).map((k) => `${READ[k][0]} : ${READ[k][1](seen)} → ${READ[k][1](now)}`);
        setSeen({ ...seen, ...now }); setState("idle");
        return onError(`${v.sku} a changé pendant votre saisie (${moved.join(", ")}). Rien n'a été enregistré : vérifiez, puis enregistrez de nouveau.`);
      }
      onError(null); setState("saved");
      setEdit((e) => Object.fromEntries(Object.entries(e).filter(([k, value]) => value !== f[k as Field]))); // garde ce qui a été tapé pendant l'enregistrement
      setSeen((s) => ({ ...s, ...patch }));
    } catch (e) { onError((e as Error).message); setState("idle"); }
  }
  return (
    <tr className="border-t border-line align-middle">
      <td className="py-2 pr-3"><span className="font-medium">{v.label}</span><br /><span className="text-xs text-navy-500">{v.sku}</span>
        <label className="mt-1 flex items-center gap-1.5 text-xs text-navy-600"><input type="checkbox" checked={f.active} onChange={(e) => set("active", e.target.checked)} className="accent-navy-900" /> En vente</label></td>
      <td className="py-2 pr-3"><input aria-label={`Prix de vente ${v.sku}`} className="field !min-h-9 w-28 !py-1 tabular-nums" inputMode="decimal" value={f.price} onChange={(e) => set("price", e.target.value)} /></td>
      <td className="py-2 pr-3"><input aria-label={`Prix barré ${v.sku}`} className="field !min-h-9 w-28 !py-1 tabular-nums" inputMode="decimal" value={f.compare} placeholder="—" onChange={(e) => set("compare", e.target.value)} /></td>
      <td className="py-2 pr-3"><select aria-label={`Disponibilité ${v.sku}`} className="field !min-h-9 !py-1" value={f.availability} onChange={(e) => set("availability", e.target.value as Availability)}>{Object.entries(STAFF_AVAILABILITY).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        {edit.availability === "out_of_stock" && <p className="mt-1 max-w-60 text-xs text-navy-600" role="status">Le prochain relevé du stock peut remplacer ce choix. Pour bloquer l'article, choisissez « Temporairement indisponible ».</p>}</td>
      <td className="py-2 pr-3"><input aria-label={`Stock ${v.sku}`} className="field !min-h-9 w-20 !py-1 tabular-nums" inputMode="numeric" value={f.stock} onChange={(e) => set("stock", e.target.value)} /></td>
      <td className="py-2 text-right">{state === "saved" && !dirty ? <span className="text-xs font-semibold text-leaf-600" role="status">Enregistré</span> : <button type="button" className="btn btn-navy btn-sm" disabled={!dirty || state === "busy"} onClick={save}>Enregistrer</button>}</td>
    </tr>
  );
}
