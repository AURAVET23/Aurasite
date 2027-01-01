"use client";
/* eslint-disable @next/next/no-img-element */
import { useEffect, useMemo, useState, useRef, type ReactNode } from "react";
import Link from "@/components/ui/Link";
import { Banknote, Check, Clock, Heart, MapPin, MessageCircle, ShoppingBag, Stethoscope, Truck, X, ZoomIn } from "lucide-react";
import type { Variant } from "@/lib/types";
import { formatPrice } from "@/lib/format";
import { site, whatsappLink, asset, shipping } from "@/lib/config";
import { getSupabase } from "@/lib/supabase";
import { backend, BackendError, useAccount } from "@/lib/backend";
import { MAX_QTY, useCart } from "@/store/cart";
import { usePrefs } from "@/store/prefs";
import { useEscape, useHydrated, useLockBody } from "@/lib/hooks";
import { ShareButton } from "./ShareButton";
import { flyToCart } from "@/lib/fly";
import { scrollToElement } from "@/lib/smooth-scroll";
import { track } from "@/lib/analytics";
import { Price } from "@/components/ui/Price";
import { ProductName } from "./ProductName";
import { QuickPick } from "./QuickPick";
import { VetAdvice } from "@/components/ui/VetAdvice";
import { QtyStepper } from "@/components/cart/CartDrawer";
import { AVAILABILITY, offLabel, type Availability } from "@/lib/availability";

interface Props {
  product: { id: string; slug: string; name: string; brand: string | null; brandSlug: string; isVet: boolean; optionLabel: string | null; alt: string; category: string };
  /** `state` : disponibilité à la construction de la page, en attendant celle du moment. */
  variants: (Variant & { state?: Availability })[];
  gallery: string[];
  /** Photos qui se répètent d'un format à l'autre : image à afficher (`shown`) et vignette qui la représente (`thumb`). */
  photos?: { shown: Record<string, string>; thumb: Record<string, string> };
}
type Live = Record<string, { price: number; compareAt: number | null; availability: Availability; maxQty: number | null }>;
const url = (file: string, size: "s" | "l" = "l") => asset(`/media/p/${size === "s" ? "s/" : ""}${file.replace(/\.[^.]+$/, "")}.webp`);

/** Cadre d'un choix oublié : impossible à manquer quand le bouton ramène dessus. */
const ALERT_BOX = "rounded-2xl bg-coral-50 p-4 shadow-[inset_0_0_0_2px_var(--color-coral-700)]";
const NO_PHOTOS = { shown: {}, thumb: {} };
/** Bouton d'un format, d'une taille ou d'une couleur qu'on ne peut pas commander : plus discret, mais lisible. */
const OFF_CHOICE = "bg-navy-50 text-navy-600 shadow-[inset_0_0_0_1.5px_var(--color-navy-200)] enabled:hover:shadow-[inset_0_0_0_1.5px_var(--color-navy-900)]";
const OPEN_CHOICE = "bg-white text-navy-900 shadow-[inset_0_0_0_1.5px_var(--color-navy-200)] hover:shadow-[inset_0_0_0_1.5px_var(--color-navy-900)]";
/** Seconde ligne d'un de ces boutons : le prix, ou l'état s'il ne peut pas être commandé. Le prix caché garde sa place : l'arrivée
 *  des disponibilités ne déplace rien. */
const PriceLine = ({ on, off, children }: { on: boolean; off: string | null; children: ReactNode }) => (
  <span className={`relative block text-xs tabular-nums ${on ? "text-navy-200" : off ? "text-navy-600" : "text-navy-500"}`}>
    {off ? <><span className="invisible">{children}</span><span className="absolute left-0 top-0 whitespace-nowrap font-semibold">{off}</span></> : children}
  </span>
);

/** Ordre des formats : ceux qu'on peut commander d'abord ; entre eux, du plus petit au plus grand quand tous se pèsent. */
function arrange(variants: Props["variants"], isOff: (v: Props["variants"][number]) => boolean): string[] {
  const weighed = variants.every((v) => v.qty) && new Set(variants.map((v) => v.qty!.unit)).size === 1;
  return variants.map((v, i) => ({ v, i })).sort((a, b) => Number(isOff(a.v)) - Number(isOff(b.v)) || (weighed ? a.v.qty!.value - b.v.qty!.value : 0) || a.i - b.i).map(({ v }) => v.sku);
}

export function BuyBox({ product, variants, gallery, photos = NO_PHOTOS }: Props) {
  const hydrated = useHydrated();
  const add = useCart((s) => s.add);
  const isFav = usePrefs((s) => s.favorites.includes(product.id));
  const toggleFav = usePrefs((s) => s.toggleFavorite);
  const [sku, setSku] = useState(variants.length === 1 ? variants[0].sku : "");
  const [qty, setQty] = useState(1);
  const [photo, setPhoto] = useState(gallery[0] ?? null);
  const [zoom, setZoom] = useState(false);
  const [added, setAdded] = useState(false);
  const [needChoice, setNeedChoice] = useState(false);
  const [picking, setPicking] = useState(false);
  // Couleur × taille : les deux choix sont mémorisés séparément ; aucun format n'est retenu tant que les deux ne sont pas faits.
  const [axis, setAxis] = useState<{ color: string | null; size: string | null }>({ color: null, size: null });
  const [axisNote, setAxisNote] = useState<string | null>(null);
  const zoomButton = useRef<HTMLButtonElement>(null);
  const [vetOk, setVetOk] = useState(false);
  const [needVet, setNeedVet] = useState(false);
  const [live, setLive] = useState<Live>({});
  const [liveLoaded, setLiveLoaded] = useState(false);
  // L'ordre suit les disponibilités du moment dès qu'elles arrivent, sauf si le client a déjà posé le doigt sur la liste.
  const [order, setOrder] = useState(() => arrange(variants, (v) => !!offLabel([v.state ?? "on_order"])));
  const touched = useRef(false);
  const { account } = useAccount();
  const [alertContact, setAlertContact] = useState("");
  const [alertState, setAlertState] = useState<{ done: boolean; error: string | null }>({ done: false, error: null });
  useLockBody(zoom);
  const closeZoom = () => { setZoom(false); zoomButton.current?.focus(); };
  useEscape(zoom, closeZoom);

  // Prix et disponibilités à jour depuis Supabase (les pages sont statiques, la base fait foi).
  useEffect(() => {
    const sb = getSupabase();
    if (!sb) return;
    sb.from("product_variants").select("sku,price_millimes,compare_at_price_millimes,availability,max_order_qty").in("sku", variants.map((v) => v.sku)).then(({ data }) => {
      if (!data) return;
      setLiveLoaded(true);
      setLive(Object.fromEntries(data.map((r) => [r.sku, { price: r.price_millimes, compareAt: r.compare_at_price_millimes, availability: r.availability, maxQty: r.availability === "supplier" ? r.max_order_qty : null }])));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product.id]);
  useEffect(() => { track("view_item", { item_id: product.id, item_name: product.name, item_brand: product.brand }); }, [product.id, product.name, product.brand]);

  const selected = variants.find((v) => v.sku === sku) ?? null;
  const priceOf = (v: Variant) => live[v.sku]?.price ?? v.price;
  // une variante absente de la réponse de la base a été retirée de la vente
  const availabilityOf = (v: Props["variants"][number] | null): Availability => (v && live[v.sku]?.availability) || (v && liveLoaded ? "discontinued" : v?.state ?? "on_order");
  /** « En rupture » ou « Indisponible » si aucun de ces formats ne peut être commandé, sinon null. */
  const offOf = (list: Props["variants"]) => offLabel(list.map(availabilityOf));
  useEffect(() => {
    if (liveLoaded && !touched.current) setOrder(arrange(variants, (v) => !!offOf([v])));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveLoaded, live]);
  const listed = order.map((id) => variants.find((v) => v.sku === id)).filter((v) => v !== undefined);
  // Rien n'est encore choisi et rien ne peut l'être : la fiche le dit d'emblée, avec le même mot que la carte.
  const soldOut = selected ? null : offOf(variants);
  const avail = !soldOut ? AVAILABILITY[availabilityOf(selected)] : {
    label: soldOut, tone: "mute", orderable: false,
    help: variants.every((v) => availabilityOf(v) === "discontinued") ? AVAILABILITY.discontinued.help : "Aucun format ne peut être commandé pour le moment. Choisissez le vôtre pour être prévenu de son retour.",
  };
  // Article « chez le fournisseur » : pas plus que la quantité relevée chez lui.
  const maxQtyOf = (v: Variant | null) => (v ? live[v.sku]?.maxQty ?? null : null);
  const maxQty = maxQtyOf(selected);
  const wanted = maxQty != null ? Math.min(qty, maxQty) : qty;
  // « À partir de » et « Le moins cher » ne parlent que de ce qui peut être commandé.
  const open = variants.filter((v) => !offOf([v]));
  const minPrice = Math.min(...(open.length ? open : variants).map(priceOf));
  const price = selected ? priceOf(selected) : minPrice;
  const compareAt = selected ? live[selected.sku]?.compareAt ?? null : null;
  const unit = selected?.qty && selected.unitPrice != null ? { value: Math.round((price * 1000) / selected.qty.value), label: selected.qty.unit === "ml" ? "L" : "kg" } : null;
  // Prix au kilo ou au litre recalculé sur le prix du moment : une baisse faite dans l'administration le change aussi.
  const unitOf = (v: Variant) => (v.unitPrice == null ? null : v.qty ? Math.round((priceOf(v) * 1000) / v.qty.value) : v.unitPrice);
  const bestUnit = useMemo(() => {
    const priced = open.filter((v) => v.unitPrice != null), kind = priced.some((v) => v.qty?.unit === "g") ? "g" : "ml";
    const u = priced.filter((v) => v.qty?.unit === kind).map((v) => ({ sku: v.sku, unit: unitOf(v)! }));
    if (u.length < 2) return null;
    const best = u.reduce((a, b) => (a.unit <= b.unit ? a : b));
    return u.some((v) => v.unit > best.unit) ? { sku: best.sku, text: kind === "ml" ? "Le moins cher au litre" : "Le moins cher au kilo" } : null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [variants, live, liveLoaded]);
  const fav = hydrated && isFav;

  // Le format choisi n'a pas de photo à lui : la grande photo reste celle d'un autre format, et la fiche le dit.
  const otherPhoto = !!selected && !selected.image && !!photo;
  // Vignette active : celle de la photo affichée, ou celle qui représente sa couleur / son modèle.
  const isCurrent = (g: string) => photo === g || (photo !== null && photos.thumb[photo] === g);
  const choose = (v: Variant) => { touched.current = true; setSku(v.sku); setNeedChoice(false); setAdded(false); setAlertState({ done: false, error: null }); if (v.image) setPhoto(photos.shown[v.image] ?? v.image); if (v.axes) { setAxis({ color: v.axes.color, size: v.axes.size }); setAxisNote(null); } };
  const askAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    try { await backend.stockAlert(selected.sku, alertContact); setAlertState({ done: true, error: null }); }
    catch (err) { setAlertState({ done: false, error: err instanceof BackendError ? err.message : "L'alerte n'a pas pu être enregistrée." }); }
  };
  // Sur mobile, quand le bouton d'ajout sort de l'écran, une barre le garde sous le pouce.
  const ctaRef = useRef<HTMLDivElement>(null);
  const [ctaHidden, setCtaHidden] = useState(false);
  useEffect(() => {
    const el = ctaRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([entry]) => setCtaHidden(!entry.isIntersecting), { threshold: 0 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const addToCart = () => {
    if (!selected) { setNeedChoice(true); scrollToElement(document.getElementById("choix-variante")); return; }
    if (!avail.orderable) return;
    if (product.isVet && !vetOk) { setNeedVet(true); scrollToElement(document.getElementById("confirmation-veterinaire"), "center"); return; }
    add(selected.sku, wanted);
    setAdded(true);
    flyToCart(document.querySelector("[data-fly-source]"), selected.sku);
    track("add_to_cart", { item_id: selected.sku, item_name: product.name, quantity: wanted, value: (price * wanted) / 1000, currency: "TND" });
  };
  const twoAxes = variants.length > 1 && variants.every((v) => v.axes);
  // Ce qu'il reste à faire avant l'ajout, écrit au-dessus du bouton : sans cela, un appui sans effet passe pour une panne.
  const todo = !avail.orderable ? "" : [
    !selected && (twoAxes ? "choisissez une couleur et une taille" : "choisissez un format"),
    product.isVet && !vetOk && "cochez la confirmation du vétérinaire",
  ].filter(Boolean).join(", puis ");
  const wa = whatsappLink(`Bonjour, je souhaite commander : ${product.name}${selected && selected.label !== "Format unique" ? ` – ${selected.label}` : ""} (réf. ${selected?.sku ?? product.id}).`);
  const optionTitle = product.optionLabel ?? "Format";
  const useSwatches = variants.length > 1 && variants.every((v) => v.color);
  const colors = twoAxes ? [...new Map(variants.map((v) => [v.axes!.color, { name: v.axes!.color, hex: v.color! }])).values()] : [];
  const sizes = twoAxes ? [...new Set(variants.map((v) => v.axes!.size))] : [];
  /** Formats de cette couleur et de cette taille ; un choix encore à faire (null) ne restreint rien. */
  const having = (color: string | null, size: string | null) => variants.filter((v) => (!color || v.axes!.color === color) && (!size || v.axes!.size === size));
  /** Choix sur deux axes : le format n'est retenu que lorsque la couleur ET la taille ont été choisies par le client. */
  const pickAxis = (color: string | null, size: string | null) => {
    const exact = color && size ? variants.find((v) => v.axes!.color === color && v.axes!.size === size) : null;
    if (exact) return choose(exact);
    // Taille choisie plus tôt mais absente dans cette couleur : on le dit, et la taille est à rechoisir.
    const lost = !!(color && size);
    setAxis({ color, size: lost ? null : size });
    setAxisNote(lost ? `« ${size} » n'existe pas en ${color} : choisissez une autre taille.` : null);
    setSku(""); setAdded(false); setNeedChoice(false);
    const shown = color ? variants.find((v) => v.axes!.color === color && v.image) : null;
    if (shown?.image) setPhoto(photos.shown[shown.image] ?? shown.image);
  };

  return (
    <div className="grid gap-y-4 lg:grid-cols-[1.05fr_1fr] lg:grid-rows-[auto_1fr] lg:gap-x-12 lg:gap-y-0">
      {/* Nom et prix d'abord : sur téléphone, ils sont au-dessus de la photo, visibles dès l'ouverture. */}
      <div className="lg:col-start-2 lg:row-start-1">
        {product.brand && <Link href={`/marques/${product.brandSlug}/`} className="-my-2 inline-flex min-h-10 min-w-10 items-center text-sm font-bold text-coral-700 hover:underline">{product.brand}</Link>}
        <h1 className="mt-0.5 text-2xl font-extrabold leading-tight sm:mt-1 sm:text-[2.125rem]"><ProductName name={product.name} /></h1>

        <div className="mt-2.5 flex flex-wrap items-baseline gap-x-3 gap-y-1 lg:mt-5">
          {!selected && variants.length > 1 && <span className="text-sm font-medium text-navy-600">À partir de</span>}
          <Price value={price} size="xl" />
          {compareAt && compareAt > price && <span className="text-base font-semibold text-navy-500 line-through">{formatPrice(compareAt)}</span>}
          {unit && <span className="text-sm text-navy-600">soit {formatPrice(unit.value)} / {unit.label}</span>}
        </div>
      </div>

      {/* Galerie */}
      <div className="min-w-0 lg:sticky lg:top-44 lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:self-start">
        <div className="relative overflow-hidden rounded-[var(--radius-tile)] bg-white shadow-[var(--shadow-card)]">
          <button ref={zoomButton} type="button" onClick={() => photo && setZoom(true)} className="block aspect-[8/5] w-full cursor-zoom-in lg:aspect-square" aria-label="Agrandir la photo" disabled={!photo}>
            <img src={photo ? url(photo) : asset("/brand/photo-a-venir.webp")} alt={otherPhoto ? product.alt : selected?.alt ?? product.alt} width={900} height={900} fetchPriority="high" data-fly-source className="h-full w-full object-contain p-3 sm:p-10" />
          </button>
          {otherPhoto && <p className="absolute inset-x-4 bottom-4 mr-14 w-fit rounded-full bg-navy-900 px-3 py-1.5 text-xs font-semibold text-white">Photo d'un autre modèle de la gamme</p>}
          {product.isVet && <span className="badge badge-vet absolute left-4 top-4"><Stethoscope size={13} aria-hidden /> Gamme vétérinaire</span>}
          {photo && <span className="pointer-events-none absolute bottom-4 right-4 grid h-10 w-10 place-items-center rounded-full bg-white/90 text-navy-700 shadow ring-1 ring-navy-100"><ZoomIn size={18} aria-hidden /></span>}
        </div>
        {gallery.length > 1 && (
          // Une marge tout autour : sans elle, la rangée coupait le cadre de la photo choisie.
          <ul className="scroll-row -mx-1 mt-1.5 !gap-2 px-1 pt-1 [scroll-padding-inline:0.25rem] sm:mt-2" aria-label="Photos du produit">
            {gallery.map((g, i) => (
              <li key={g}>
                <button type="button" onClick={() => setPhoto(g)} aria-label={`Photo ${i + 1}`} aria-current={isCurrent(g) ? "true" : undefined} className={`block h-14 w-14 overflow-hidden rounded-xl bg-white p-1 transition sm:h-[4.5rem] sm:w-[4.5rem] ${isCurrent(g) ? "ring-2 ring-navy-900" : "ring-1 ring-navy-100 hover:ring-navy-300"}`}>
                  <img src={url(g, "s")} alt="" width={72} height={72} loading="lazy" className="h-full w-full object-contain" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Achat */}
      <div className="min-w-0 lg:col-start-2 lg:row-start-2">
        {twoAxes ? (
          <div id="choix-variante" className={`lg:mt-6 scroll-mt-48 space-y-5 ${needChoice ? ALERT_BOX : ""}`}>
            {needChoice && <p className="field-error !mt-0" role="alert">Choisissez une couleur et une taille avant d'ajouter au panier.</p>}
            <fieldset>
              <legend className="mb-2.5 text-sm font-bold">Couleur : <span className={`font-medium ${axis.color ? "text-navy-700" : needChoice ? "text-coral-700" : "text-navy-500"}`}>{axis.color ?? "à choisir"}</span></legend>
              <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Couleur">
                {colors.map((c) => {
                  const on = axis.color === c.name;
                  const exact = having(c.name, axis.size), off = offOf(exact.length ? exact : having(c.name, null));
                  return (
                    <button key={c.name} type="button" role="radio" aria-checked={on} aria-label={off ? `${c.name} : ${off.toLowerCase()}` : c.name} title={c.name} onClick={() => pickAxis(c.name, axis.size)}
                      className={`relative flex h-11 items-center gap-2 rounded-full pl-1.5 pr-3.5 text-sm font-semibold transition ${on ? "bg-navy-900 text-white" : off ? OFF_CHOICE : OPEN_CHOICE}`}>
                      <span className="h-8 w-8 rounded-full ring-1 ring-black/15" style={{ background: c.hex }} aria-hidden /> {c.name}
                      {off && <span className="badge absolute -top-2.5 right-2 whitespace-nowrap bg-navy-100 text-navy-700">{off}</span>}
                    </button>
                  );
                })}
              </div>
            </fieldset>
            <fieldset>
              <legend className="mb-2.5 text-sm font-bold">Taille ou modèle : <span className={`font-medium ${axis.size ? "text-navy-700" : needChoice ? "text-coral-700" : "text-navy-500"}`}>{axis.size ?? "à choisir"}</span></legend>
              <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Taille ou modèle">
                {sizes.map((sz) => {
                  const on = axis.size === sz;
                  const list = having(axis.color, sz), match = list.find((v) => !offOf([v])) ?? list[0], off = match ? offOf(list) : null;
                  return (
                    <button key={sz} type="button" role="radio" aria-checked={on} disabled={!match} onClick={() => pickAxis(axis.color, sz)}
                      aria-label={match ? undefined : `${sz} : non proposé en ${axis.color}`}
                      className={`relative min-h-11 rounded-2xl px-3.5 py-2 text-left text-sm transition ${on ? "bg-navy-900 text-white" : !match || off ? OFF_CHOICE : OPEN_CHOICE} ${match ? "" : "cursor-not-allowed"}`}>
                      <span className="block font-semibold leading-tight">{sz}</span>
                      <PriceLine on={on} off={off}>{match ? formatPrice(priceOf(match)) : `pas en ${axis.color}`}</PriceLine>
                    </button>
                  );
                })}
              </div>
            </fieldset>
            {axisNote && <p className="rounded-xl bg-amber-50 p-3 text-sm font-medium text-amber-600" role="status">{axisNote}</p>}
          </div>
        ) : variants.length > 1 && (
          <fieldset id="choix-variante" onPointerDown={() => { touched.current = true; }} className={`lg:mt-6 scroll-mt-48 ${needChoice ? ALERT_BOX : ""}`}>
            <legend className={`mb-2.5 text-sm font-bold ${needChoice ? "float-left w-full" : ""}`}>
              {optionTitle} : <span className={`font-medium ${selected ? "text-navy-700" : needChoice ? "text-coral-700" : "text-navy-500"}`}>{selected ? selected.label : "à choisir"}</span>
            </legend>
            {needChoice && <p className="field-error clear-both !mt-0 mb-2.5" role="alert">Choisissez une option avant d'ajouter au panier.</p>}
            {/* Avec le prix au kilo, un choix occupe plus d'une demi-largeur de téléphone : deux colonnes égales plutôt qu'une longue liste. */}
            <div className={variants.some((v) => unitOf(v) != null) ? "grid grid-cols-2 gap-2 sm:flex sm:flex-wrap" : "flex flex-wrap gap-2"} role="radiogroup" aria-label={optionTitle}>
              {listed.map((v) => {
                const on = v.sku === sku;
                const off = offOf([v]);
                return (
                  <button
                    key={v.sku}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => choose(v)}
                    className={`relative flex min-h-12 items-center gap-2.5 rounded-2xl px-3.5 py-2 text-left text-sm transition ${on ? "bg-navy-900 text-white shadow-none" : off ? OFF_CHOICE : OPEN_CHOICE}`}
                  >
                    {useSwatches && <span className="h-5 w-5 shrink-0 rounded-full ring-1 ring-black/15" style={{ background: v.color }} aria-hidden />}
                    <span>
                      <span className="block font-semibold leading-tight">{v.label}</span>
                      <PriceLine on={on} off={off}>{formatPrice(priceOf(v))}{unitOf(v) != null && <><span className="max-sm:hidden"> · </span><span className="max-sm:block">{formatPrice(unitOf(v)!)}/{v.qty?.unit === "ml" ? "L" : "kg"}</span></>}</PriceLine>
                    </span>
                    {bestUnit?.sku === v.sku && <span className="badge badge-ok absolute -top-2.5 right-2 whitespace-nowrap">{bestUnit.text}</span>}
                  </button>
                );
              })}
            </div>
          </fieldset>
        )}

        <p className={`badge mt-6 ${avail.tone === "ok" ? "badge-ok" : avail.tone === "wait" ? "badge-wait" : "badge-mute"} !px-3 !py-1.5 !text-[0.8125rem]`}>
          {avail.tone === "ok" ? <Check size={15} aria-hidden /> : <Clock size={15} aria-hidden />} {avail.label}
        </p>
        <p className="mt-2 text-sm text-navy-600">{product.isVet ? `${site.vetMention} ${avail.orderable ? "Nous vous appelons pour confirmer la commande avant de la préparer." : avail.help}` : avail.help}</p>

        {selected && !avail.orderable && availabilityOf(selected) !== "discontinued" && (
          <form onSubmit={askAlert} className="mt-4 rounded-2xl bg-navy-50 p-4">
            {alertState.done ? (
              <p className="flex items-center gap-2 text-sm font-semibold text-leaf-600" role="status"><Check size={16} aria-hidden /> C'est noté : nous vous prévenons dès son retour.</p>
            ) : (
              <>
                <p className="text-sm font-semibold text-navy-900">Être prévenu de son retour</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {!account && <input className="field min-w-0 flex-1" value={alertContact} onChange={(e) => setAlertContact(e.target.value)} placeholder="Votre e-mail ou téléphone" aria-label="Votre e-mail ou téléphone" required />}
                  <button type="submit" className="btn btn-navy">Me prévenir</button>
                </div>
                {alertState.error && <p className="field-error" role="alert">{alertState.error}</p>}
              </>
            )}
          </form>
        )}

        {product.isVet && (
          <div id="confirmation-veterinaire" className={`mt-5 scroll-mt-48 rounded-2xl p-4 ${needVet && !vetOk ? ALERT_BOX : "bg-navy-50"}`}>
            <label className="flex cursor-pointer items-start gap-3 text-sm font-medium text-navy-900">
              <input type="checkbox" checked={vetOk} onChange={(e) => { setVetOk(e.target.checked); setNeedVet(false); }} className="mt-0.5 h-[1.125rem] w-[1.125rem] shrink-0 accent-navy-900" />
              <span>Je confirme que cet aliment a été recommandé pour mon animal par un vétérinaire.</span>
            </label>
            {needVet && !vetOk && <p className="field-error" role="alert">Cochez cette confirmation pour ajouter un aliment vétérinaire au panier.</p>}
            <VetAdvice lead="Pas encore d'avis vétérinaire ?" className="mt-2 pl-[1.875rem] text-xs leading-relaxed text-navy-600" linkClassName="font-semibold text-navy-900 underline underline-offset-2" />
          </div>
        )}

        {todo && <p className="mt-5 text-sm font-semibold text-navy-900">Avant d'ajouter au panier : {todo}.</p>}
        <div ref={ctaRef} className={`${todo ? "mt-3" : "mt-6"} flex flex-wrap items-center gap-3`}>
          <QtyStepper value={wanted} onChange={setQty} label={product.name} max={maxQty} />
          <button type="button" onClick={addToCart} disabled={!avail.orderable} className="btn btn-primary btn-lg min-w-0 flex-1 px-4 max-[409px]:order-last max-[409px]:basis-full sm:px-7">
            <ShoppingBag size={20} aria-hidden /> {added ? "Ajouté au panier" : "Ajouter au panier"}
          </button>
          <button type="button" onClick={() => toggleFav(product.id)} aria-pressed={fav} aria-label={fav ? "Retirer des favoris" : "Ajouter aux favoris"} className="grid h-[3.375rem] w-[3.375rem] shrink-0 place-items-center rounded-full bg-white shadow-[inset_0_0_0_1.5px_var(--color-navy-200)] transition hover:shadow-[inset_0_0_0_1.5px_var(--color-navy-900)] max-[409px]:ml-auto">
            <Heart size={22} aria-hidden className={fav ? "animate-pop fill-coral-500 text-coral-500" : "text-navy-800"} />
          </button>
        </div>
        {maxQty != null && maxQty < MAX_QTY && wanted >= maxQty && <p className="mt-2 text-xs text-navy-600" role="status">Quantité maximale disponible pour le moment : {maxQty}.</p>}
        {added && (
          <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-semibold text-leaf-600" role="status">
            <span className="flex items-center gap-1.5"><Check size={16} aria-hidden /> Ajouté au panier.</span>
            <Link href="/panier/" className="text-navy-900 underline underline-offset-2">Voir le panier</Link>
          </p>
        )}
        {wa && (
          <a href={wa} target="_blank" rel="noopener" className="btn btn-outline btn-block mt-3" onClick={() => track("whatsapp_click", { location: "product", item_id: product.id })}>
            <MessageCircle size={18} aria-hidden /> Commander par WhatsApp
          </a>
        )}
        <div className="mt-2"><ShareButton title={product.name} /></div>

        <ul className="mt-5 divide-y divide-line rounded-[var(--radius-card)] bg-white px-5 shadow-[var(--shadow-card)]">
          <li className="flex gap-3.5 py-4"><Truck size={20} aria-hidden className="mt-0.5 shrink-0 text-coral-600" /><p className="text-sm"><strong className="font-semibold">Livraison partout en Tunisie.</strong> <span className="text-navy-600">{shipping.summary}. Pour un article volumineux, nous confirmons les frais avec vous avant l'envoi.</span></p></li>
          <li className="flex gap-3.5 py-4"><MapPin size={20} aria-hidden className="mt-0.5 shrink-0 text-coral-600" /><p className="text-sm"><strong className="font-semibold">Retrait gratuit à la clinique vétérinaire AURA.</strong> <span className="text-navy-600">À notre point de retrait, dès que votre commande est prête.</span></p></li>
          <li className="flex gap-3.5 py-4"><Banknote size={20} aria-hidden className="mt-0.5 shrink-0 text-coral-600" /><p className="text-sm"><strong className="font-semibold">Paiement à la livraison.</strong> <span className="text-navy-600">Vous réglez en espèces à la réception ou au retrait.</span></p></li>
        </ul>
        {selected?.ean && <p className="mt-4 text-xs text-navy-500">Réf. {selected.sku} · EAN {selected.ean}</p>}
      </div>

      {/* Barre d'achat collante sur mobile : présente tant que le bouton principal n'est pas à l'écran, jamais pour un article indisponible. */}
      {hydrated && ctaHidden && avail.orderable && (
        <div className="fixed inset-x-0 bottom-0 z-20 flex items-center gap-3 border-t border-line bg-white/95 px-4 pb-[calc(0.625rem+env(safe-area-inset-bottom))] pt-2.5 shadow-[0_-8px_24px_rgba(15,42,77,0.08)] backdrop-blur lg:hidden" role="region" aria-label="Ajout rapide au panier">
          <div className="min-w-0 flex-1">
            <p className="line-clamp-2 text-xs leading-tight text-navy-600">{selected ? (selected.label === "Format unique" ? product.name : selected.label) : `${variants.length} choix`}</p>
            <Price value={price} size="md" />
          </div>
          {/* Sans format choisi, « Choisir » ouvre la liste des formats : un appui choisit et ajoute.
              Gamme vétérinaire : on ramène au choix sur la fiche, où la recommandation du vétérinaire est confirmée. */}
          <button type="button" onClick={() => (selected || product.isVet ? addToCart() : setPicking(true))} aria-haspopup={selected || product.isVet ? undefined : "dialog"} className="btn btn-primary shrink-0"><ShoppingBag size={18} aria-hidden /> {selected ? "Ajouter" : "Choisir"}</button>
        </div>
      )}
      {picking && (
        <QuickPick
          p={{ slug: product.slug, name: product.name, brand: product.brand, image: gallery[0] ?? null }}
          onClose={() => setPicking(false)}
          onPick={(pickedSku) => {
            const v = variants.find((x) => x.sku === pickedSku);
            if (!v) return;
            choose(v);
            const n = Math.min(qty, maxQtyOf(v) ?? qty);
            add(v.sku, n);
            setAdded(true);
            flyToCart(document.querySelector("[data-fly-source]"), v.sku);
            track("add_to_cart", { item_id: v.sku, item_name: product.name, quantity: n, value: (priceOf(v) * n) / 1000, currency: "TND" });
          }}
        />
      )}

      {zoom && photo && (
        <div className="fixed inset-0 z-[60] grid place-items-center bg-navy-950/85 p-4" role="dialog" aria-modal="true" aria-label="Photo agrandie" onClick={closeZoom}>
          <img src={url(photo)} alt={otherPhoto ? product.alt : selected?.alt ?? product.alt} className="max-h-full max-w-full rounded-2xl bg-white object-contain p-4" />
          <button className="absolute right-4 top-4 grid h-11 w-11 place-items-center rounded-full bg-white text-navy-900" aria-label="Fermer la photo" autoFocus onClick={closeZoom}><X size={22} aria-hidden /></button>
        </div>
      )}
    </div>
  );
}
