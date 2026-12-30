"use client";
import { useEffect, useState } from "react";
import { isDemo } from "./config";
import { getSupabase } from "./supabase";

/** Le compte connecté fait-il partie de l'équipe ? La base répond ; l'administration revérifie à chaque page. */
export async function isStaffAccount(): Promise<boolean> {
  const sb = getSupabase();
  if (!sb) return false;
  try { const { data, error } = await sb.rpc("is_staff"); return !error && data === true; } catch { return false; }
}

// Dernière réponse connue, gardée le temps de l'onglet : évite un écran d'attente à chaque page du compte.
const KEY = "aura-equipe";
function remembered(accountId: string): boolean | null {
  try { const [id, v] = (sessionStorage.getItem(KEY) ?? "").split(":"); return id === accountId ? v === "1" : null; } catch { return null; }
}

/** null tant que la base n'a pas répondu, puis true (équipe) ou false (client). Sans compte : false. */
export function useIsStaff(accountId: string | null | undefined, accountLoading = false): boolean | null {
  const [staff, setStaff] = useState<boolean | null>(isDemo ? false : null);
  useEffect(() => {
    if (isDemo) return;
    if (accountLoading) { setStaff(null); return; }
    if (!accountId) { setStaff(false); return; }
    let alive = true;
    setStaff(remembered(accountId));
    isStaffAccount().then((v) => {
      try { sessionStorage.setItem(KEY, `${accountId}:${v ? "1" : "0"}`); } catch { /* stockage indisponible */ }
      if (alive) setStaff(v);
    });
    return () => { alive = false; };
  }, [accountId, accountLoading]);
  return staff;
}
