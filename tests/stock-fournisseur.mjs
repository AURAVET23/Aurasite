// Essai du relevé de stock fournisseur, sans toucher au vrai site : node --experimental-strip-types tests/stock-fournisseur.mjs
// Un faux site répond comme le vrai (page avec jeton, puis quantité) et joue les pannes possibles.
import { CookieJar, csrfToken, endpointOf, readBatch, readQuantity } from "../supabase/functions/sync-supplier-stock/core.ts";
import { listingIds, millimes, readCandidate, scanCatalog } from "../supabase/functions/sync-supplier-stock/catalog.ts";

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

// ---------------------------------------------------------------------------------------------------------------
console.log("\nNouveaux articles du fournisseur");

const fiche = (id, { nom = `Article ${id}`, ean = "4022853242778", achat = "50.000 TND", photo = true } = {}) => `<html><head>
<meta name="csrf-token" content="JETON-C"><meta property="og:title" content="${nom}" />
<meta property="og:image" content="https://fournisseur.exemple/admin/viewimage.php?modulepart=product&amp;entity=1&amp;file=${photo ? "REF%2FREF.jpg" : ""}" />
<meta property="product:price:amount" content="${achat}"></head><body>
<div class="row"><div class="col-sm-2"><div class="text-secondary">EAN:</div> </div> <div class="col-sm-10"> <div class="fs-14">${ean}</div></div></div></body></html>`;
const liste = (ids) => `<html><body>${ids.map((i) => `<a href="${SITE}/product/${i}">x</a><a href="${SITE}/product/${i}">photo</a>`).join("")}<a href="${SITE}/product/variant-price">y</a></body></html>`;
/** Faux catalogue : `pages` = numéro de page -> numéros de fiches ; `stocks` = fiche -> quantité. */
function fakeCatalog(pages, stocks = {}, { down = false } = {}) {
  const calls = [];
  const fetcher = async (url, init = {}) => {
    calls.push({ url, method: init.method ?? "GET" });
    if (down) return new Response("panne", { status: 503 });
    const page = /[?&]page=(\d+)/.exec(url);
    if (page) return new Response(liste(pages[page[1]] ?? []), { status: 200 });
    if ((init.method ?? "GET") === "POST") { const id = new URLSearchParams(init.body).get("id"); return new Response(JSON.stringify({ price: "65  TND", quantity: stocks[id] ?? 0, max_limit: stocks[id] ?? 0, in_stock: (stocks[id] ?? 0) > 0 ? 1 : 0, variant: "" }), { status: 200 }); }
    const id = /\/product\/(\d+)$/.exec(url)[1];
    return new Response(fiche(id), { status: 200 });
  };
  return { fetcher, calls };
}

await check("liste : numéros des fiches, dans l'ordre, sans doublon", () => {
  eq(listingIds(liste([3231, 3230, 15])), [3231, 3230, 15], "numéros");
  eq(listingIds("<html>aucune fiche</html>"), [], "page vide");
});

await check("prix : lus en millimes, jamais inventés", () => {
  eq([millimes("76.800 TND"), millimes("96  TND"), millimes("2393.013  TND"), millimes("1,250.500 TND")], [76800, 96000, 2393013, 1250500], "montants");
  eq([millimes(""), millimes(null), millimes("gratuit"), millimes("0 TND")], [null, null, null, null], "illisible ou nul : vide");
});

await check("fiche d'un article : nom, code-barres, photo, prix public, prix d'achat, quantité", () => {
  eq(readCandidate(3206, fiche(3206, { nom: "Collier ajustable 45 cm noir" }), 200, JSON.stringify({ price: "65  TND", quantity: 7, max_limit: 7, in_stock: 1 })),
    { pid: "3206", name: "Collier ajustable 45 cm noir", ean: "4022853242778", price: 65000, cost: 50000, qty: 7, image: "https://fournisseur.exemple/admin/viewimage.php?modulepart=product&entity=1&file=REF%2FREF.jpg" }, "fiche complète");
  const sansRien = readCandidate(9, fiche(9, { ean: "", photo: false }), 500, "erreur");
  eq([sansRien.ean, sansRien.image, sansRien.price, sansRien.qty], [null, null, null, null], "donnée absente : laissée vide");
  assert(readCandidate(9, "<html>page sans titre</html>", 200, "{}") === null, "page illisible : article ignoré");
});

await check("parcours : seuls les articles inconnus sont lus, la tranche suivante est annoncée", async () => {
  const { fetcher, calls } = fakeCatalog({ 1: [50, 49, 48], 2: [47, 46] }, { 50: 7, 47: 0 });
  const r = await scanCatalog({ base: SITE, page: 1, pages: 2, known: [49, 48, 46] }, fetcher, fast);
  eq(r.items.map((i) => [i.pid, i.qty, i.price, i.cost]), [["50", 7, 65000, 50000], ["47", 0, 65000, 50000]], "articles nouveaux");
  eq([r.nextPage, r.done, r.note], [3, false, null], "suite");
  eq(calls.filter((c) => /\/product\/\d+$/.test(c.url)).map((c) => c.url.split("/").pop()), ["50", "47"], "aucune fiche connue n'est relue");
  assert(!calls.some((c) => /cart|panier|login/i.test(c.url)), "aucun panier, aucune connexion");
});

await check("fin de liste : parcours terminé, on repartira de la première page", async () => {
  const { fetcher } = fakeCatalog({ 7: [12] });
  const r = await scanCatalog({ base: SITE, page: 7, pages: 6, known: [12] }, fetcher, fast);
  eq([r.items.length, r.nextPage, r.done], [0, 1, true], "terminé");
});

await check("beaucoup de nouveautés d'un coup : on s'arrête au plafond et on reprendra la même page", async () => {
  const { fetcher } = fakeCatalog({ 1: [9, 8, 7, 6, 5] });
  const r = await scanCatalog({ base: SITE, page: 1, pages: 6, known: [] }, fetcher, { ...fast, maxDetails: 2 });
  eq([r.items.map((i) => i.pid), r.nextPage, r.done], [["9", "8"], 1, false], "deux lus, page à reprendre");
});

await check("site en panne : rien de trouvé, rien de perdu, même page au prochain passage", async () => {
  const { fetcher, calls } = fakeCatalog({ 1: [9] }, {}, { down: true });
  const r = await scanCatalog({ base: SITE, page: 4, pages: 6, known: [] }, fetcher, fast);
  eq([r.items.length, r.nextPage, r.done], [0, 4, false], "reporté");
  assert(/réponse 503/.test(r.note ?? "") && calls.length === 1, "une seule tentative, raison notée");
});

console.log(`\n${passed}/${passed + failed} vérifications du relevé réussies`);
if (failed) process.exit(1);
