"use client";
import { useState } from "react";
import { Star } from "lucide-react";
import { backend, BackendError, type Order } from "@/lib/backend";

/** Sous une commande livrée : inviter le client à noter chaque article reçu. */
export function ReviewPrompt({ order, onDone }: { order: Order; onDone: () => void }) {
  const [open, setOpen] = useState<string | null>(null);
  const [f, setF] = useState({ rating: 0, title: "", body: "" });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (order.status !== "delivered") return null;
  const lines = order.lines.filter((l) => l.itemId);
  if (!lines.length) return null;

  async function submit(e: React.FormEvent, itemId: string) {
    e.preventDefault();
    if (f.rating < 1) return setError("Choisissez une note de 1 à 5 étoiles.");
    setBusy(true); setError(null);
    try { await backend.submitReview({ itemId, ...f }); setOpen(null); setF({ rating: 0, title: "", body: "" }); onDone(); }
    catch (err) { setError(err instanceof BackendError ? err.message : "Votre avis n'a pas pu être enregistré."); }
    finally { setBusy(false); }
  }

  return (
    <div className="mt-3 rounded-[var(--radius-card)] bg-sand p-5">
      <h3 className="font-display text-base font-bold">Votre avis sur cette commande</h3>
      <ul className="mt-3 space-y-3">
        {lines.map((l) => (
          <li key={l.itemId} className="rounded-2xl bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="min-w-0 flex-1 text-sm font-medium">{l.name}{l.label !== "Format unique" ? ` – ${l.label}` : ""}</p>
              {l.review === "approved" ? <span className="badge badge-ok">Avis publié</span>
                : l.review === "pending" ? <span className="badge badge-wait">Avis en attente de validation</span>
                : l.review === "rejected" ? <span className="badge badge-mute">Avis non publié</span>
                : open !== l.itemId && <button type="button" className="btn btn-outline btn-sm" onClick={() => { setOpen(l.itemId!); setError(null); }}>Donner mon avis</button>}
            </div>
            {open === l.itemId && (
              <form onSubmit={(e) => submit(e, l.itemId!)} className="mt-4 space-y-3">
                <fieldset>
                  <legend className="field-label">Votre note</legend>
                  <div className="flex gap-1" role="radiogroup" aria-label="Note sur 5">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button key={n} type="button" role="radio" aria-checked={f.rating === n} aria-label={`${n} étoile${n > 1 ? "s" : ""}`} onClick={() => setF({ ...f, rating: n })} className="grid h-10 w-10 place-items-center rounded-full hover:bg-navy-50">
                        <Star size={24} aria-hidden className={n <= f.rating ? "fill-coral-500 text-coral-500" : "text-navy-300"} />
                      </button>
                    ))}
                  </div>
                </fieldset>
                <div><label className="field-label" htmlFor={`rv-t-${l.itemId}`}>Titre <span className="font-normal text-navy-500">(facultatif)</span></label><input id={`rv-t-${l.itemId}`} className="field" maxLength={80} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></div>
                <div><label className="field-label" htmlFor={`rv-b-${l.itemId}`}>Votre avis <span className="font-normal text-navy-500">(facultatif)</span></label><textarea id={`rv-b-${l.itemId}`} className="field min-h-24" rows={3} maxLength={1000} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} placeholder="Ce que votre animal en a pensé, la qualité, le format…" /></div>
                {error && <p className="field-error" role="alert">{error}</p>}
                <div className="flex gap-3"><button type="submit" className="btn btn-primary btn-sm" disabled={busy}>Envoyer mon avis</button><button type="button" className="btn btn-ghost btn-sm" onClick={() => setOpen(null)}>Annuler</button></div>
                <p className="text-xs text-navy-500">Votre avis est publié après validation, avec votre prénom et l'initiale de votre nom.</p>
              </form>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
