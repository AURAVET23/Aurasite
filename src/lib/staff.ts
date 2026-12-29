"use client";
import { useEffect, useState } from "react";
import { getSupabase } from "./supabase";

/** Le compte connecté fait-il partie de l'équipe ? La base répond ; l'administration revérifie à chaque page. */
export async function isStaffAccount(): Promise<boolean> {
  const sb = getSupabase();
  if (!sb) return false;
  try { const { data, error } = await sb.rpc("is_staff"); return !error && data === true; } catch { return false; }
}

export function useIsStaff(accountId: string | null | undefined): boolean {
  const [staff, setStaff] = useState(false);
  useEffect(() => {
    let alive = true;
    if (!accountId) { setStaff(false); return; }
    isStaffAccount().then((v) => alive && setStaff(v));
    return () => { alive = false; };
  }, [accountId]);
  return staff;
}
