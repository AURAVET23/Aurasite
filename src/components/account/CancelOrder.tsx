"use client";
import { useState } from "react";
import { backend, canCancel, type Order } from "@/lib/backend";

/** Annulation par le client, possible tant que l'équipe n'a pas confirmé la commande. Rien n'est affiché au-delà.
 *  `accessKey` : jeton du lien de suivi ou téléphone saisi (inutile pour un client connecté). */
export function CancelOrder({ order, accessKey, onDone }: { order: Order; accessKey: string | null; onDone: (o: Order) => void }) {
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!canCancel(order)) return null;

  async function cancel() {
    setBusy(true); setError(null);
    try { onDone(await backend.cancelOrder(order.number, accessKey)); }
    catch (e) { setError((e as Error).message || "L'annulation n'a pas abouti. Réessayez ou contactez-nous."); setBusy(false); }
  }

  if (!ask) return <button type="button" className="btn btn-ghost btn-sm !text-coral-700" onClick={() => setAsk(true)}>Annuler cette commande</button>;
  return (
    <div className="rounded-2xl bg-coral-50 p-4" role="group" aria-label={`Annuler la commande ${order.number}`}>
      <p className="text-[0.9375rem] font-semibold text-navy-900">Annuler la commande <span className="whitespace-nowrap">{order.number} ?</span></p>
      <p className="mt-1 text-sm text-navy-700">Elle ne sera pas préparée et vous n'aurez rien à payer.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className="btn btn-navy btn-sm" onClick={cancel} disabled={busy}>{busy ? "Annulation…" : "Oui, annuler"}</button>
        <button type="button" className="btn btn-outline btn-sm" onClick={() => { setAsk(false); setError(null); }} disabled={busy}>Non, la garder</button>
      </div>
      {error && <p className="field-error" role="alert">{error}</p>}
    </div>
  );
}
