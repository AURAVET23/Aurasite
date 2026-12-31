"use client";
import { useCallback, useEffect, useRef, useState } from "react";

/** Réponse de la base à la question du moment. `key` dit laquelle (onglet, recherche… ; null : aucune) : dès qu'elle change, la
 *  réponse d'avant disparaît, et celle qui arrive trop tard est ignorée au lieu de s'afficher sous le mauvais onglet.
 *  `size` (nombre de lignes voulues) repose la question sans vider la liste ; `wait` laisse finir la frappe.
 *  `reload` repose la question du moment, même appelé par une action commencée sous un autre onglet. */
export function useAnswer<T>(key: string | null, ask: () => Promise<T>, { wait = 0, size = 0 } = {}) {
  const [got, setGot] = useState<{ key: string | null; data: T | null; error: string | null }>({ key, data: null, error: null });
  const now = useRef({ key, ask, turn: 0 });
  useEffect(() => { now.current.key = key; now.current.ask = ask; });
  const reload = useCallback(async () => {
    const { key, ask } = now.current, turn = ++now.current.turn;
    if (key === null) return;
    const last = () => turn === now.current.turn;
    try { const data = await ask(); if (last()) setGot({ key, data, error: null }); }
    catch (e) { if (last()) setGot((g) => ({ key, data: g.key === key ? g.data : null, error: (e as Error).message })); }
  }, []);
  useEffect(() => {
    const t = window.setTimeout(reload, wait);
    return () => { window.clearTimeout(t); now.current.turn++; };
  }, [key, size, wait, reload]);
  return { ...(got.key === key ? got : { data: null, error: null }), reload };
}

/** Relit toutes les `ms`, et aussitôt que l'onglet revient au premier plan. Onglet caché : rien, sauf si `hidden`. */
export function useRefresh(reload: () => void, ms: number, hidden = false) {
  useEffect(() => {
    const t = window.setInterval(() => { if (hidden || !document.hidden) reload(); }, ms);
    const back = () => { if (!document.hidden) reload(); };
    document.addEventListener("visibilitychange", back);
    return () => { window.clearInterval(t); document.removeEventListener("visibilitychange", back); };
  }, [reload, ms, hidden]);
}
