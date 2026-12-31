"use client";
import { useEffect, useState } from "react";
import Link from "@/components/ui/Link";
import { backend, type Order } from "@/lib/backend";
import { OrderCard } from "@/components/account/OrderCard";
import { ReviewPrompt } from "@/components/account/ReviewPrompt";
import { ReorderButton } from "@/components/account/ReorderButton";
import { CancelOrder } from "@/components/account/CancelOrder";
import { LoadError } from "@/components/account/LoadError";

export default function OrdersPage() {
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [failed, setFailed] = useState(false);
  const load = () => { setFailed(false); return backend.myOrders().then(setOrders).catch(() => setFailed(true)); };
  useEffect(() => { load(); }, []);
  return (
    <div>
      <h1 className="text-3xl font-extrabold">Mes commandes</h1>
      {failed ? <LoadError onRetry={load} /> : orders == null ? <div className="mt-6 h-60 animate-pulse rounded-[var(--radius-card)] bg-white" /> : orders.length === 0 ? (
        <div className="mt-6 rounded-[var(--radius-card)] bg-white p-6 shadow-[var(--shadow-card)]">
          <p className="font-display font-bold">Aucune commande pour le moment</p>
          <p className="mt-1 text-sm text-navy-600">Les commandes passées en étant connecté apparaissent ici. Pour une commande passée sans compte, utilisez le <Link href="/suivi-commande/" className="font-semibold text-coral-700 underline">suivi par numéro</Link>.</p>
        </div>
      ) : (
        <ul className="mt-6 space-y-5">
          {orders.map((o) => (
            <li key={o.number}>
              <OrderCard order={o} />
              <ReviewPrompt order={o} onDone={load} />
              <div className="mt-3 flex flex-wrap items-start gap-2"><ReorderButton order={o} /><CancelOrder order={o} accessKey={o.token || null} onDone={load} /></div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
