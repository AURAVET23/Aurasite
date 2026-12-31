"use client";
/* eslint-disable @next/next/no-img-element */
import { useEffect, useState } from "react";
import Link from "@/components/ui/Link";
import { ProductName } from "@/components/product/ProductName";
import { useRouter } from "next/navigation";
import { Banknote, Lock, MapPin, Truck } from "lucide-react";
import { useCart } from "@/store/cart";
import { useCheckout, type CheckoutForm } from "@/store/checkout";
import { useHydrated, useVariants } from "@/lib/hooks";
import { computeCart } from "@/lib/cart-math";
import { askQuote, shownSubtotal, useQuote, within } from "@/lib/use-quote";
import { loadLive } from "@/lib/live";
import { formatPrice, formatWeight, normalizeTnPhone, plural } from "@/lib/format";
import { GOVERNORATES, site } from "@/lib/config";
import { backend, BackendError, useAccount, type OrderInput, type OrderStatus, type PlacedOrder } from "@/lib/backend";
import { Price } from "@/components/ui/Price";
import { thumb } from "@/components/cart/CartDrawer";

type Errors = Partial<Record<keyof OrderInput | "terms" | "form", string>>;
/** Une commande dans l'un de ces états est close : le même panier est alors un nouvel achat. */
const CLOSED: OrderStatus[] = ["cancelled", "delivered", "refused", "returned"];

export function Checkout() {
  const router = useRouter();
  const hydrated = useHydrated();
  const lines = useCart((s) => s.lines);
  const index = useVariants(hydrated);
  const { account } = useAccount();
  const { f, setF, method, setMethod, promoApplied, setPromoApplied, filled, owner, last } = useCheckout();
  const [terms, setTerms] = useState(false);
  const [offers, setOffers] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [promoOpen, setPromoOpen] = useState(() => !!useCheckout.getState().f.promoCode);
  const totals = index ? computeCart(lines, index) : null;
  const { quote, loading: quoting, failed, retry } = useQuote(hydrated ? lines : [], totals, method, f.governorate, promoApplied);

  // Client connecté : ses coordonnées et son adresse par défaut lui sont proposées.
  useEffect(() => {
    if (done || !account || account.partial || (filled === "address" && owner === account.id)) return;
    let alive = true;
    backend.addresses().catch(() => []).then((list) => { if (alive) useCheckout.getState().prefill(account, list.find((x) => x.isDefault) ?? list[0]); });
    return () => { alive = false; };
  }, [account, filled, owner, done]);

  const unavailable = totals?.lines.filter((l) => l.entry.off) ?? [];
  const set = (k: keyof CheckoutForm) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => { setF({ [k]: e.target.value }); setErrors((er) => ({ ...er, [k]: undefined, form: undefined })); };

  const typedPromo = f.promoCode.trim().toUpperCase();
  function validate(): Errors {
    const e: Errors = {};
    if (f.firstName.trim().length < 2) e.firstName = "Indiquez votre prénom.";
    if (f.lastName.trim().length < 2) e.lastName = "Indiquez votre nom.";
    // Même règle que la base : ces champs sont repris dans les e-mails, ils ne portent pas d'adresse de site.
    const link = /https?:|:\/\/|www\./i;
    if (!e.firstName && link.test(f.firstName)) e.firstName = "Le prénom ne peut pas contenir d'adresse de site internet.";
    if (!e.lastName && link.test(f.lastName)) e.lastName = "Le nom ne peut pas contenir d'adresse de site internet.";
    if (!normalizeTnPhone(f.phone)) e.phone = "Indiquez un numéro tunisien à 8 chiffres, par exemple 20 123 456.";
    if (f.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(f.email.trim())) e.email = "Cette adresse e-mail semble incomplète.";
    if (method === "delivery") {
      if (!f.governorate) e.governorate = "Choisissez votre gouvernorat.";
      if (f.city.trim().length < 2) e.city = "Indiquez votre ville ou délégation.";
      if (f.address.trim().length < 6) e.address = "Indiquez la rue, le numéro et un repère pour le livreur.";
      if (!e.city && link.test(f.city)) e.city = "La ville ne peut pas contenir d'adresse de site internet.";
      if (!e.address && link.test(f.address)) e.address = "L'adresse ne peut pas contenir d'adresse de site internet.";
      if (f.postalCode.trim() && !/^\d{4}$/.test(f.postalCode.trim())) e.postalCode = "Le code postal compte 4 chiffres. Vous pouvez aussi laisser ce champ vide.";
    }
    if (!terms) e.terms = "Acceptez les conditions générales de vente pour continuer.";
    if (quote?.promo && !quote.promo.valid && typedPromo === promoApplied) e.promoCode = quote.promo.message ?? "Code promo invalide.";
    if (unavailable.length) e.form = "Un article de votre panier n'est plus disponible. Retirez-le pour continuer.";
    else if (quote?.errors.length) e.form = quote.errors[0];
    return e;
  }

  async function submit(ev: React.FormEvent) {
    ev.preventDefault();
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) {
      const first = Object.keys(e)[0];
      document.getElementById(`f-${first}`)?.focus();
      return;
    }
    if (busy || quoting || !quote) return;
    setBusy(true);
    const cartMoved = () => JSON.stringify(useCart.getState().lines) !== JSON.stringify(lines);
    let order: PlacedOrder;
    try {
      // Un autre onglet a pu commander ce panier, ou le modifier : on repart de ce qui est rangé sur l'appareil.
      await useCart.persist?.rehydrate();
      if (cartMoved()) throw new BackendError("Votre panier vient de changer dans un autre onglet. Vérifiez-le, puis confirmez de nouveau.", "cart");
      const items = lines.map((l) => ({ sku: l.sku, qty: l.qty }));
      // Code écrit sans « Appliquer » : il compte. S'il change le total, le client revoit le montant avant d'envoyer.
      if (typedPromo !== promoApplied) {
        const next = await askQuote({ items, deliveryMethod: method, governorate: f.governorate, promoCode: typedPromo });
        setPromoApplied(typedPromo);
        if (next.promo && !next.promo.valid) throw new BackendError(next.promo.message ?? "Code promo invalide.", "promo");
        if (next.total !== quote.total) throw new BackendError(`Votre code promo est pris en compte : le total est maintenant de ${formatPrice(next.total)}. Vérifiez-le, puis confirmez de nouveau.`, "cart");
      }
      const send = () => within(20000, backend.placeOrder({ ...f, promoCode: typedPromo, deliveryMethod: method, items, key: useCart.getState().takeKey(), expectedTotal: quote.total }));
      order = await send();
      if (CLOSED.includes(order.status)) { useCart.getState().dropKey(); order = await send(); }
    } catch (err) {
      const be = err instanceof BackendError ? err : null;
      if (be?.code === "phone") setErrors({ phone: be.message });
      else if (be?.code === "promo") { setErrors({ promoCode: be.message }); setPromoOpen(true); }
      else if (!be || be.code === "network") setErrors({ form: "Nous n'avons pas reçu de réponse. Vérifiez votre connexion, puis confirmez de nouveau : votre commande ne sera pas enregistrée deux fois." });
      else {
        setErrors({ form: be.message });
        if (be.code !== "cart") { retry(); loadLive(true); }   // prix, stock ou frais changés : on montre le panier tel qu'il est maintenant
      }
      setBusy(false);
      return;
    }
    // À partir d'ici la commande existe : le client est conduit à sa confirmation, qui en relira le détail. Il se peut qu'elle
    // vienne d'un envoi précédent, ou qu'il ait changé son panier pendant l'attente : ses derniers changements n'y sont alors pas.
    // (Un panier vidé entre-temps ne perd rien : un autre onglet l'a déjà commandé.)
    const outdated = order.changed || (useCart.getState().lines.length > 0 && cartMoved());
    setDone(true);
    // Accord donné à la commande : l'inscription est confirmée par un clic dans un e-mail avant tout envoi.
    if (offers && f.email.trim()) backend.subscribeNewsletter(f.email, "commande").catch(() => {});
    useCheckout.getState().finish({
      number: order.number, token: order.token, shippingToConfirm: order.shippingToConfirm, counted: false,
      customer: outdated ? null : { firstName: f.firstName.trim(), lastName: f.lastName.trim(), phone: f.phone, pickup: method === "pickup" },
    });
    // Le panier modifié reste, pour pouvoir refaire la commande si le client annule celle-ci.
    if (outdated) useCart.getState().dropKey(); else useCart.getState().clear();
    router.push(`/commande/confirmation/?n=${encodeURIComponent(order.number)}`);
  }

  if (done) return <div className="container-page py-14 text-center" role="status"><h1 className="text-2xl font-extrabold">Commande enregistrée</h1><p className="mt-2 text-navy-600">Un instant, nous affichons votre confirmation…</p></div>;
  if (!hydrated || !totals) return <div className="container-page py-10"><div className="h-96 animate-pulse rounded-[var(--radius-tile)] bg-white" aria-busy="true" /></div>;
  if (totals.lines.length === 0)
    return (
      <div className="container-page py-14 text-center">
        <h1 className="text-2xl font-extrabold">Votre panier est vide</h1>
        {/* Page rechargée ou retour arrière juste après l'envoi : on dit que la commande est passée. */}
        <p className="mt-2 text-navy-600">{last ? <>Votre commande <span className="whitespace-nowrap">{last.number}</span> est bien enregistrée.</> : "Ajoutez des produits avant de passer commande."}</p>
        {last ? <Link href="/commande/confirmation/" className="btn btn-primary mt-6">Voir ma commande</Link> : <Link href="/" className="btn btn-primary mt-6">Retour à la boutique</Link>}
      </div>
    );

  // Le devis de la base fait foi (prix, frais, remise). Un article qui bloque la commande n'y est pas compté : ses frais ne veulent alors rien dire.
  const settled = quote && !quote.errors.length ? quote : null;
  const subtotal = shownSubtotal(quote, totals);
  const discount = settled?.discount ?? 0;
  const toConfirm = settled != null && settled.shipping == null;
  const total = settled?.total ?? subtotal;
  const applyPromo = () => { setPromoApplied(typedPromo); setErrors((er) => ({ ...er, promoCode: undefined })); };
  const err = (k: keyof Errors) => errors[k] && <p className="field-error" id={`e-${k}`} role="alert">{errors[k]}</p>;
  const aria = (k: keyof Errors) => ({ id: `f-${k}`, "aria-invalid": !!errors[k], "aria-describedby": errors[k] ? `e-${k}` : undefined });
  const radio = (on: boolean) => `flex cursor-pointer items-start gap-3.5 rounded-2xl bg-white p-4 transition ${on ? "shadow-[inset_0_0_0_2px_var(--color-navy-900)]" : "shadow-[inset_0_0_0_1.5px_var(--color-navy-200)] hover:shadow-[inset_0_0_0_1.5px_var(--color-navy-400)]"}`;

  return (
    <div className="container-page pb-10 pt-8">
      <h1 className="text-3xl font-extrabold">Finaliser ma commande</h1>
      {!account && <p className="mt-2 text-sm text-navy-600">Pas besoin de compte. <Link href="/connexion/?retour=/commande/" className="font-semibold text-coral-700 underline underline-offset-2">Me connecter</Link> pour retrouver mes adresses.</p>}

      <form onSubmit={submit} noValidate className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="space-y-6">
          <fieldset className="min-w-0 rounded-[var(--radius-card)] bg-white p-5 shadow-[var(--shadow-card)] sm:p-7">
            <legend className="float-left mb-5 w-full font-display text-xl font-extrabold">1. Vos coordonnées</legend>
            <div className="clear-both grid gap-4 sm:grid-cols-2">
              <div><label className="field-label" htmlFor="f-firstName">Prénom</label><input className="field" autoComplete="given-name" maxLength={80} value={f.firstName} onChange={set("firstName")} {...aria("firstName")} />{err("firstName")}</div>
              <div><label className="field-label" htmlFor="f-lastName">Nom</label><input className="field" autoComplete="family-name" maxLength={80} value={f.lastName} onChange={set("lastName")} {...aria("lastName")} />{err("lastName")}</div>
              <div>
                <label className="field-label" htmlFor="f-phone">Téléphone</label>
                <input className="field" type="tel" inputMode="tel" autoComplete="tel" placeholder="20 123 456" maxLength={30} value={f.phone} onChange={set("phone")} {...aria("phone")} />
                {errors.phone ? err("phone") : <p className="field-hint">Nous vous appelons pour confirmer la commande.</p>}
              </div>
              <div>
                <label className="field-label" htmlFor="f-email">E-mail <span className="font-normal text-navy-500">(facultatif)</span></label>
                <input className="field" type="email" autoComplete="email" maxLength={254} value={f.email} onChange={set("email")} {...aria("email")} />
                {errors.email ? err("email") : <p className="field-hint">Pour recevoir le récapitulatif.</p>}
              </div>
            </div>
          </fieldset>

          <fieldset className="min-w-0 rounded-[var(--radius-card)] bg-white p-5 shadow-[var(--shadow-card)] sm:p-7">
            <legend className="float-left mb-5 w-full font-display text-xl font-extrabold">2. Livraison ou retrait</legend>
            <div className="clear-both grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Mode de réception">
              <label className={radio(method === "delivery")}>
                <input type="radio" name="method" className="mt-1 h-4 w-4 accent-navy-900" checked={method === "delivery"} onChange={() => setMethod("delivery")} />
                <span><span className="flex items-center gap-2 font-display font-bold"><Truck size={18} aria-hidden className="text-coral-600" /> Livraison à domicile</span><span className="mt-1 block text-sm text-navy-600">Partout en Tunisie, à partir de 9 DT.</span></span>
              </label>
              <label className={radio(method === "pickup")}>
                <input type="radio" name="method" className="mt-1 h-4 w-4 accent-navy-900" checked={method === "pickup"} onChange={() => setMethod("pickup")} />
                <span><span className="flex items-center gap-2 font-display font-bold"><MapPin size={18} aria-hidden className="text-coral-600" /> Retrait à la clinique vétérinaire AURA</span><span className="mt-1 block text-sm text-navy-600">Gratuit, à notre point de retrait.</span></span>
              </label>
            </div>

            {method === "delivery" ? (
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="field-label" htmlFor="f-governorate">Gouvernorat</label>
                  <select className="field" value={f.governorate} onChange={set("governorate")} autoComplete="address-level1" {...aria("governorate")}>
                    <option value="">Choisir…</option>
                    {GOVERNORATES.map((g) => <option key={g} value={g}>{g}</option>)}
                  </select>
                  {err("governorate")}
                </div>
                <div><label className="field-label" htmlFor="f-city">Ville ou délégation</label><input className="field" autoComplete="address-level2" maxLength={80} value={f.city} onChange={set("city")} {...aria("city")} />{err("city")}</div>
                <div className="sm:col-span-2">
                  <label className="field-label" htmlFor="f-address">Adresse</label>
                  <input className="field" autoComplete="street-address" placeholder="Rue, numéro, immeuble, repère" maxLength={300} value={f.address} onChange={set("address")} {...aria("address")} />
                  {errors.address ? err("address") : <p className="field-hint">Un repère (mosquée, pharmacie, école) aide le livreur à vous trouver.</p>}
                </div>
                <div><label className="field-label" htmlFor="f-postalCode">Code postal <span className="font-normal text-navy-500">(facultatif)</span></label><input className="field" inputMode="numeric" autoComplete="postal-code" maxLength={4} value={f.postalCode} onChange={set("postalCode")} {...aria("postalCode")} />{err("postalCode")}</div>
              </div>
            ) : (
              <p className="mt-5 rounded-2xl bg-sand p-4 text-sm leading-relaxed text-navy-700">Nous vous prévenons par téléphone dès que votre commande est prête à être retirée à la clinique vétérinaire AURA{site.address ? ` : ${site.address}${site.landmark ? `, ${site.landmark}` : ""}` : ""}. Vous réglez sur place.</p>
            )}
            <div className="mt-4">
              <label className="field-label" htmlFor="f-notes">Précision pour notre équipe <span className="font-normal text-navy-500">(facultatif)</span></label>
              <textarea className="field min-h-20" rows={2} maxLength={300} value={f.notes} onChange={set("notes")} id="f-notes" placeholder="Horaire préféré, étage, autre numéro à appeler…" />
            </div>
          </fieldset>

          <section className="rounded-[var(--radius-card)] bg-white p-5 shadow-[var(--shadow-card)] sm:p-7" aria-labelledby="t-pay">
            <h2 id="t-pay" className="font-display text-xl font-extrabold">3. Paiement</h2>
            <p className="mt-4 flex items-start gap-3.5 rounded-2xl bg-leaf-50 p-4 text-[0.9375rem] text-navy-800">
              <Banknote size={22} aria-hidden className="mt-0.5 shrink-0 text-leaf-600" />
              <span><strong className="font-semibold">{method === "pickup" ? "Paiement au retrait." : "Paiement à la livraison."}</strong> Vous réglez en espèces {method === "pickup" ? "sur place, au moment du retrait" : "au livreur, à la réception du colis"}. Aucun paiement en ligne.</span>
            </p>
          </section>
        </div>

        <aside className="lg:sticky lg:top-44 lg:self-start" aria-label="Votre commande">
          <div className="rounded-[var(--radius-card)] bg-white p-6 shadow-[var(--shadow-card)]">
            <h2 className="font-display text-lg font-extrabold">Votre commande <span className="text-sm font-normal text-navy-600">({plural(totals.count, "article", "articles")})</span></h2>
            {/* téléphone : tous les articles, à la suite. Ordinateur : au-delà de trois, la liste défile sur place (le bouton reste à l'écran) et s'estompe en bas */}
            <ul className={`mt-4 space-y-3 ${totals.lines.length > 3 ? "lg:-ml-0.5 lg:max-h-64 lg:overflow-y-auto lg:pb-6 lg:pl-0.5 lg:pr-1 lg:pt-1.5 lg:[mask-image:linear-gradient(to_bottom,#000_calc(100%-1.5rem),transparent)]" : ""}`}>
              {totals.lines.map((l) => (
                <li key={l.sku} className="flex items-center gap-3 text-sm">
                  <span className="relative shrink-0">
                    <img src={thumb(l.entry.i)} alt="" width={52} height={52} className="h-13 w-13 rounded-lg object-contain ring-1 ring-navy-100" style={{ width: 52, height: 52 }} />
                    <span className="absolute -right-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-navy-900 px-1 text-[0.6875rem] font-bold text-white">{l.qty}</span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block leading-snug"><ProductName name={l.entry.n} /></span>
                    <span className="mt-0.5 flex items-baseline justify-between gap-3"><span className="min-w-0 text-xs text-navy-500">{l.entry.l !== "Format unique" && l.entry.l}</span><span className="shrink-0 font-semibold tabular-nums">{formatPrice(l.total)}</span></span>
                  </span>
                </li>
              ))}
            </ul>

            <div className="mt-4 border-t border-line pt-4">
              {promoOpen ? (
                <div>
                  <label className="field-label" htmlFor="f-promoCode">Code promo</label>
                  <div className="flex gap-2">
                    <input className="field uppercase" value={f.promoCode} onChange={(e) => { set("promoCode")(e); if (!e.target.value.trim()) setPromoApplied(""); }} autoCapitalize="characters" onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); applyPromo(); } }} {...aria("promoCode")} />
                    <button type="button" className="btn btn-outline shrink-0" onClick={applyPromo} disabled={!f.promoCode.trim()}>Appliquer</button>
                  </div>
                  {errors.promoCode ? err("promoCode")
                    : quote?.promo && !quote.promo.valid ? <p className="field-error" role="alert">{quote.promo.message}</p>
                    : quote?.promo?.valid ? <p className="mt-1.5 text-[0.8125rem] font-semibold text-leaf-600" role="status">Code {quote.promo.code} appliqué.</p>
                    : null}
                  {promoApplied && <button type="button" className="mt-1.5 inline-flex min-h-11 items-center text-sm font-semibold text-navy-700 underline underline-offset-2" onClick={() => { setPromoApplied(""); setF({ promoCode: "" }); setErrors((er) => ({ ...er, promoCode: undefined })); }}>Retirer le code</button>}
                </div>
              ) : (
                <button type="button" className="inline-flex min-h-11 items-center text-sm font-semibold text-coral-700 underline underline-offset-2" onClick={() => setPromoOpen(true)}>J'ai un code promo</button>
              )}
            </div>

            <dl className={`mt-4 space-y-2.5 border-t border-line pt-4 text-[0.9375rem] transition-opacity ${quoting ? "opacity-60" : ""}`} aria-busy={quoting}>
              <div className="flex justify-between"><dt className="text-navy-600">Sous-total</dt><dd className="font-semibold tabular-nums">{formatPrice(subtotal)}</dd></div>
              {discount > 0 && <div className="flex justify-between"><dt className="text-navy-600">Remise{quote?.promo?.valid ? ` (${quote.promo.code})` : ""}</dt><dd className="font-semibold tabular-nums text-leaf-600">− {formatPrice(discount)}</dd></div>}
              <div className="flex justify-between gap-4">
                <dt className="text-navy-600">{method === "pickup" ? "Retrait à la clinique vétérinaire AURA" : "Livraison"}</dt>
                <dd className={`text-right font-semibold tabular-nums ${method === "pickup" || settled?.shipping === 0 ? "text-leaf-600" : ""}`}>
                  {method === "pickup" ? "Gratuit" : !settled ? (quoting ? "…" : "Non calculée") : toConfirm ? "À confirmer" : settled.shipping === 0 ? "Offerte" : formatPrice(settled.shipping!)}
                </dd>
              </div>
            </dl>
            {toConfirm && (
              <p className="mt-3 rounded-xl bg-amber-50 p-3 text-xs leading-relaxed text-amber-600">
                {settled!.shippingReason === "heavy" ? `Colis de plus de 50 kg${totals.weight && totals.weightExact ? ` (${formatWeight(totals.weight)})` : ""} : ` : "Article volumineux, ou poids à vérifier : "}nous vous confirmons les frais de livraison lors de l'appel de confirmation, avant tout envoi.
              </p>
            )}
            {failed && (
              <div className="mt-3 rounded-xl bg-coral-50 p-3 text-xs font-medium leading-relaxed text-coral-800" role="alert">
                {method === "pickup" ? "Le total n'a pas pu être vérifié." : "Les frais de livraison n'ont pas pu être calculés."} Vérifiez votre connexion, puis réessayez : vous confirmerez ensuite le montant exact.
                <button type="button" className="mt-1 flex min-h-11 items-center text-sm font-semibold underline underline-offset-2" onClick={retry}>Réessayer</button>
              </div>
            )}
            {unavailable.length > 0 && (
              <p className="mt-3 rounded-xl bg-coral-50 p-3 text-xs font-medium leading-relaxed text-coral-800" role="alert">
                N'est plus disponible : {unavailable.map((l) => l.entry.n).join(", ")}. <Link href="/panier/" className="underline">Modifier mon panier</Link>
              </p>
            )}
            <div className="mt-4 flex items-baseline justify-between border-t border-line pt-4">
              <span className="font-display font-bold">{method === "delivery" && (!settled || toConfirm) ? "Total hors livraison" : "Total à payer"}</span>
              <Price value={total} size="lg" />
            </div>

            <label className="mt-5 flex cursor-pointer items-start gap-3 text-sm text-navy-700">
              <input type="checkbox" id="f-terms" checked={terms} onChange={(e) => { setTerms(e.target.checked); setErrors((er) => ({ ...er, terms: undefined })); }} className="mt-0.5 h-[1.125rem] w-[1.125rem] shrink-0 accent-navy-900" aria-invalid={!!errors.terms} />
              <span>J'accepte les <Link href="/cgv/" target="_blank" className="font-semibold underline underline-offset-2">conditions générales de vente</Link> et la <Link href="/confidentialite/" target="_blank" className="font-semibold underline underline-offset-2">politique de confidentialité</Link>.</span>
            </label>
            {err("terms")}
            {f.email.trim() && !account?.marketingEmail && (
              <label className="mt-3 flex cursor-pointer items-start gap-3 text-sm text-navy-700">
                <input type="checkbox" id="f-offers" checked={offers} onChange={(e) => setOffers(e.target.checked)} className="mt-0.5 h-[1.125rem] w-[1.125rem] shrink-0 accent-navy-900" />
                <span>Je souhaite recevoir les conseils et les offres d'AURA PET SHOP par e-mail <span className="text-navy-500">(facultatif, désinscription en un clic)</span>.</span>
              </label>
            )}
            {(errors.form || (!unavailable.length && quote?.errors[0])) && <p className="mt-3 rounded-xl bg-coral-50 p-3 text-sm font-medium text-coral-800" role="alert">{errors.form || quote!.errors[0]}</p>}

            <button type="submit" disabled={busy || quoting || !quote} className="btn btn-primary btn-lg btn-block mt-5">{busy ? "Enregistrement…" : "Confirmer ma commande"}</button>
            <p className="mt-3 flex items-center justify-center gap-1.5 text-xs text-navy-500"><Lock size={13} aria-hidden /> Vos coordonnées servent uniquement à traiter la commande.</p>
          </div>
          <Link href="/panier/" className="mt-1 flex min-h-11 items-center justify-center text-sm font-semibold text-navy-700 underline underline-offset-2">Modifier mon panier</Link>
        </aside>
      </form>
    </div>
  );
}
