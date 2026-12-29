// AURA PET SHOP — fonction Edge du relevé de stock fournisseur.
//
// Réveillée toutes les 5 minutes par la base (pg_cron, en-tête « apikey » = clé publique du projet).
//   1. demande un lot à la base (supplier_stock_claim) : c'est la base qui fixe le rythme et peut répondre « rien » ;
//   2. lit la quantité de chaque article sur le site du fournisseur (core.ts) ;
//   3. rend son compte rendu (supplier_stock_report) : la base seule décide de ce qui change.
// Aucun secret propre à cette fonction, aucun compte chez le fournisseur.
// Avec ?catalogue=1 : recherche des nouveaux articles du fournisseur (catalog.ts), une fois par jour.
// Essai à la main : ajouter ?attendre=1 pour recevoir le bilan du passage au lieu d'un simple accusé.
import { createClient } from "npm:@supabase/supabase-js@2";
import { type Item, readBatch } from "./core.ts";
import { type Claim, scanCatalog } from "./catalog.ts";

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void } | undefined;

const env = (k: string) => (Deno.env.get(k) ?? "").trim();
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const reason = (e: unknown) => (e instanceof Error ? e.message : String(e));

function secretKey(): string {
  try {
    const keys = JSON.parse(env("SUPABASE_SECRET_KEYS") || "{}");
    if (typeof keys.default === "string" && keys.default) return keys.default;
  } catch { /* variable absente ou illisible : clé historique ci-dessous */ }
  return env("SUPABASE_SERVICE_ROLE_KEY");
}
function publicKeys(): string[] {
  const out: string[] = [];
  try { out.push(...Object.values(JSON.parse(env("SUPABASE_PUBLISHABLE_KEYS") || "{}")).filter((v): v is string => typeof v === "string")); } catch { /* idem */ }
  if (env("SUPABASE_ANON_KEY")) out.push(env("SUPABASE_ANON_KEY"));
  return out;
}

async function pass(): Promise<Record<string, unknown>> {
  const sb = createClient(env("SUPABASE_URL"), secretKey(), { auth: { persistSession: false, autoRefreshToken: false } });
  const claim = await sb.rpc("supplier_stock_claim");
  if (claim.error) return { error: claim.error.message };
  const items = (claim.data?.items ?? []) as Item[];
  if (!items.length) return { checked: 0, reason: claim.data?.reason ?? "nothing" };

  const { results, note } = await readBatch(items, (url, init) => fetch(url, init));
  const report = await sb.rpc("supplier_stock_report", { p_run: claim.data.run, p_results: results, p_note: note });
  if (report.error) return { error: report.error.message };
  return { checked: items.length, note, ...report.data };
}

/** Recherche quotidienne des nouveaux articles (?catalogue=1) : la base dit quelles pages lire et range les trouvailles. */
async function catalogue(): Promise<Record<string, unknown>> {
  const sb = createClient(env("SUPABASE_URL"), secretKey(), { auth: { persistSession: false, autoRefreshToken: false } });
  const claim = await sb.rpc("supplier_catalog_claim");
  if (claim.error) return { error: claim.error.message };
  if (!claim.data?.base) return { scanned: 0, reason: claim.data?.reason ?? "nothing" };
  const r = await scanCatalog(claim.data as Claim, (url, init) => fetch(url, init));
  const report = await sb.rpc("supplier_catalog_report", { p_supplier: claim.data.supplier, p_items: r.items, p_next_page: r.nextPage, p_done: r.done, p_note: r.note });
  if (report.error) return { error: report.error.message };
  return { from_page: claim.data.page, next_page: r.nextPage, found: r.items.length, note: r.note, ...report.data };
}

Deno.serve(async (req) => {
  const key = req.headers.get("apikey") ?? "";
  if (!key || !publicKeys().includes(key)) return json({ error: "Clé du projet absente ou inconnue." }, 401);

  const params = new URL(req.url).searchParams;
  const job = (params.get("catalogue") === "1" ? catalogue() : pass()).catch((e) => ({ error: reason(e) }));
  if (params.get("attendre") === "1") return json(await job);
  // La base n'attend pas la fin du passage : le travail continue après l'accusé de réception.
  if (typeof EdgeRuntime !== "undefined") EdgeRuntime.waitUntil(job); else await job;
  return json({ started: true }, 202);
});
