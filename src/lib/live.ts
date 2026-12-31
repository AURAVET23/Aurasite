"use client";
/** État « en direct » du catalogue. Le site est statique : prix, promotions et disponibilités
 *  sont relus dans la base (fonction catalog_live) pour qu'une modification faite dans
 *  l'administration soit visible tout de suite, sans reconstruire le site. */
import { useSyncExternalStore } from "react";
import { getSupabase } from "./supabase";
import { AVAILABILITY, type Availability } from "./availability";
import { shipping } from "./config";

/** q : quantité maximale par commande quand l'article est « chez le fournisseur » (relevé automatique), sinon null. */
export interface LiveVariant { p: number; c: number | null; a: Availability; ref: string; q: number | null }
export interface LiveProduct { min: number; max: number; compareAt: number | null; discount: number; orderable: boolean }
export interface Live { bySku: Record<string, LiveVariant>; byRef: Record<string, LiveProduct>; promoRefs: string[] }

const TTL = 90_000;
interface Reading { at: number; promise: Promise<Live | null> }
let cache: Reading | null = null;
let latest: Live | null = null;
const watchers = new Set<() => void>();

function build(raw: Record<string, [number, number | null, Availability, string, (number | null)?]>): Live {
  const bySku: Live["bySku"] = {};
  const groups: Record<string, LiveVariant[]> = {};
  for (const [sku, [p, c, a, ref, q]] of Object.entries(raw)) {
    const v = { p, c: c != null && c > p ? c : null, a, ref, q: a === "supplier" && typeof q === "number" && q > 0 ? q : null };
    bySku[sku] = v;
    (groups[ref] ??= []).push(v);
  }
  const byRef: Live["byRef"] = {};
  for (const [ref, list] of Object.entries(groups)) {
    const sellable = list.filter((v) => AVAILABILITY[v.a]?.orderable);
    const pool = sellable.length ? sellable : list;
    const cheapest = pool.reduce((a, b) => (a.p <= b.p ? a : b));
    byRef[ref] = {
      min: cheapest.p, max: Math.max(...pool.map((v) => v.p)), compareAt: cheapest.c,
      discount: Math.max(0, ...pool.map((v) => (v.c ? Math.round((1 - v.p / v.c) * 100) : 0))),
      orderable: sellable.length > 0,
    };
  }
  return { bySku, byRef, promoRefs: Object.keys(byRef).filter((r) => byRef[r].discount > 0) };
}

/** État du moment, relu au plus toutes les 90 secondes (`force` : tout de suite). Un échec n'est gardé que cinq secondes, et
 *  le dernier état connu reste affiché ; null si rien n'a encore pu être lu. */
export function loadLive(force = false): Promise<Live | null> {
  const sb = getSupabase();
  if (!sb) return Promise.resolve(null); // mode démonstration : prix du catalogue statique
  if (!force && cache && Date.now() - cache.at < TTL) return cache.promise;
  const mine: Reading = {
    at: Date.now(),
    promise: Promise.resolve(sb.rpc("catalog_live")).then(({ data, error }) => {
      if (error || !data) throw error;
      const live = build(data);
      if (cache === mine) { latest = live; watchers.forEach((w) => w()); }
      return live;
    }).catch(() => { mine.at = Date.now() - TTL + 5000; return latest; }),
  };
  cache = mine;
  return mine.promise;
}

const watch = (changed: () => void) => { watchers.add(changed); loadLive(); return () => { watchers.delete(changed); }; };
/** L'état en direct ; tout ce qui l'affiche suit ensemble une nouvelle lecture. */
export function useLive(): Live | null {
  return useSyncExternalStore(watch, () => latest, () => null);
}

/** Seuil de livraison offerte réglé dans l'administration (millimes), ou null s'il n'y en a pas. */
let thresholdPromise: Promise<number | null> | null = null;
export function loadFreeShippingThreshold(): Promise<number | null> {
  const sb = getSupabase();
  if (!sb) return Promise.resolve(shipping.freeThresholdMillimes);
  return (thresholdPromise ??= Promise.resolve(sb.from("settings").select("value").eq("key", "shipping.free_threshold_millimes").maybeSingle())
    .then(({ data, error }) => { if (error) throw error; return typeof data?.value === "number" && data.value > 0 ? data.value : null; })
    .catch(() => { thresholdPromise = null; return null; }));
}
