"use client";
import { useEffect, useState } from "react";
import { isDemo } from "../config";
import { localBackend } from "./local";
import { supabaseBackend } from "./supabase";
import type { Account, Backend } from "./types";

export * from "./types";

/** Supabase si les clés sont présentes, sinon le mode démonstration local. */
export const backend: Backend = isDemo ? localBackend : supabaseBackend;

export function useAccount(): { account: Account | null; loading: boolean; refresh: () => void } {
  const [state, setState] = useState<{ account: Account | null; loading: boolean }>({ account: null, loading: true });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    const load = () => backend.currentAccount().then((account) => alive && setState({ account, loading: false })).catch(() => alive && setState({ account: null, loading: false }));
    load();
    const off = backend.onAuthChange(load);
    return () => { alive = false; off(); };
  }, [tick]);
  return { ...state, refresh: () => setTick((t) => t + 1) };
}
