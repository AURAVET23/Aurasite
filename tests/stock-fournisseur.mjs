// Essai du relevé de stock fournisseur, sans toucher au vrai site : node --experimental-strip-types tests/stock-fournisseur.mjs
// Un faux site répond comme le vrai (page avec jeton, puis quantité) et joue les pannes possibles.
import { CookieJar, csrfToken, endpointOf, readBatch, readQuantity } from "../supabase/functions/sync-supplier-stock/core.ts";

let passed = 0, failed = 0;
const check = async (name, fn) => { try { await fn(); passed++; console.log("  ok  " + name); } catch (e) { failed++; console.log("  ÉCHEC " + name + "\n       " + (e?.message ?? e)); } };
const assert = (cond, msg) => { if (!cond) throw new Error(msg); };
const eq = (a, b, msg) => assert(JSON.stringify(a) === JSON.stringify(b), `${msg} : reçu ${JSON.stringify(a)}, attendu ${JSON.stringify(b)}`);

const SITE = "https://fournisseur.exemple/web";
const page = (token = "JETON-1") => `<html><head><meta name="csrf-token" content="${token}"></head><body>fiche</body></html>`;
const answer = (o) => JSON.stringify({ price: "12.500  TND", variant: "", variation: "", ...o });
const stock = (qty) => answer({ quantity: qty, max_limit: qty, in_stock: qty > 0 ? 1 : 0 });

/** Faux site : `replies` associe un numéro de fiche à [statut, corps] ; garde la trace des appels. */
function fakeSite(replies, { pageStatus = 200, token = "JETON-1", expireOnce = false } = {}) {
  const calls = [];
  let expired = expireOnce;
  const fetcher = async (url, init = {}) => {
    calls.push({ url, method: init.method ?? "GET", headers: init.headers ?? {}, body: init.body ?? null });
    if ((init.method ?? "GET") === "GET") {
      const h = new Headers(); h.append("set-cookie", "session=abc; path=/; httponly"); h.append("set-cookie", "XSRF-TOKEN=xyz; path=/");
      return new Response(pageStatus === 200 ? page(token) : "panne", { status: pageStatus, headers: h });
    }
    if (expired) { expired = false; return new Response("Page Expired", { status: 419 }); }
    const id = new URLSearchParams(init.body).get("id");
    const r = replies[id];
    if (r instanceof Error) throw r;
    if (!r) return new Response('{"message":"Server Error"}', { status: 500 });
    return new Response(r[1], { status: r[0] });
  };
  return { fetcher, calls };
}
const items = (...ids) => ids.map((n) => ({ id: `id-${n}`, url: `${SITE}/product/${n}` }));
const fast = { delayMs: 0, sleep: async () => {} };

console.log("Relevé du stock fournisseur");

await check("adresse de la fiche -> adresse de la quantité, sur le même site", () => {
  eq(endpointOf(`${SITE}/product/1291`), { endpoint: `${SITE}/product/variant-price`, productId: "1291" }, "fiche dans un dossier");
  eq(endpointOf("https://fournisseur.exemple/product/7"), { endpoint: "https://fournisseur.exemple/product/variant-price", productId: "7" }, "fiche à la racine");
  for (const bad of ["http://fournisseur.exemple/web/product/7", `${SITE}/product/7?x=1`, `${SITE}/product/abc`, `${SITE}/produits/nutrition/croquettes`, "", "javascript:alert(1)"])
    assert(endpointOf(bad) === null, `adresse refusée attendue : ${bad}`);
});

await check("quantité lue : en stock, et vraie rupture", () => {
  eq(readQuantity(200, stock(54)), { qty: 54 }, "54 en stock");
  eq(readQuantity(200, stock(0)), { qty: 0 }, "rupture réelle (prix présent)");
});

await check("une réponse douteuse n'est jamais lue comme une rupture", () => {
  const refused = [
    [500, '{"message":"Server Error"}'], [419, "Page Expired"], [302, ""], [200, "<html>connexion</html>"], [200, "[]"], [200, "null"],
    [200, JSON.stringify({ price: "0  TND", quantity: 0, max_limit: 0, in_stock: 0 })],   // requête mal comprise : tout à zéro, prix à zéro
    [200, answer({ quantity: "6", max_limit: 6, in_stock: 1 })],                           // quantité qui n'est pas un nombre
    [200, answer({ quantity: -1, in_stock: 0 })], [200, answer({ quantity: 2.5, in_stock: 1 })], [200, answer({ in_stock: 1 })],
    [200, answer({ quantity: 0, in_stock: 1 })], [200, answer({ quantity: 6, in_stock: 0 })],  // incohérent
  ];
  for (const [status, body] of refused) assert("error" in readQuantity(status, body), `refus attendu pour ${status} ${body.slice(0, 50)}`);
});

await check("jeton et cookies de session", () => {
  assert(csrfToken(page("ABC")) === "ABC" && csrfToken("<html></html>") === null, "jeton lu dans la page");
  const jar = new CookieJar(); const h = new Headers(); h.append("set-cookie", "a=1; path=/"); h.append("set-cookie", "b=2; secure"); jar.store(h);
  const h2 = new Headers(); h2.append("set-cookie", "a=3; path=/"); jar.store(h2);
  eq(jar.header(), "a=3; b=2", "dernière valeur de chaque cookie");
});

await check("un lot : une seule ouverture de session, une demande par article, comme la page du site", async () => {
  const { fetcher, calls } = fakeSite({ 10: [200, stock(6)], 11: [200, stock(0)], 12: [200, stock(120)] });
  const { results, note } = await readBatch(items(10, 11, 12), fetcher, fast);
  eq(results, [{ id: "id-10", qty: 6 }, { id: "id-11", qty: 0 }, { id: "id-12", qty: 120 }], "quantités");
  assert(note === null, "aucune remarque");
  eq(calls.map((c) => c.method), ["GET", "POST", "POST", "POST"], "appels");
  const post = calls[1];
  assert(post.url === `${SITE}/product/variant-price`, "adresse de la demande");
  eq(Object.fromEntries(new URLSearchParams(post.body)), { _token: "JETON-1", id: "10", quantity: "1" }, "contenu de la demande");
  assert(post.headers["X-CSRF-TOKEN"] === "JETON-1" && post.headers.Cookie === "session=abc; XSRF-TOKEN=xyz", "jeton et cookies renvoyés");
  assert(!calls.some((c) => /cart|panier|login/i.test(c.url)), "aucun panier, aucune connexion");
});

await check("article inconnu du site, délai dépassé : une erreur pour lui seul, les autres sont lus", async () => {
  const timeout = new Error("The operation timed out"); timeout.name = "TimeoutError";
  const { fetcher } = fakeSite({ 10: [200, stock(6)], 12: timeout, 13: [200, stock(3)] });
  const { results } = await readBatch(items(10, 11, 12, 13), fetcher, fast);
  eq(results, [{ id: "id-10", qty: 6 }, { id: "id-11", error: "réponse 500" }, { id: "id-12", error: "délai dépassé" }, { id: "id-13", qty: 3 }], "résultats");
});

await check("site en panne : tout le lot est reporté, rien n'est compté comme une rupture ni comme un échec", async () => {
  const { fetcher, calls } = fakeSite({ 10: [200, stock(6)] }, { pageStatus: 503 });
  const { results, note } = await readBatch(items(10, 11, 12), fetcher, fast);
  eq(results, [{ id: "id-10", skipped: true }, { id: "id-11", skipped: true }, { id: "id-12", skipped: true }], "lot reporté");
  assert(/site injoignable/.test(note ?? ""), "remarque attendue");
  assert(calls.length === 1, "une seule tentative d'ouverture, pas d'acharnement");
});

await check("page sans jeton (site modifié) : lot reporté", async () => {
  const { fetcher } = fakeSite({ 10: [200, stock(6)] }, { token: '"><' });
  const site = { fetcher: async (u, i) => ((i?.method ?? "GET") === "GET" ? new Response("<html>nouvelle version</html>", { status: 200 }) : fetcher(u, i)) };
  const { results, note } = await readBatch(items(10), site.fetcher, fast);
  eq(results, [{ id: "id-10", skipped: true }], "reporté");
  assert(/jeton absent/.test(note ?? ""), "raison notée");
});

await check("session expirée en cours de lot : rouverte une fois, la lecture reprend", async () => {
  const { fetcher, calls } = fakeSite({ 10: [200, stock(6)], 11: [200, stock(2)] }, { expireOnce: true });
  const { results } = await readBatch(items(10, 11), fetcher, fast);
  eq(results, [{ id: "id-10", qty: 6 }, { id: "id-11", qty: 2 }], "quantités");
  eq(calls.map((c) => c.method), ["GET", "POST", "GET", "POST", "POST"], "une seule réouverture");
});

await check("temps écoulé : la fin du lot est reportée, pas perdue", async () => {
  let t = 0;
  const { fetcher } = fakeSite({ 10: [200, stock(6)], 11: [200, stock(2)], 12: [200, stock(1)] });
  const { results, note } = await readBatch(items(10, 11, 12), fetcher, { ...fast, budgetMs: 1000, now: () => (t += 600) });
  eq(results, [{ id: "id-10", qty: 6 }, { id: "id-11", skipped: true }, { id: "id-12", skipped: true }], "résultats");
  assert(/temps écoulé/.test(note ?? ""), "remarque attendue");
});

await check("une pause est respectée entre deux demandes", async () => {
  const waits = [];
  const { fetcher } = fakeSite({ 10: [200, stock(6)], 11: [200, stock(2)], 12: [200, stock(1)] });
  await readBatch(items(10, 11, 12), fetcher, { delayMs: 600, sleep: async (ms) => { waits.push(ms); } });
  eq(waits, [600, 600], "pauses");
});

await check("adresse non reconnue : erreur pour cet article, aucun appel vers elle", async () => {
  const { fetcher, calls } = fakeSite({ 10: [200, stock(6)] });
  const { results } = await readBatch([{ id: "x", url: "https://autre.exemple/home/produit/croquettes" }, ...items(10)], fetcher, fast);
  eq(results, [{ id: "x", error: "adresse de fiche non reconnue" }, { id: "id-10", qty: 6 }], "résultats");
  assert(calls.every((c) => c.url.startsWith(SITE)), "aucun appel hors du site connu");
});

console.log(`\n${passed}/${passed + failed} vérifications du relevé réussies`);
if (failed) process.exit(1);
