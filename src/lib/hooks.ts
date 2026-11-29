"use client";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useLive } from "./live";
import { asset } from "./config";
import { AVAILABILITY } from "./availability";
import type { VariantIndexEntry } from "./types";

const subscribe = () => () => {};
/** true une fois le composant monté côté navigateur (évite les écarts d'hydratation avec localStorage). */
export function useHydrated(): boolean {
  return useSyncExternalStore(subscribe, () => true, () => false);
}

let variantsPromise: Promise<Record<string, VariantIndexEntry>> | null = null;
export function loadVariants(): Promise<Record<string, VariantIndexEntry>> {
  if (!variantsPromise) variantsPromise = fetch(asset("/data/variants.json")).then((r) => r.json());
  return variantsPromise;
}
/** Index des variantes (libellés, poids, photos) chargé à la demande pour le panier,
 *  avec les prix et disponibilités relus en direct quand la base est reliée. */
export function useVariants(enabled = true) {
  const [index, setIndex] = useState<Record<string, VariantIndexEntry> | null>(null);
  const live = useLive();
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    loadVariants().then((v) => alive && setIndex(v));
    return () => { alive = false; };
  }, [enabled]);
  return useMemo(() => {
    if (!index || !live) return index;
    const out: Record<string, VariantIndexEntry> = {};
    for (const [sku, e] of Object.entries(index)) {
      const l = live.bySku[sku];
      out[sku] = l ? { ...e, p: l.p, c: l.c, off: !AVAILABILITY[l.a]?.orderable } : { ...e, off: true };
    }
    return out;
  }, [index, live]);
}

export function useLockBody(locked: boolean) {
  useEffect(() => {
    if (!locked) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, [locked]);
}
