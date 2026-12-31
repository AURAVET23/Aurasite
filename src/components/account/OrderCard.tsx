/* eslint-disable @next/next/no-img-element */
import { asset } from "@/lib/config";
import Link from "@/components/ui/Link";
import { ProductName } from "@/components/product/ProductName";
import { Check } from "lucide-react";
import { ORDER_STATUS, type Order } from "@/lib/backend/types";
import { formatPrice } from "@/lib/format";

const STEPS = ["Reçue", "Confirmée", "Préparée", "Expédiée", "Livrée"];
const thumb = (file: string | null) => (file ? asset(`/media/p/s/${file.replace(/\.[^.]+$/, "")}.webp`) : asset("/brand/photo-a-venir.webp"));
export const dateFr = (iso: string) => new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });

/** Ce que voit le client : l'attente d'un article chez le fournisseur est une étape interne, montrée « En préparation ». */
const clientStatus = (status: Order["status"]) => ORDER_STATUS[status === "awaiting_supplier" ? "preparing" : status];

export function StatusBadge({ status, team = false }: { status: Order["status"]; team?: boolean }) {
  const s = team ? ORDER_STATUS[status] : clientStatus(status);
  const tone = s.tone === "ok" ? "badge-ok" : s.tone === "wait" ? "badge-wait" : s.tone === "bad" ? "bg-coral-50 text-coral-800" : "badge-mute";
  return <span className={`badge ${tone}`}>{s.label}</span>;
}

/** Récapitulatif d'une commande : statut, étapes, lignes, totaux. */
export function OrderCard({ order, expanded = true }: { order: Order; expanded?: boolean }) {
  const s = clientStatus(order.status), pickup = order.deliveryMethod === "pickup";
  const steps = pickup ? ["Reçue", "Confirmée", "Préparée", "Prête au retrait", "Retirée"] : STEPS;
  const step = pickup && order.status === "ready_to_ship" ? 3 : s.step;   // « Prête » : à retirer, ou encore à expédier
  return (
    <article className="rounded-[var(--radius-card)] bg-white p-5 shadow-[var(--shadow-card)] sm:p-7">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-extrabold">Commande <span className="whitespace-nowrap">{order.number}</span></h2>
          <p className="text-sm text-navy-600">Passée le {dateFr(order.createdAt)} · {pickup ? "Retrait à la clinique vétérinaire AURA" : "Livraison à domicile"}</p>
        </div>
        <StatusBadge status={order.status} />
      </header>

      {step >= 0 ? (
        <ol className="mt-6 grid grid-cols-5 gap-1" aria-label="Avancement de la commande">
          {steps.map((label, i) => {
            const done = i <= step;
            return (
              <li key={label} className="text-center" aria-current={i === step ? "step" : undefined}>
                <span className={`relative mx-auto grid h-7 w-7 place-items-center rounded-full text-xs font-bold ${done ? "bg-navy-900 text-white" : "bg-navy-100 text-navy-500"}`}>{done ? <Check size={14} aria-hidden /> : i + 1}</span>
                <span className={`mt-1.5 block text-[0.6875rem] leading-tight max-[359px]:tracking-tighter sm:text-xs ${done ? "font-semibold text-navy-900" : "text-navy-500"}`}>{label}</span>
              </li>
            );
          })}
        </ol>
      ) : null}
      <p className="mt-4 text-sm text-navy-700">{s.help}</p>

      {expanded && (
        <>
          <ul className="mt-5 divide-y divide-line border-y border-line">
            {order.lines.map((l) => (
              <li key={l.sku} className="flex items-center gap-3 py-3 text-sm">
                <img src={thumb(l.image)} alt="" width={48} height={48} className="h-12 w-12 shrink-0 rounded-lg object-contain ring-1 ring-navy-100" />
                <span className="min-w-0 flex-1">
                  {l.slug ? <Link href={`/p/${l.slug}/`} className="block font-medium leading-snug hover:underline"><ProductName name={l.name} /></Link> : <span className="block font-medium leading-snug"><ProductName name={l.name} /></span>}
                  <span className="mt-0.5 flex items-baseline justify-between gap-3">
                    <span className="min-w-0 text-xs text-navy-500">{l.label !== "Format unique" ? `${l.label} · ` : ""}Quantité {l.qty}</span>
                    <span className="shrink-0 font-semibold tabular-nums">{formatPrice(l.total)}</span>
                  </span>
                </span>
              </li>
            ))}
          </ul>
          <dl className="mt-4 space-y-1.5 text-sm">
            <div className="flex justify-between"><dt className="text-navy-600">Sous-total</dt><dd className="tabular-nums">{formatPrice(order.subtotal)}</dd></div>
            {order.discount > 0 && <div className="flex justify-between"><dt className="text-navy-600">Remise</dt><dd className="tabular-nums text-leaf-600">− {formatPrice(order.discount)}</dd></div>}
            <div className="flex justify-between"><dt className="text-navy-600">{pickup ? "Retrait" : "Livraison"}</dt><dd className="tabular-nums">{order.shipping == null ? "À confirmer par téléphone" : order.shipping === 0 ? "Gratuit" : formatPrice(order.shipping)}</dd></div>
            <div className="flex justify-between pt-1.5 font-display text-base font-extrabold"><dt>{order.shipping == null ? "Total hors livraison" : "Total"}</dt><dd className="tabular-nums">{formatPrice(order.total)}</dd></div>
          </dl>
        </>
      )}
    </article>
  );
}
