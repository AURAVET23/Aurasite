"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { RotateCcw } from "lucide-react";
import { backend, type Order } from "@/lib/backend";
import { useCart } from "@/store/cart";
import { OrderCard } from "@/components/account/OrderCard";
import { ReviewPrompt } from "@/components/account/ReviewPrompt";

export default function OrdersPage() {
  const [orders, setOrders] = useState<Order[] | null>(null);
  const add = useCart((s) => s.add);
  const load = () => backend.myOrders().then(setOrders).catch(() => setOrders([]));
  useEffect(() => { load(); }, []);
  return (
    <div>
      <h1 className="text-3xl font-extrabold">Mes commandes</h1>
      {orders == null ? <div className="mt-6 h-60 animate-pulse rounded-[var(--radius-card)] bg-white" /> : orders.length === 0 ? (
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
              <button type="button" className="btn btn-outline btn-sm mt-3" onClick={() => o.lines.forEach((l) => add(l.sku, l.qty))}><RotateCcw size={15} aria-hidden /> Commander à nouveau</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
