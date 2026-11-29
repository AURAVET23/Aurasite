"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { RotateCcw } from "lucide-react";
import type { Order } from "@/lib/backend/types";
import { loadVariants } from "@/lib/hooks";
import { useCart } from "@/store/cart";
import { track } from "@/lib/analytics";

/** Remet dans le panier les articles d'une commande passée encore en vente, puis ouvre le panier. */
export function ReorderButton({ order }: { order: Order }) {
  const router = useRouter();
  const [state, setState] = useState<"idle" | "busy" | "none">("idle");
  async function reorder() {
    setState("busy");
    try {
      const index = await loadVariants();
      const lines = order.lines.filter((l) => l.sku in index).map((l) => ({ sku: l.sku, qty: l.qty }));
      if (!lines.length) return setState("none");
      useCart.getState().restore(lines);
      track("reorder", { order: order.number, items: lines.length });
      router.push("/panier/");
    } catch { setState("idle"); }
  }
  if (state === "none") return <p className="text-sm text-navy-600" role="status">Ces articles ne sont plus au catalogue.</p>;
  return <button type="button" className="btn btn-outline btn-sm" onClick={reorder} disabled={state === "busy"}><RotateCcw size={16} aria-hidden /> Commander à nouveau</button>;
}
