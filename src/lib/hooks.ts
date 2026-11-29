"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import type { VariantIndexEntry } from "./types";

const subscribe = () => () => {};
/** true une fois le composant monté côté navigateur (évite les écarts d'hydratation avec localStorage). */
export function useHydrated(): boolean {
  return useSyncExternalStore(subscribe, () => true, () => false);
}

let variantsPromise: Promise<Record<string, VariantIndexEntry>> | null = null;
export function loadVariants(): Promise<Record<string, VariantIndexEntry>> {
  if (!variantsPromise) variantsPromise = fetch("/data/variants.json").then((r) => r.json());
  return variantsPromise;
}
/** Index des variantes (prix, libellés, poids) chargé à la demande pour le panier. */
export function useVariants(enabled = true) {
  const [index, setIndex] = useState<Record<string, VariantIndexEntry> | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    loadVariants().then((v) => alive && setIndex(v));
    return () => { alive = false; };
  }, [enabled]);
  return index;
}

export function useLockBody(locked: boolean) {
  useEffect(() => {
    if (!locked) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, [locked]);
}
