"use client";
import { useEffect, useState } from "react";
import { backend, BackendError, type Order } from "@/lib/backend";
import { OrderCard } from "@/components/account/OrderCard";
import { CancelOrder } from "@/components/account/CancelOrder";

export function Tracking() {
  const [number, setNumber] = useState("");
  const [phone, setPhone] = useState("");
  const [order, setOrder] = useState<Order | null>(null);
  const [state, setState] = useState<"idle" | "busy" | "notfound">("idle");
  const [error, setError] = useState<string | null>(null);
  const [key, setKey] = useState<string | null>(null); // jeton du lien ou téléphone qui a ouvert la commande

  async function lookup(n: string, k: string) {
    setState("busy"); setError(null);
    try {
      const o = await backend.trackOrder(n, k);
      setOrder(o);
      setKey(o ? k : null);
      setState(o ? "idle" : "notfound");
    } catch (err) {
      // La base explique elle-même un refus (trop d'essais) : ce n'est pas une panne de connexion.
      setState("idle");
      setError(err instanceof BackendError && err.code !== "network" ? err.message : "La recherche n'a pas abouti. Vérifiez votre connexion et réessayez.");
    }
  }
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const n = q.get("n"), t = q.get("t");
    if (n) setNumber(n);
    if (n && t) lookup(n, t);
  }, []);

  return (
    <div className="container-page max-w-3xl pb-10 pt-8">
      <h1 className="text-3xl font-extrabold">Suivre ma commande</h1>
      <p className="mt-2 text-navy-700">Indiquez le numéro reçu à la confirmation et le téléphone utilisé pour commander.</p>
      <form className="mt-6 grid gap-4 rounded-[var(--radius-card)] bg-white p-5 shadow-[var(--shadow-card)] sm:grid-cols-[1fr_1fr_auto] sm:items-end sm:p-6" onSubmit={(e) => { e.preventDefault(); lookup(number, phone); }}>
        <div><label className="field-label" htmlFor="t-number">Numéro de commande</label><input id="t-number" className="field" required value={number} onChange={(e) => setNumber(e.target.value)} placeholder="AP-261129-7KQ4MX" autoCapitalize="characters" /></div>
        <div><label className="field-label" htmlFor="t-phone">Téléphone</label><input id="t-phone" className="field" required type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="20 123 456" /></div>
        <button type="submit" className="btn btn-navy" disabled={state === "busy"}>{state === "busy" ? "Recherche…" : "Voir ma commande"}</button>
      </form>
      {state === "notfound" && <p className="mt-5 rounded-2xl bg-coral-50 p-4 text-[0.9375rem] font-medium text-coral-800" role="alert">Aucune commande ne correspond à ce numéro et à ce téléphone. Vérifiez les deux, ou contactez-nous.</p>}
      {error && <p className="mt-5 rounded-2xl bg-coral-50 p-4 text-[0.9375rem] font-medium text-coral-800" role="alert">{error}</p>}
      {order && <div className="mt-6"><OrderCard order={order} /><div className="mt-3"><CancelOrder order={order} accessKey={key} onDone={setOrder} /></div></div>}
    </div>
  );
}
