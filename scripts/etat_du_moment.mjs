// Avant chaque construction (« prebuild ») : note dans data/etat.json ce qui peut être commandé en ce moment, et à quel prix.
// Les pages construites rangent ainsi déjà en fin de liste les articles en rupture, au lieu de les déplacer sous les yeux du
// client quand la base répond. Sans base (démonstration), ou si elle ne répond pas, la construction continue sans cet état :
// chaque page se met à jour à l'ouverture. Seule la lecture publique de la boutique (catalog_live) est utilisée.
import { rmSync, writeFileSync } from "node:fs";

const FILE = process.env.ETAT ?? new URL("../data/etat.json", import.meta.url);
try { process.loadEnvFile(new URL("../.env.local", import.meta.url)); } catch { /* pas de réglages sur ce poste */ }
const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

rmSync(FILE, { force: true });   // jamais l'état d'une construction précédente
if (!url || !key) console.log("État du catalogue : pas de base, pages construites sans lui.");
else {
  try {
    const answer = await fetch(`${url}/rest/v1/rpc/catalog_live`, { method: "POST", headers: { apikey: key, authorization: `Bearer ${key}`, "content-type": "application/json" }, body: "{}", signal: AbortSignal.timeout(20000) });
    if (!answer.ok) throw new Error(`réponse ${answer.status}`);
    const state = await answer.json(), formats = Object.values(state ?? {});
    if (!formats.length || !formats.every((f) => Array.isArray(f) && Number.isInteger(f[0]) && typeof f[2] === "string" && typeof f[3] === "string")) throw new Error("réponse inattendue");
    writeFileSync(FILE, JSON.stringify(state));
    console.log(`État du catalogue : ${formats.length} formats lus, ${formats.filter((f) => ["out_of_stock", "unavailable", "discontinued"].includes(f[2])).length} ne peuvent pas être commandés.`);
  } catch (e) { console.warn(`État du catalogue non lu (${e.message}) : pages construites sans lui, elles se mettront à jour à l'ouverture.`); }
}
