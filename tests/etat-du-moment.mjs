// État du catalogue noté avant la construction (scripts/etat_du_moment.mjs), face à une fausse base : node tests/etat-du-moment.mjs
import { execFile } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = mkdtempSync(join(tmpdir(), "etat-")), FILE = join(dir, "etat.json");
const GOOD = { "AURA-0001-01": [20800, null, "supplier", "AURA-0001", 3], "AURA-0002-01": [9000, 12000, "out_of_stock", "AURA-0002", null] };
let reply = () => ({ status: 200, body: GOOD }), asked = null;
const base = createServer((q, r) => { asked = `${q.method} ${q.url} ${q.headers.apikey}`; const { status, body } = reply(); r.writeHead(status, { "content-type": "application/json" }).end(typeof body === "string" ? body : JSON.stringify(body)); });
await new Promise((ok) => base.listen(0, "127.0.0.1", ok));
const url = `http://127.0.0.1:${base.address().port}`;

/** Lance le script ; rend son code de sortie, ce qu'il a dit et l'état noté. Un état ancien est toujours là au départ. */
function run(env) {
  writeFileSync(FILE, "ancien");
  return new Promise((done) => execFile(process.execPath, ["scripts/etat_du_moment.mjs"], { env: { ...process.env, ETAT: FILE, NEXT_PUBLIC_SUPABASE_ANON_KEY: "cle-publique", NEXT_PUBLIC_SUPABASE_URL: url, ...env } }, (e, out, err) => done({ code: e?.code ?? 0, said: out + err, state: existsSync(FILE) ? readFileSync(FILE, "utf8") : null })));
}
let bad = 0;
const check = (name, ok, detail) => { console.log(`  ${ok ? "ok  " : "FAIL"} ${name}${ok ? "" : ` — ${detail}`}`); if (!ok) bad++; };

let r = await run();
check("état lu et noté, par la lecture publique", r.code === 0 && r.state === JSON.stringify(GOOD) && asked === "POST /rest/v1/rpc/catalog_live cle-publique" && /2 formats lus, 1 ne peuvent pas/.test(r.said), JSON.stringify([r, asked]));
for (const [name, status, body] of [["base en panne", 500, "{}"], ["réponse illisible", 200, "<html>"], ["catalogue vide", 200, {}], ["réponse d'une autre forme", 200, { "AURA-0001-01": { price: 1 } }]]) {
  reply = () => ({ status, body });
  r = await run();
  check(`${name} : la construction continue, l'ancien état n'est pas gardé`, r.code === 0 && r.state === null && /non lu/.test(r.said), JSON.stringify(r));
}
r = await run({ NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:9" });
check("base injoignable : la construction continue", r.code === 0 && r.state === null && /non lu/.test(r.said), JSON.stringify(r));
asked = null; r = await run({ NEXT_PUBLIC_SUPABASE_URL: "", NEXT_PUBLIC_SUPABASE_ANON_KEY: "" });
check("démonstration : aucune base interrogée", r.code === 0 && r.state === null && asked === null && /pas de base/.test(r.said), JSON.stringify([r, asked]));

base.close(); rmSync(dir, { recursive: true });
console.log(bad ? `\n${bad} défaut(s).` : "\n7/7 vérifications réussies");
process.exit(bad ? 1 : 0);
