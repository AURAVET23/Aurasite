"use client";
/** Événements e-commerce (format GA4). Envoyés au dataLayer s'il existe (GTM/GA4 branchés au lancement,
 *  après consentement). Sans outil d'analyse configuré, la fonction ne fait rien. */
type Params = Record<string, string | number | boolean | null | undefined | object>;
declare global { interface Window { dataLayer?: object[] } }

export function track(event: string, params: Params = {}): void {
  if (typeof window === "undefined") return;
  window.dataLayer?.push({ event, ...params });
}
