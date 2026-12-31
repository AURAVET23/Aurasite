// Essais de la boutique avec la base du site essayé : une base locale, sauf ESSAI_EN_LIGNE=oui (tests/cible.mjs).
// Variables : BASE (site), TEST_EMAIL, TEST_PASSWORD. Restent en base, à supprimer si elle est en ligne : les commandes au nom de
// « TEST AUTOMATIQUE », l'inscription à l'infolettre, et l'animal, l'adresse, le favori et le téléphone du compte d'essai.
import { cible } from "./cible.mjs";

const BASE = process.env.BASE || "http://localhost:4173";
const EMAIL = process.env.TEST_EMAIL, PASSWORD = process.env.TEST_PASSWORD;
const results = []; let failures = 0;
async function test(name, fn) {
  try { await fn(); results.push(`  ok   ${name}`); }
  catch (e) { failures++; results.push(`  FAIL ${name}\n       ${String(e.message || e).split("\n")[0]}`); }
}
const assert = (c, m) => { if (!c) throw new Error(m); };

const { browser, url, key, api } = await cible(BASE);
async function db(path, data) {
  const r = await api.fetch(`${url}/rest/v1/${path}`, { method: data ? "POST" : "GET", data, headers: { apikey: key } });
  return { status: r.status(), body: await r.json() };
}
const ctx = await browser.newContext({ viewport: { width: 1366, height: 850 }, ignoreHTTPSErrors: true });
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(`${page.url()} : ${e.message}`));
page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(`${page.url()} : ${m.text().slice(0, 160)}`); });
const apiFailures = [];
page.on("response", (r) => { if (r.url().startsWith(url) && r.status() >= 400) apiFailures.push(`${r.status()} ${r.url().split("?")[0].split("/").slice(-2).join("/")}`); });
const go = (p) => page.goto(BASE + p, { waitUntil: "networkidle" });
const variants = await (await page.request.get(BASE + "/data/variants.json")).json();
// Un article léger, hors gamme vétérinaire, que la base vend en ce moment : prix et stock bougent sans que le site soit reconstruit.
const sold = Object.fromEntries((await db("product_variants?select=sku,price_millimes,max_order_qty&is_active=is.true&availability=in.(in_stock,consignment,supplier,on_order)&order=sku&limit=1000")).body.map((v) => [v.sku, v]));
const light = Object.keys(variants).find((sku) => variants[sku].w && variants[sku].w <= 1000 && !variants[sku].v && sold[sku] && (sold[sku].max_order_qty ?? 2) >= 2);
const setCart = (lines) => page.evaluate((l) => localStorage.setItem("aura-cart", JSON.stringify({ state: { lines: l }, version: 0 })), lines);

await test("Site branché sur Supabase (plus de bandeau « version de test »)", async () => {
  await go("/");
  assert(!(await page.locator("body").innerText()).includes("Version de test"), "le bandeau de démonstration est encore affiché");
});

await test("Fiche produit : prix et disponibilités relus dans la base", async () => {
  const [resp] = await Promise.all([
    page.waitForResponse((r) => r.url().includes("/rest/v1/product_variants") && r.status() === 200, { timeout: 15000 }),
    go(`/p/${variants[light].s}/`),
  ]);
  assert((await resp.json()).find((r) => r.sku === light)?.price_millimes === sold[light].price_millimes, "réponse inattendue de la base");
  await page.getByText(/^\s*(En stock|Disponible)\s*$/).first().waitFor();
});

let guestNumber = "";
await test("Commande invitée en livraison : numéro AP-…, total calculé par la base", async () => {
  await go("/"); await setCart([{ sku: light, qty: 2 }]); await go("/commande/");
  await page.locator("#f-firstName").fill("TEST"); await page.locator("#f-lastName").fill("AUTOMATIQUE");
  await page.locator("#f-phone").fill("20 000 001"); await page.locator("#f-governorate").selectOption("Nabeul");
  await page.locator("#f-city").fill("Hammamet"); await page.locator("#f-address").fill("Commande de test automatique, ne pas traiter");
  await page.locator("#f-terms").check();
  await page.getByRole("button", { name: "Confirmer ma commande" }).click();
  await page.waitForURL(/\/commande\/confirmation\//, { timeout: 20000 });
  await page.getByRole("heading", { name: /^Commande AP-/ }).waitFor({ timeout: 15000 });   // le détail arrive après le numéro
  const text = await page.locator("main").innerText();
  guestNumber = text.match(/AP-\d{6}-[0-9A-Z]{4,}/)?.[0] ?? "";
  assert(guestNumber, "numéro AP- absent : " + text.slice(0, 120));
  assert(!/Commande de test\s:/.test(text), "la mention de démonstration ne doit plus apparaître");
  const nabeul = (await db("governorates?name=eq.Nabeul&select=id")).body[0].id;
  const { body: quote } = await db("rpc/quote_cart", { p_items: [{ sku: light, quantity: 2 }], p_delivery_method: "delivery", p_governorate_id: nabeul });
  assert(quote.subtotal_millimes === 2 * sold[light].price_millimes && quote.shipping_millimes != null, "devis de la base inattendu : " + JSON.stringify(quote).slice(0, 160));
  const expected = (quote.total_millimes / 1000).toFixed(3).replace(".", ",");
  assert(text.replace(/\s/g, "").includes(expected), `total ${expected} DT attendu`);
});

await test("Suivi par numéro + téléphone (bon et mauvais téléphone)", async () => {
  await go("/suivi-commande/");
  await page.locator("#t-number").fill(guestNumber); await page.locator("#t-phone").fill("20000001");
  await page.getByRole("button", { name: "Voir ma commande" }).click();
  await page.getByRole("heading", { name: `Commande ${guestNumber}` }).waitFor({ timeout: 15000 });
  await page.locator("#t-phone").fill("20999999");
  await page.getByRole("button", { name: "Voir ma commande" }).click();
  await page.getByText("Aucune commande ne correspond").waitFor({ timeout: 15000 });
});

await test("Commande invitée en retrait : gratuit", async () => {
  await setCart([{ sku: light, qty: 1 }]); await go("/commande/");
  await page.locator("#f-firstName").fill("TEST"); await page.locator("#f-lastName").fill("AUTOMATIQUE"); await page.locator("#f-phone").fill("20000001");
  await page.getByText("Retrait à la clinique vétérinaire AURA").first().click();
  await page.locator("#f-terms").check();
  await page.getByRole("button", { name: "Confirmer ma commande" }).click();
  await page.waitForURL(/\/commande\/confirmation\//, { timeout: 20000 });
  await page.getByRole("heading", { name: /^Commande AP-/ }).waitFor({ timeout: 15000 });   // le détail arrive après le numéro
  const text = await page.locator("main").innerText();
  assert(/AP-\d{6}-[0-9A-Z]{4,}/.test(text) && text.includes("Gratuit"), "retrait gratuit attendu");
});

await test("Téléphone invalide refusé par la base elle-même", async () => {
  const { status, body } = await db("rpc/create_order", { p_payload: { first_name: "TEST", last_name: "AUTOMATIQUE", phone: "123", delivery_method: "pickup", items: [{ sku: light, quantity: 1 }] } });
  assert(status === 400 && body.details === "invalid_phone", `attendu invalid_phone, reçu ${status} ${JSON.stringify(body).slice(0, 120)}`);
});

await test("Infolettre : inscription enregistrée", async () => {
  await go("/");
  await page.locator("#nl-email").fill("test-automatique@aurapetshop.test");
  await page.locator("footer input[type=checkbox]").check();
  await page.getByRole("button", { name: "S'inscrire" }).click();
  await page.getByText("Inscription enregistrée").waitFor({ timeout: 15000 });
});

await test("Connexion : mauvais mot de passe refusé, bon accepté, profil chargé", async () => {
  await go("/connexion/");
  await page.locator("#a-email").fill(EMAIL); await page.locator("#a-pass").fill("mauvais-mot-de-passe");
  await page.getByRole("button", { name: "Me connecter" }).click();
  await page.getByText("E-mail ou mot de passe incorrect.").waitFor({ timeout: 15000 });
  await page.locator("#a-pass").fill(PASSWORD);
  await page.getByRole("button", { name: "Me connecter" }).click();
  await page.waitForURL(/\/compte\/$/, { timeout: 20000 });
  await page.getByText("Bonjour Test").waitFor({ timeout: 15000 });
});

await test("Compte : animal enregistré en base et relu après rechargement", async () => {
  await go("/compte/animaux/");
  await page.getByRole("button", { name: "Ajouter un animal" }).click();
  await page.locator("#p-name").fill("Mimi-Test"); await page.locator("#p-weight").fill("3.8");
  await page.getByRole("button", { name: "Oui", exact: true }).click();
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await page.getByRole("heading", { name: "Mimi-Test" }).waitFor({ timeout: 15000 });
  await page.reload({ waitUntil: "networkidle" });
  await page.getByRole("heading", { name: "Mimi-Test" }).waitFor({ timeout: 15000 });
  assert((await page.locator("main").innerText()).includes("3,8 kg"), "poids non relu");
});

await test("Compte : adresse enregistrée, pré-remplie à la commande, commande rattachée au compte", async () => {
  await go("/compte/adresses/");
  await page.getByRole("button", { name: "Ajouter une adresse" }).click();
  await page.locator("#ad-gov").selectOption("Sousse"); await page.locator("#ad-city").fill("Sousse Ville"); await page.locator("#ad-street").fill("Adresse de test automatique");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await page.getByText("Adresse de test automatique").waitFor({ timeout: 15000 });
  await setCart([{ sku: light, qty: 1 }]); await go("/commande/");
  await page.waitForFunction(() => document.querySelector("#f-city")?.value === "Sousse Ville", null, { timeout: 15000 });
  assert((await page.locator("#f-governorate").inputValue()) === "Sousse" && (await page.locator("#f-firstName").inputValue()) === "Test", "pré-remplissage incomplet");
  await page.locator("#f-lastName").fill("AUTOMATIQUE"); await page.locator("#f-terms").check();
  await page.getByRole("button", { name: "Confirmer ma commande" }).click();
  await page.waitForURL(/\/commande\/confirmation\//, { timeout: 20000 });
  await go("/compte/commandes/");
  await page.getByRole("heading", { name: /Commande AP-/ }).first().waitFor({ timeout: 15000 });
});

await test("Favoris : enregistrés dans le compte et retrouvés sur un autre appareil", async () => {
  await go("/chien/jouets/");
  const card = page.locator("article").first(); const name = (await card.locator("h3").textContent()).replace(/\u00a0/g, " ");
  await Promise.all([
    page.waitForResponse((r) => r.url().includes("/rest/v1/favorites") && r.request().method() === "POST" && r.status() < 300, { timeout: 15000 }),
    card.getByRole("button", { name: /aux favoris/ }).click(),
  ]);
  const ctx2 = await browser.newContext({ viewport: { width: 1366, height: 850 }, ignoreHTTPSErrors: true });   // « autre appareil » : stockage vide
  const p2 = await ctx2.newPage();
  await p2.goto(BASE + "/connexion/", { waitUntil: "networkidle" });
  await p2.locator("#a-email").fill(EMAIL); await p2.locator("#a-pass").fill(PASSWORD);
  await p2.getByRole("button", { name: "Me connecter" }).click();
  await p2.waitForURL(/\/compte\/$/, { timeout: 20000 });
  await p2.goto(BASE + "/favoris/", { waitUntil: "networkidle" });
  await p2.locator("article").first().waitFor({ timeout: 15000 });
  assert((await p2.locator("main article h3").allTextContents()).some((n) => n.replace(/\u00a0/g, " ") === name), "favori non retrouvé sur le second appareil");
  await ctx2.close();
});

await test("Profil : modification enregistrée", async () => {
  await go("/compte/profil/");
  await page.locator("#pr-phone").fill("20 000 002");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await page.getByText("Profil enregistré.").waitFor({ timeout: 15000 });
  await page.reload({ waitUntil: "networkidle" });
  assert((await page.locator("#pr-phone").inputValue()).replace(/\s/g, "").endsWith("20000002"), "téléphone non relu");
});

await test("Déconnexion : l'espace client redevient protégé", async () => {
  await go("/compte/");
  await page.getByRole("button", { name: "Me déconnecter" }).click();
  await page.waitForURL(BASE + "/", { timeout: 15000 });
  await go("/compte/"); await page.waitForURL(/\/connexion\//, { timeout: 15000 });
});

await test("Aucune erreur JavaScript ni réponse d'erreur inattendue de la base", async () => {
  const unexpected = apiFailures.filter((f) => !/^400 (v1\/token|rpc\/create_order)/.test(f));
  assert(errors.length === 0 && unexpected.length === 0, [...errors.slice(0, 3), ...unexpected.slice(0, 5)].join(" | "));
});

await browser.close(); await api.dispose();
console.log(results.join("\n"));
console.log(`\n${results.length - failures}/${results.length} essais réussis (base ${url})`);
process.exit(failures ? 1 : 0);
