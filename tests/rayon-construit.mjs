// Rayons construits avec l'état du moment (scripts/etat_du_moment.mjs) : un article en rupture ou retiré de la vente à la
// construction est déjà en fin de liste, et rien ne bouge quand la base répond ; un article passé en rupture depuis est rangé à
// son tour. Lancé par tests/repetition.sh, qui met ENDED et FOOD en rupture et retire GONE juste avant de construire le site.
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = process.env.BASE || "http://localhost:4173", { ENDED, GONE, FOOD } = process.env;
const sql = (q) => execFileSync("psql", ["-X", "-q", "-At", "-v", "ON_ERROR_STOP=1", "-h", "127.0.0.1", "-p", process.env.AURA_PG_PORT ?? "54329", "-U", "postgres", "-d", process.env.AURA_PG_DB ?? "aura_repetition"], { input: q, encoding: "utf8" }).trim();
const setState = (slug, state) => sql(`update public.product_variants v set availability = '${state}' from public.products p where p.id = v.product_id and p.slug = '${slug}'`);
const SHELF = `/${sql(`select c.path from public.products p join public.categories c on c.id = p.category_id where p.slug = '${ENDED}'`)}/`;
let ok = 0, ko = 0;
const test = async (name, fn) => { try { await fn(); ok++; console.log("  ok   " + name); } catch (e) { ko++; console.log("  FAIL " + name + "\n       " + String(e.message ?? e).split("\n").slice(0, 3).join(" ")); } };
const assert = (c, m) => { if (!c) throw new Error(m); };
const browser = await chromium.launch();

/** Ouvre une page dont la base se tait jusqu'à `live()` : on lit d'abord la page construite, puis la page à jour. */
async function open(path, width, list = "ul.stagger > li") {
  const page = await (await browser.newContext({ viewport: { width, height: 844 } })).newPage();
  let speak, answered; const silence = new Promise((done) => (speak = done)), answer = new Promise((done) => (answered = done));
  await page.route(/\/rest\/v1\//, async (r) => { await silence; await r.continue().catch(() => {}); });
  page.on("response", (r) => { if (/rpc\/catalog_live/.test(r.url()) && r.request().method() === "POST") answered(); });
  await page.addInitScript(() => { window.moved = 0; new PerformanceObserver((l) => l.getEntries().forEach((e) => { if (!e.hadRecentInput) window.moved += e.value; })).observe({ type: "layout-shift", buffered: true }); });
  await page.goto(BASE + path, { waitUntil: "domcontentloaded" });
  return { page, live: async () => { speak(); await answer; await page.waitForTimeout(500); }, cards: () => page.locator(`${list} a[href*='/p/']`).evaluateAll((a) => [...new Set(a.map((x) => x.getAttribute("href").split("/p/")[1].split("/")[0]))]) };
}

let first;
for (const width of [390, 1366]) await test(`rayon construit (${width} px) : les articles en rupture ou retirés sont déjà les derniers, et rien ne bouge quand la base répond`, async () => {
  const { page, live, cards } = await open(SHELF, width), built = await cards();
  assert(built.length > 5 && built.slice(-2).sort().join() === [ENDED, GONE].sort().join(), `derniers articles : ${built.slice(-2)} (${built.length} articles)`);
  for (const [slug, word] of [[ENDED, /En rupture/], [GONE, /Indisponible/]]) assert(word.test(await page.locator("ul.stagger > li", { has: page.locator(`a[href*='/p/${slug}/']`) }).innerText()), `${word} absent de la carte construite`);
  await live();
  assert((await cards()).join() === built.join(), "l'ordre a changé à l'arrivée de la base");
  const moved = await page.evaluate(() => window.moved); assert(moved < 0.01, `la page a bougé de ${moved.toFixed(3)}`);
  first = built[0];
});
for (const [slug, word] of [[ENDED, /En rupture/], [GONE, /Ce produit n'est plus proposé à la vente/]]) await test(`fiche construite : ${word.source} dès l'ouverture, sans attendre la base`, async () => {
  const { page, live } = await open(`/p/${slug}/`, 390), said = () => page.locator("main").innerText();
  const buy = page.getByRole("button", { name: "Ajouter au panier" }).first();
  assert(word.test(await said()) && await buy.isDisabled(), "la fiche construite propose l'achat");
  await live(); assert(word.test(await said()) && await buy.isDisabled(), "la fiche a changé d'avis");
});
await test("assistant alimentation : un aliment en rupture à la construction n'est pas proposé, et la liste ne bouge pas quand la base répond", async () => {
  const ask = async () => { const at = await open("/trouver-son-alimentation/?animal=chat&age=adulte&sterilise=non&type=croquettes&besoin=aucun", 390, "section[aria-labelledby=t-resultats] article"); await at.page.locator("#t-resultats").waitFor(); return at; };
  const { live, cards } = await ask(), built = await cards();
  assert(built.length > 3 && !built.includes(FOOD), `aliments proposés : ${built.length}, dont ${FOOD} : ${built.includes(FOOD)}`);
  await live(); assert((await cards()).join() === built.join(), "la liste a changé à l'arrivée de la base");
  setState(FOOD, "on_order");   // revenu en vente : l'assistant le propose, l'essai vérifie donc bien quelque chose
  const later = await ask(); await later.live(); assert((await later.cards()).includes(FOOD), `${FOOD} n'est pas proposé alors qu'il est en vente`);
});
await test("depuis la construction, l'un est revenu et un autre est parti : la base du moment décide", async () => {
  setState(ENDED, "on_order"); setState(first, "out_of_stock");
  try {
    const { live, cards } = await open(SHELF, 390); await live();
    const now = await cards(); assert(now.slice(-2).sort().join() === [first, GONE].sort().join(), `derniers : ${now.slice(-2)}, attendus : ${first} et ${GONE}`);
  } finally { setState(first, "on_order"); }
});

await browser.close();
console.log(`\n${ok}/${ok + ko} contrôles des rayons construits réussis`);
process.exit(ko ? 1 : 0);
