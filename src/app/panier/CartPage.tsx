"use client";
/* eslint-disable @next/next/no-img-element */
import { useEffect, useMemo, useState } from "react";
import Link from "@/components/ui/Link";
import { ProductName } from "@/components/product/ProductName";
import { Banknote, Check, MapPin, MessageCircle, ShoppingBag, Trash2, Truck } from "lucide-react";
import { useCart } from "@/store/cart";
import { useHydrated, useVariants } from "@/lib/hooks";
import { computeCart } from "@/lib/cart-math";
import { shownSubtotal, useQuote } from "@/lib/use-quote";
import { formatPrice, formatWeight } from "@/lib/format";
import { COMPLEMENTS } from "@/lib/complements";
import { allCards, type SearchDoc } from "@/lib/search";
import { track } from "@/lib/analytics";
import { loadFreeShippingThreshold } from "@/lib/live";
import { whatsappLink } from "@/lib/config";
import { Price } from "@/components/ui/Price";
import { QtyStepper, thumb } from "@/components/cart/CartDrawer";
import { ProductRow } from "@/components/product/ProductRow";

export function CartPage() {
  const hydrated = useHydrated();
  const { lines, setQty, remove, restore, dropped } = useCart();
  const index = useVariants(hydrated);
  const [restored, setRestored] = useState<number | null>(null);
  const [threshold, setThreshold] = useState<number | null>(null);
  useEffect(() => { loadFreeShippingThreshold().then(setThreshold); }, []);
  // Lien « Reprendre mon panier » ou « Recommander » reçu par e-mail : /panier/?reprendre=SKU:2,SKU:1
  useEffect(() => {
    if (!hydrated || !index) return;
    const q = new URLSearchParams(window.location.search), raw = q.get("reprendre");
    if (!raw) return;
    const wanted = raw.split(",").map((part) => { const [sku, n] = part.split(":"); return { sku: (sku ?? "").trim(), qty: Number(n) }; })
      .filter((l) => l.sku in index && !index[l.sku].off && Number.isInteger(l.qty) && l.qty > 0).slice(0, 30);
    if (wanted.length) restore(wanted);
    setRestored(wanted.length);
    q.delete("reprendre");
    window.history.replaceState(null, "", window.location.pathname + (q.toString() ? `?${q}` : ""));
  }, [hydrated, index, restore]);
  const [cardsData, setCardsData] = useState<SearchDoc[]>([]);
  useEffect(() => { allCards().then(setCardsData).catch(() => {}); }, []);
  const totals = index ? computeCart(lines, index) : null;
  const { quote, loading: quoting, failed, retry } = useQuote(hydrated ? lines : [], totals, "delivery", "", "");

  // Vente complémentaire : produits des rayons associés à ceux du panier, absents du panier.
  const suggestions = useMemo(() => {
    if (!totals || !cardsData.length) return [];
    const slugs = new Set(totals.lines.map((l) => l.entry.s));
    const inCart = cardsData.filter((c) => slugs.has(c.slug));
    const targets = [...new Set(inCart.flatMap((c) => COMPLEMENTS[c.category] ?? []))];
    const species = new Set(inCart.flatMap((c) => c.species));
    const pool = cardsData.filter((c) => targets.includes(c.category) && !slugs.has(c.slug) && c.image && c.species.some((s) => species.has(s)));
    const out: SearchDoc[] = [];
    for (let i = 0; out.length < 8 && i < 5; i++) for (const t of targets) { const x = pool.filter((c) => c.category === t)[i]; if (x && out.length < 8) out.push(x); }
    return out;
  }, [totals, cardsData]);

  useEffect(() => { if (totals?.lines.length) track("view_cart", { value: totals.subtotal / 1000, currency: "TND" }); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [!!totals]);

  if (!hydrated || !totals) return <div className="container-page py-10"><div className="h-80 animate-pulse rounded-[var(--radius-tile)] bg-white" aria-busy="true" /></div>;

  if (totals.lines.length === 0)
    return (
      <div className="container-page py-14">
        {dropped > 0 && <p className="mx-auto mb-5 max-w-lg rounded-xl bg-amber-50 p-3 text-sm font-medium text-amber-600" role="status">{dropped > 1 ? `${dropped} articles de votre ancien panier ne sont plus au catalogue : ils ont été retirés.` : "Un article de votre ancien panier n'est plus au catalogue : il a été retiré."}</p>}
        {restored === 0 && <p className="mx-auto mb-5 max-w-lg rounded-xl bg-amber-50 p-3 text-sm font-medium text-amber-600" role="status">Les articles de ce lien ne sont plus disponibles. Retrouvez des produits équivalents dans les rayons.</p>}
        <div className="mx-auto flex max-w-lg flex-col items-center gap-4 rounded-[var(--radius-tile)] bg-white p-10 text-center shadow-[var(--shadow-card)]">
          <span className="grid h-20 w-20 place-items-center rounded-full bg-peach text-coral-700"><ShoppingBag size={34} aria-hidden /></span>
          <h1 className="text-2xl font-extrabold">Votre panier est vide</h1>
          <p className="text-navy-600">Ajoutez des produits depuis les rayons : ils vous attendront ici, même si vous fermez la page.</p>
          <div className="flex flex-wrap justify-center gap-3"><Link href="/chat/" className="btn btn-primary">Rayon chat</Link><Link href="/chien/" className="btn btn-outline">Rayon chien</Link></div>
        </div>
      </div>
    );

  // Un article qui bloque la commande n'est pas compté dans le devis : ses frais ne veulent alors rien dire.
  const settled = quote && !quote.errors.length ? quote : null;
  const subtotal = shownSubtotal(quote, totals);
  const flagged = totals.lines.some((l) => l.entry.off || (l.entry.q != null && l.qty > l.entry.q));   // déjà signalé sur sa ligne

  return (
    <div className="container-page pb-8 pt-8">
      <h1 className="text-3xl font-extrabold">Mon panier <span className="text-lg font-semibold text-navy-500">({totals.count} article{totals.count > 1 ? "s" : ""})</span></h1>
      {dropped > 0 && <p className="mt-4 rounded-xl bg-amber-50 p-3 text-sm font-medium text-amber-600" role="status">{dropped > 1 ? `${dropped} articles de votre ancien panier ne sont plus au catalogue : ils ont été retirés.` : "Un article de votre ancien panier n'est plus au catalogue : il a été retiré."}</p>}
      {restored != null && restored > 0 && <p className="mt-4 flex items-center gap-2 rounded-xl bg-leaf-50 p-3 text-sm font-semibold text-leaf-600" role="status"><Check size={18} aria-hidden /> Vos articles sont dans le panier. Vérifiez les quantités avant de commander.</p>}
      <div className="mt-6 grid gap-8 lg:grid-cols-[1fr_23rem]">
        <ul className="space-y-3">
          {totals.lines.map((l) => (
            <li key={l.sku} className="flex gap-4 rounded-[var(--radius-card)] bg-white p-4 shadow-[var(--shadow-card)]">
              <Link href={`/p/${l.entry.s}/`} className="shrink-0"><img src={thumb(l.entry.i)} alt="" width={104} height={104} className="h-20 w-20 rounded-xl object-contain sm:h-[6.5rem] sm:w-[6.5rem]" /></Link>
              <div className="flex min-w-0 flex-1 flex-col">
                {l.entry.b && <p className="text-xs font-semibold text-navy-500">{l.entry.b}</p>}
                <Link href={`/p/${l.entry.s}/`} className="min-h-6 font-medium leading-snug hover:underline"><ProductName name={l.entry.n} brand={l.entry.b} /></Link>
                {l.entry.l !== "Format unique" && <p className="mt-0.5 text-sm text-navy-600">{l.entry.l}</p>}
                {l.entry.o && <p className="mt-0.5 text-xs text-navy-500">Photo d'un autre modèle de la gamme.</p>}
                {l.entry.v && <p className="mt-1 text-xs font-semibold text-navy-700">Gamme vétérinaire : sur recommandation de votre vétérinaire.</p>}
                {l.entry.off && <p className="mt-1 text-xs font-semibold text-coral-700" role="alert">Cet article n'est plus disponible : retirez-le pour pouvoir commander.</p>}
                {!l.entry.off && l.entry.q != null && l.qty > l.entry.q && <p className="mt-1 text-xs font-semibold text-coral-700" role="alert">{l.entry.q} disponible{l.entry.q > 1 ? "s" : ""} pour le moment : réduisez la quantité pour pouvoir commander.</p>}
                <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-3">
                  <div className="flex items-center gap-2">
                    <QtyStepper small value={l.qty} onChange={(n) => setQty(l.sku, n)} label={l.entry.n} max={l.entry.q} />
                    <button type="button" className="grid h-11 w-11 place-items-center rounded-full text-navy-500 hover:bg-coral-50 hover:text-coral-700" onClick={() => { remove(l.sku); track("remove_from_cart", { item_id: l.sku }); }} aria-label={`Retirer ${l.entry.n} du panier`}><Trash2 size={17} aria-hidden /></button>
                  </div>
                  <div className="ml-auto text-right">
                    <Price value={l.total} />
                    {l.entry.c ? <p className="text-xs text-navy-500"><span className="line-through">{formatPrice(l.entry.c * l.qty)}</span></p> : l.qty > 1 && <p className="text-xs text-navy-500">{formatPrice(l.entry.p)} l'unité</p>}
                  </div>
                </div>
              </div>
            </li>
          ))}
        </ul>

        <aside className="lg:sticky lg:top-44 lg:self-start" aria-label="Récapitulatif">
          <div className="rounded-[var(--radius-card)] bg-white p-6 shadow-[var(--shadow-card)]">
            <h2 className="font-display text-lg font-extrabold">Récapitulatif</h2>
            {/* La livraison n'est offerte que si un tarif s'applique : pas de promesse quand les frais sont à confirmer. */}
            {threshold != null && (quote ? settled?.shipping != null : !failed) && (() => {
              const left = threshold - subtotal;
              return (
                <div className="mt-4 rounded-xl bg-sand p-3" role="status">
                  <p className="text-sm font-semibold text-navy-900">{left > 0 ? <>Plus que {formatPrice(left)} pour la livraison offerte</> : "Livraison offerte sur cette commande"}</p>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-white" aria-hidden><div className="h-full rounded-full bg-coral-500" style={{ width: `${Math.min(100, Math.round((subtotal / threshold) * 100))}%` }} /></div>
                </div>
              );
            })()}
            <dl className="mt-4 space-y-2.5 text-[0.9375rem]">
              <div className="flex justify-between"><dt className="text-navy-600">Sous-total</dt><dd className="font-semibold tabular-nums">{formatPrice(subtotal)}</dd></div>
              <div className="flex justify-between gap-4">
                <dt className="text-navy-600">Livraison à domicile</dt>
                <dd className="text-right font-semibold tabular-nums">{!settled ? (quoting ? "…" : "Non calculée") : settled.shipping == null ? "À confirmer" : settled.shipping === 0 ? "Offerte" : formatPrice(settled.shipping)}</dd>
              </div>
              <div className="flex justify-between"><dt className="text-navy-600">Retrait à la clinique vétérinaire AURA</dt><dd className="font-semibold text-leaf-600">Gratuit</dd></div>
            </dl>
            {failed && (
              <p className="mt-3 rounded-xl bg-coral-50 p-3 text-xs font-medium leading-relaxed text-coral-800" role="alert">
                Les frais de livraison n'ont pas pu être calculés. Vérifiez votre connexion.
                <button type="button" className="mt-1 flex min-h-11 items-center text-sm font-semibold underline underline-offset-2" onClick={retry}>Réessayer</button>
              </p>
            )}
            {!flagged && quote?.errors[0] && <p className="mt-3 rounded-xl bg-coral-50 p-3 text-sm font-medium text-coral-800" role="alert">{quote.errors[0]}</p>}
            {settled && settled.shipping == null && (
              <p className="mt-3 rounded-xl bg-amber-50 p-3 text-xs leading-relaxed text-amber-600">
                {settled.shippingReason === "heavy" ? `Votre colis dépasse 50 kg${totals.weight && totals.weightExact ? ` (${formatWeight(totals.weight)})` : ""} : ` : "Un article de votre panier est volumineux, ou son poids reste à vérifier : "}
                nous vous confirmons les frais de livraison par téléphone avant l'envoi. Rien n'est facturé sans votre accord.
              </p>
            )}
            <div className="mt-4 flex items-baseline justify-between border-t border-line pt-4">
              <span className="font-display font-bold">Total hors livraison</span>
              <Price value={subtotal} size="lg" />
            </div>
            <Link href="/commande/" className="btn btn-primary btn-lg btn-block mt-5" onClick={() => track("begin_checkout", { value: totals.subtotal / 1000, currency: "TND" })}>Passer la commande</Link>
            <p className="mt-3 text-center text-xs text-navy-500">Sans création de compte. Vous payez à la réception.</p>
            {(() => {
              // Commande par WhatsApp : proposée seulement si la boutique a renseigné son numéro.
              const wa = whatsappLink(["Bonjour AURA PET SHOP, je souhaite commander :", ...totals.lines.filter((l) => !l.entry.off).map((l) => `- ${l.qty} × ${l.entry.n}${l.entry.l !== "Format unique" ? ` (${l.entry.l})` : ""}`), `Total hors livraison : ${formatPrice(subtotal)}`].join("\n"));
              return wa ? <a href={wa} target="_blank" rel="noopener" className="btn btn-outline btn-block mt-3" onClick={() => track("whatsapp_order", { value: totals.subtotal / 1000 })}><MessageCircle size={18} aria-hidden /> Commander sur WhatsApp</a> : null;
            })()}
          </div>
          <ul className="mt-4 space-y-2.5 px-2 text-sm text-navy-700">
            <li className="flex items-center gap-2.5"><Banknote size={18} aria-hidden className="text-coral-600" /> Paiement à la livraison</li>
            <li className="flex items-center gap-2.5"><Truck size={18} aria-hidden className="text-coral-600" /> Livraison partout en Tunisie</li>
            <li className="flex items-center gap-2.5"><MapPin size={18} aria-hidden className="text-coral-600" /> Retrait gratuit à la clinique vétérinaire AURA</li>
          </ul>
        </aside>
      </div>

      {suggestions.length > 0 && (
        <section className="mt-14" aria-labelledby="t-sugg">
          <h2 id="t-sugg" className="mb-6 text-2xl font-extrabold">Pour compléter votre panier</h2>
          <ProductRow items={suggestions} label="Suggestions pour compléter le panier" />
        </section>
      )}
    </div>
  );
}
