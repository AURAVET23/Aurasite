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
    // Profil ou session non relus cette fois (réseau) : le dernier état connu reste, un formulaire ouvert ne se vide pas.
    const load = () => backend.currentAccount().then((a) => alive && setState((s) => ({ account: a?.partial && s.account?.id === a.id ? s.account : a, loading: false }))).catch(() => alive && setState((s) => ({ ...s, loading: false })));
    load();
    const off = backend.onAuthChange(load);
    return () => { alive = false; off(); };
  }, [tick]);
  return { ...state, refresh: () => setTick((t) => t + 1) };
}
