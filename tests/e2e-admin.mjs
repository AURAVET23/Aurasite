// Scénario complet, boutique et administration. Il écrit dans la base du site essayé : une base locale, sauf ESSAI_EN_LIGNE=oui (tests/cible.mjs).
// Comptes : CLIENT_EMAIL/CLIENT_PASSWORD, STAFF_EMAIL/STAFF_PASSWORD (administrateur), EMPLOYEE_EMAIL/EMPLOYEE_PASSWORD (par défaut, celui de la base locale).
// La variante AURA-0006-01, les réglages et le code promo qu'il touche sont relus au départ, puis remis à la fin, même après un échec ou Ctrl+C.
// Restent en base : ses commandes (marquées « de test »), l'avis (retiré de la boutique), les e-mails et les notifications du compte d'essai.
import { cible } from "./cible.mjs";

const BASE = process.env.BASE || "http://localhost:4173";
const { CLIENT_EMAIL, CLIENT_PASSWORD, STAFF_EMAIL, STAFF_PASSWORD, EMPLOYEE_EMAIL = "employe@essai.test", EMPLOYEE_PASSWORD = "essai-local-2026" } = process.env;
const SKU = "AURA-0006-01", PROMO = "TESTADMIN10", REVIEW = "Essai automatique";
const { browser, url, key, api } = await cible(BASE);

// Accès direct à la base, avec les droits d'un compte : l'état d'avant, ce que les pages ont vraiment enregistré, la remise en état.
async function db(path, { method = "GET", data, token = admin } = {}) {
  const r = await api.fetch(`${url}/rest/v1/${path}`, { method, data, headers: { apikey: key, authorization: `Bearer ${token}`, prefer: "return=representation" } });
  const body = await r.json().catch(() => null);
  if (!r.ok()) throw new Error(`base : ${r.status()} ${body?.message ?? ""}`);
  return body;
}
const rpc = (name, data = {}, token) => db(`rpc/${name}`, { method: "POST", data, token });
async function signIn(email, password) {
  const r = await api.post(`${url}/auth/v1/token?grant_type=password`, { headers: { apikey: key }, data: { email, password } });
  if (!r.ok()) throw new Error(`connexion refusée pour ${email}`);
  return (await r.json()).access_token;
}
const admin = await signIn(STAFF_EMAIL, STAFF_PASSWORD), clientToken = await signIn(CLIENT_EMAIL, CLIENT_PASSWORD);

const readVariant = async () => (await db(`product_variants?sku=eq.${SKU}&select=price_millimes,compare_at_price_millimes,availability,max_order_qty,stock_qty,is_active`))[0];
const readSettings = () => db('settings?key=in.("site.url","notifications.staff_email","shipping.free_threshold_millimes","supplier_stock.min_interval_seconds")&select=key,value&order=key');
const before = { variant: await readVariant(), settings: await readSettings() };
const setVariant = (data) => db(`product_variants?sku=eq.${SKU}`, { method: "PATCH", data });
const setSetting = (k, v) => rpc("set_setting", { p_key: k, p_value: v });
const orders = [];   // commandes créées ici

/** Remet la variante, les réglages et le code promo d'avant, retire l'avis de la boutique et sort les commandes d'essai des chiffres. */
async function restore() {
  const failed = [], run = (what, work) => work().catch((e) => failed.push(`${what} : ${e.message}`));
  await run("variante", () => setVariant(before.variant));
  for (const s of before.settings) await run(s.key, () => setSetting(s.key, s.value));
  await run("code promo", () => db(`promo_codes?code=eq.${PROMO}`, { method: "DELETE" }));
  await run("avis", () => db(`reviews?title=eq.${REVIEW}`, { method: "PATCH", data: { status: "rejected" } }));
  for (const id of orders) await run("commande", () => rpc("set_order_test", { p_order_id: id, p_is_test: true }));
  const now = failed.length ? null : { variant: await readVariant(), settings: await readSettings() };
  if (JSON.stringify(now) !== JSON.stringify(before)) throw new Error(`valeurs à remettre à la main : ${JSON.stringify(before)} ${failed.join(" ; ")}`);
}

let stopping = false;
/** Arrêt avant la fin (Ctrl+C, erreur en dehors d'une étape) : la base est remise en état quand même. */
async function stop(why) {
  if (stopping) return;
  stopping = true; await browser.close().catch(() => {});
  await restore().then(() => console.error(`${why} : la base est remise en état.`), (e) => console.error(`${why} : ${e.message}`));
  process.exit(1);
}
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => stop("Essai interrompu"));
process.on("uncaughtException", (e) => stop(`Essai arrêté (${e.message})`));
const results = []; let failures = 0;
async function test(name, fn) {
  if (stopping) await new Promise(() => {});
  try { await fn(); results.push(`  ok   ${name}`); }
  catch (e) { failures++; results.push(`  FAIL ${name}\n       ${String(e.message || e).split("\n")[0]}`); }
}
const assert = (c, m) => { if (!c) throw new Error(m); };
const errors = [], dialogs = [];   // questions posées par les pages, acceptées d'office
async function session() {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(`${page.url()} : ${e.message}`));
  page.on("dialog", (d) => { dialogs.push(d.message()); d.accept(); });
  return { ctx, page, go: (p) => page.goto(BASE + p, { waitUntil: "networkidle" }) };
}
async function login(s, email, password, back = "/compte/") {
  await s.go("/connexion/");
  await s.page.locator("#a-email").fill(email); await s.page.locator("#a-pass").fill(password);
  await s.page.getByRole("button", { name: "Me connecter" }).click();
  // Un membre de l'équipe arrive dans l'administration (un employé, sur les commandes), un client dans son espace.
  await s.page.waitForURL(email === CLIENT_EMAIL ? /\/compte\/$/ : email === STAFF_EMAIL ? /\/admin\/$/ : /\/admin\/commandes\/$/, { timeout: 20000 });
  if (back !== "/compte/" && back !== "/admin/") await s.go(back);
}
const client = await session(), staff = await session();
const variants = await (await client.page.request.get(BASE + "/data/variants.json")).json();
const slug = variants[SKU].s, productName = variants[SKU].n;
const setCart = (s, lines) => s.page.evaluate((l) => localStorage.setItem("aura-cart", JSON.stringify({ state: { lines: l }, version: 0 })), lines);
async function openOrder(s, number) {
  await s.go("/admin/commandes/");
  await s.page.getByPlaceholder("Numéro, téléphone ou nom").fill(number);
  await s.page.getByRole("button", { name: number }).click();
  const panel = s.page.getByRole("dialog", { name: "Détail de la commande" });
  await panel.getByRole("heading", { name: `Commande ${number}` }).waitFor({ timeout: 15000 });
  return panel;
}
async function advance(panel, action, label) {
  await panel.getByRole("button", { name: action }).click();
  await panel.locator("section", { hasText: "État" }).first().getByText(label, { exact: true }).first().waitFor({ timeout: 15000 });
}
async function openVariant() {
  await staff.go("/admin/produits/");
  await staff.page.getByPlaceholder("Nom, marque, référence ou SKU").fill(SKU);
  await staff.page.getByRole("button", { name: new RegExp(productName.slice(0, 24).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")) }).click();
  return staff.page.locator("tr", { hasText: SKU });
}
async function saveRow(row) {
  await row.getByRole("button", { name: "Enregistrer" }).click();
  await row.getByText("Enregistré").waitFor({ timeout: 15000 });
}
const readOrder = async (number) => (await db(`orders?number=eq.${number}&select=id,status,subtotal_millimes,shipping_millimes,total_millimes,carrier,tracking_number,is_test`))[0];

// Cet essai met l'article en rupture puis le remet en vente : un vrai client qui l'attend recevrait un faux message.
const clientId = JSON.parse(Buffer.from(clientToken.split(".")[1], "base64url")).sub;
const waiting = await db(`stock_alerts?select=user_id,product_variants!inner(sku)&product_variants.sku=eq.${SKU}&notified_at=is.null`);
if (waiting.some((a) => a.user_id !== clientId)) { console.error(`Arrêt : des clients attendent le retour de ${SKU}. Traitez d'abord leurs demandes.`); process.exit(2); }
// Restes d'un essai coupé net, puis départ connu.
await db(`promo_codes?code=eq.${PROMO}`, { method: "DELETE" }); await db(`reviews?title=eq.${REVIEW}`, { method: "DELETE" });
await setVariant({ price_millimes: 18000, compare_at_price_millimes: null, availability: "supplier", max_order_qty: 12, stock_qty: 0, is_active: true });
let orderNumber = "", deliveryNumber = "";

await test("Client : commande rattachée à son compte", async () => {
  await login(client, CLIENT_EMAIL, CLIENT_PASSWORD);
  await client.go("/"); await setCart(client, [{ sku: SKU, qty: 2 }]); await client.go("/commande/");
  await client.page.getByText("Retrait à la clinique vétérinaire AURA").first().click();
  await client.page.locator("#f-lastName").fill("AUTOMATIQUE");
  await client.page.locator("#f-terms").check();
  await client.page.getByRole("button", { name: "Confirmer ma commande" }).click();
  await client.page.waitForURL(/\/commande\/confirmation\//, { timeout: 20000 });
  await client.page.getByText("Numéro de commande").waitFor({ timeout: 15000 });
  orderNumber = (await client.page.locator("main").innerText()).match(/AP-\d{6}-[0-9A-Z]{4,}/)?.[0] ?? "";
  assert(orderNumber, "numéro de commande absent");
  orders.push((await readOrder(orderNumber)).id);
});

await test("Administration : refusée à un client ordinaire", async () => {
  await client.go("/admin/");
  await client.page.getByRole("heading", { name: "Accès refusé" }).waitFor({ timeout: 15000 });
});

await test("Administration : tableau de bord et alerte « à confirmer »", async () => {
  await login(staff, STAFF_EMAIL, STAFF_PASSWORD, "/admin/");
  await staff.page.getByRole("heading", { name: "Tableau de bord" }).waitFor({ timeout: 15000 });
  await staff.page.getByText(/commande.? à appeler pour confirmation/).waitFor({ timeout: 15000 });
});

await test("Administration : traitement de la commande jusqu'à la remise au client", async () => {
  const delivered = async () => (await rpc("admin_dashboard")).last_30d.delivered_count, already = await delivered();
  const panel = await openOrder(staff, orderNumber);
  assert((await panel.innerText()).includes("Compte client"), "la commande doit être rattachée au compte");
  for (const [action, label] of [["J'appelle le client", "En attente de confirmation"], ["Le client a confirmé", "Confirmée"], ["Je prépare la commande", "En préparation"], ["La commande est prête", "Prête"]]) await advance(panel, action, label);
  assert(!(await panel.getByRole("button", { name: "Remise au transporteur" }).count()), "un retrait ne s'expédie pas");
  await advance(panel, "Livrée / remise au client", "Livrée");
  await panel.getByRole("button", { name: "Fermer" }).first().click();
  await staff.go("/admin/");
  const real = staff.page.locator("li", { hasText: "Livrées (chiffre réel)" }); await real.waitFor({ timeout: 15000 });
  assert((await real.innerText()).includes(`\n${already + 1} · `), "la commande livrée doit apparaître dans le chiffre réel : " + (await real.innerText()).replace(/\n/g, " "));
});

await test("Livraison : les frais saisis partent avec le changement d'état, un montant improbable est questionné", async () => {
  // Saisie par l'équipe, sans compte client : ni limite de commandes par heure, ni notification qui resterait non lue.
  const order = { user_id: null, first_name: "Test", last_name: "AUTOMATIQUE", phone: "20123457", email: STAFF_EMAIL, delivery_method: "delivery", governorate_id: 1, city: "Ariana", address: "Essai automatique, ne pas livrer", items: [{ sku: SKU, quantity: 2 }] };
  deliveryNumber = (await rpc("create_order", { p_payload: order })).number;
  orders.push((await readOrder(deliveryNumber)).id);
  const panel = await openOrder(staff, deliveryNumber);
  await panel.locator("#o-ship").fill("douze"); await panel.getByRole("button", { name: "J'appelle le client" }).click();
  await panel.getByText("saisissez un montant").waitFor({ timeout: 5000 });
  assert((await readOrder(deliveryNumber)).status === "new", "l'état a changé malgré des frais illisibles");
  await panel.locator("#o-ship").fill("12500"); dialogs.length = 0;
  await advance(panel, "J'appelle le client", "En attente de confirmation");
  assert(dialogs.length === 1 && dialogs[0].includes("Vouliez-vous dire 12,500 DT ?"), "question attendue pour 12 500 DT de frais : " + dialogs.join(" | "));
  const o = await readOrder(deliveryNumber);
  assert(o.status === "pending_confirmation" && o.shipping_millimes === 12500 && o.total_millimes === o.subtotal_millimes + 12500, "frais ou total non enregistrés : " + JSON.stringify(o));
});

await test("Livraison : un double appui ne valide qu'une étape", async () => {
  const panel = staff.page.getByRole("dialog", { name: "Détail de la commande" }), button = panel.getByRole("button", { name: "Le client a confirmé" });
  await button.click({ trial: true });   // attend que le bouton soit de nouveau actif
  const { x, y, width, height } = await button.boundingBox();
  for (const wait of [350, 1500]) { await staff.page.mouse.click(x + width / 2, y + height / 2); await staff.page.waitForTimeout(wait); }
  assert((await readOrder(deliveryNumber)).status === "confirmed", "état après un double appui : " + (await readOrder(deliveryNumber)).status);
});

await test("Livraison : le numéro de suivi saisi part avec la remise au transporteur et l'e-mail du client", async () => {
  const panel = await openOrder(staff, deliveryNumber);
  for (const [action, label] of [["Je prépare la commande", "En préparation"], ["La commande est prête", "Prête"]]) await advance(panel, action, label);
  assert(!(await panel.getByRole("button", { name: "Livrée / remise au client" }).count()), "une livraison s'expédie avant d'être livrée");
  await panel.locator("#o-carrier").fill("Transporteur d'essai"); await panel.locator("#o-track").fill("SUIVI-12345");
  await advance(panel, "Remise au transporteur", "Expédiée");
  const o = await readOrder(deliveryNumber);
  assert(o.status === "shipped" && o.carrier === "Transporteur d'essai" && o.tracking_number === "SUIVI-12345", "suivi non enregistré : " + JSON.stringify(o));
  const [mail] = await db(`email_outbox?order_id=eq.${o.id}&kind=eq.order_shipped&select=payload`);
  assert(JSON.stringify(mail ?? "").includes("SUIVI-12345"), "numéro de suivi absent de l'e-mail d'expédition");
});

await test("Employé : ne peut pas marquer une commande « de test », l'administrateur le peut", async () => {
  const employee = await session(), token = await signIn(EMPLOYEE_EMAIL, EMPLOYEE_PASSWORD), { id } = await readOrder(deliveryNumber);
  await login(employee, EMPLOYEE_EMAIL, EMPLOYEE_PASSWORD);
  const panel = await openOrder(employee, deliveryNumber), mention = /^Commande de test \(exclue des chiffres/;
  assert(await panel.getByText(mention).count() === 0, "case « Commande de test » montrée à un employé");
  for (const attempt of [() => rpc("set_order_test", { p_order_id: id, p_is_test: true }, token), () => db(`orders?id=eq.${id}`, { method: "PATCH", data: { is_test: true }, token })])
    assert(await attempt().then(() => false, (e) => e.message.includes("403")), "la base a accepté « commande de test » d'un employé");
  const own = await openOrder(staff, deliveryNumber);
  await own.getByLabel(mention).click(); await own.getByText("Commande marquée comme test.").waitFor({ timeout: 15000 });
  assert((await readOrder(deliveryNumber)).is_test, "case non enregistrée");
  await (await openOrder(employee, deliveryNumber)).getByText(mention).waitFor({ timeout: 15000 });
  await employee.ctx.close();
});

await test("Administration : un prix improbable est questionné, la valeur probable est enregistrée", async () => {
  const row = await openVariant(); dialogs.length = 0;
  await row.getByLabel(`Prix de vente ${SKU}`).fill("16000"); await saveRow(row);
  assert(dialogs.length === 1 && dialogs[0].includes("Vouliez-vous dire 16,000 DT ?"), "question attendue pour 16 000 DT : " + dialogs.join(" | "));
  assert((await readVariant()).price_millimes === 16000, "prix enregistré : " + (await readVariant()).price_millimes);
});

await test("Administration : un prix enregistré n'efface pas la rupture relevée pendant la saisie", async () => {
  const row = await openVariant();
  await setVariant({ availability: "out_of_stock", max_order_qty: null });   // ce que fait le relevé du stock
  await row.getByLabel(`Prix de vente ${SKU}`).fill("17,000"); await saveRow(row);
  const v = await readVariant();
  assert(v.price_millimes === 17000 && v.availability === "out_of_stock", "attendu 17000 et en rupture : " + JSON.stringify(v));
  await setVariant({ availability: "supplier", max_order_qty: 12 });
});

await test("Administration : mise en promotion d'une variante", async () => {
  const row = await openVariant();
  await row.getByLabel(`Prix de vente ${SKU}`).fill("15,000");
  await row.getByLabel(`Prix barré ${SKU}`).fill("14,000");
  await row.getByRole("button", { name: "Enregistrer" }).click();
  await staff.page.getByText("le prix barré doit être supérieur").waitFor({ timeout: 5000 });   // garde-fou
  await row.getByLabel(`Prix barré ${SKU}`).fill("18,000"); await saveRow(row);
});

await test("Boutique : la promotion apparaît tout de suite (fiche, page Promotions, menu)", async () => {
  const v = await session();
  await v.go(`/p/${slug}/`);
  await v.page.getByRole("radio", { name: new RegExp(variants[SKU].l.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")) }).first().click().catch(() => {});
  await v.page.waitForFunction(() => document.body.innerText.includes("15,000"), null, { timeout: 15000 });
  assert((await v.page.locator("main").innerText()).includes("18,000 DT"), "prix barré absent de la fiche");
  await v.go("/promotions/");
  await v.page.locator("article", { hasText: productName.slice(0, 30) }).waitFor({ timeout: 15000 });
  assert((await v.page.locator("article").first().innerText()).includes("%"), "pourcentage de remise absent de la carte");
  assert(await v.page.getByRole("navigation", { name: "Rayons" }).getByRole("link", { name: "Promotions" }).isVisible(), "lien Promotions absent du menu");
  await v.ctx.close();
});

await test("Administration : création d'un code promo, appliqué à la commande, puis suppression", async () => {
  await staff.go("/admin/codes-promo/");
  await staff.page.locator("#pc-code").fill(PROMO); await staff.page.locator("#pc-value").fill("10");
  await staff.page.getByRole("button", { name: "Créer le code" }).click();
  const code = staff.page.getByRole("cell", { name: PROMO, exact: true }); await code.waitFor({ timeout: 15000 });
  const v = await session();
  await v.go("/"); await setCart(v, [{ sku: SKU, qty: 2 }]); await v.go("/commande/");
  await v.page.getByRole("button", { name: "J'ai un code promo" }).click();
  await v.page.locator("#f-promoCode").fill("mauvaiscode"); await v.page.getByRole("button", { name: "Appliquer" }).click();
  await v.page.getByText("Code promo invalide.").waitFor({ timeout: 15000 });
  await v.page.locator("#f-promoCode").fill("testadmin10"); await v.page.getByRole("button", { name: "Appliquer" }).click();
  await v.page.getByText("Code TESTADMIN10 appliqué.").waitFor({ timeout: 15000 });
  const aside = await v.page.locator("aside").first().innerText();
  assert(aside.includes("Remise (TESTADMIN10)") && aside.replace(/\s/g, "").includes("−3,000DT"), "remise de 10 % sur 30 DT attendue : " + aside.slice(0, 200));
  await v.ctx.close();
  await staff.page.getByRole("button", { name: `Supprimer le code ${PROMO}` }).click(); await code.waitFor({ state: "detached", timeout: 15000 });
});

await test("Administration : seuil de livraison offerte, appliqué puis retiré", async () => {
  await staff.go("/admin/reglages/");
  await staff.page.locator("#r-th").fill("10,000");
  await staff.page.locator("form", { has: staff.page.locator("#r-th") }).getByRole("button", { name: "Enregistrer" }).click();
  await staff.page.getByText("Livraison offerte dès 10,000 DT").waitFor({ timeout: 15000 });
  const v = await session();
  await v.go("/"); await setCart(v, [{ sku: SKU, qty: 2 }]); await v.go("/commande/");
  await v.page.waitForFunction(() => document.querySelector("aside dl")?.textContent.includes("Offerte"), null, { timeout: 15000 });
  await v.ctx.close();
  await staff.page.locator("#r-th").fill("");
  await staff.page.locator("form", { has: staff.page.locator("#r-th") }).getByRole("button", { name: "Enregistrer" }).click();
  await staff.page.getByText("Seuil de livraison offerte supprimé.").waitFor({ timeout: 15000 });
});

await test("Administration : rythme du relevé du stock, enregistré, retrouvé au rechargement, puis rétabli", async () => {
  await staff.go("/admin/reglages/");
  const choice = staff.page.locator("#r-stock-rythme"), help = staff.page.locator("#r-stock-rythme-aide");
  const save = staff.page.getByRole("button", { name: "Enregistrer le rythme" });
  await choice.waitFor({ timeout: 15000 });
  const was = await choice.inputValue(), other = was === "20140" ? "2860" : "20140";
  assert(await save.isDisabled(), "rythme inchangé : le bouton doit rester éteint");
  const set = async (seconds) => { await choice.selectOption(seconds); await save.click(); await staff.page.getByText(/Rythme du relevé enregistré : /).waitFor({ timeout: 15000 }); };
  await set(other);
  await staff.go("/admin/reglages/");
  await choice.waitFor({ timeout: 15000 });
  assert((await choice.inputValue()) === other, "le rythme choisi n'est pas retrouvé au rechargement : " + (await choice.inputValue()));
  assert(/environ [\d\s]+ lectures par jour/.test(await help.innerText()), "le nombre de lectures par jour manque : " + (await help.innerText()));
  await set(was);
});

await test("Client : notifications de suivi reçues, avis déposé sur la commande livrée", async () => {
  await client.go("/compte/notifications/");
  await client.page.getByText(new RegExp(`Commande ${orderNumber}`)).first().waitFor({ timeout: 15000 });
  await client.go("/compte/commandes/");
  await client.page.getByRole("button", { name: "Donner mon avis" }).first().click();
  await client.page.getByRole("radio", { name: "5 étoiles" }).click();
  await client.page.locator("input[id^='rv-t-']").fill(REVIEW);
  await client.page.locator("textarea[id^='rv-b-']").fill("Avis de test, à supprimer.");
  await client.page.getByRole("button", { name: "Envoyer mon avis" }).click();
  await client.page.getByText("Avis en attente de validation").waitFor({ timeout: 15000 });
});

await test("Administration : modération de l'avis, publié sur la fiche avec auteur abrégé", async () => {
  const v = await session();
  await v.go(`/p/${slug}/`);
  await v.page.getByText("Aucun avis pour le moment").waitFor({ timeout: 15000 });   // non publié tant que non validé
  await staff.go("/admin/avis/");
  const review = staff.page.locator("li", { hasText: REVIEW }); await review.waitFor({ timeout: 15000 });
  await review.getByRole("button", { name: "Publier" }).click(); await review.waitFor({ state: "detached", timeout: 15000 });
  await v.go(`/p/${slug}/`);
  await v.page.getByText(REVIEW).waitFor({ timeout: 15000 });
  const text = await v.page.locator("section", { hasText: "Avis clients" }).last().innerText();
  assert(text.includes("Test A.") && text.includes("achat vérifié") && text.includes("5 sur 5"), "auteur abrégé ou note absents : " + text.slice(0, 160));
  await v.ctx.close();
});

await test("Rupture de stock : fiche non commandable, demande « prévenez-moi », notification au retour", async () => {
  const row = await openVariant();
  await row.getByLabel(`Disponibilité ${SKU}`).selectOption("out_of_stock"); await saveRow(row);
  await client.go(`/p/${slug}/`);
  await client.page.getByRole("radio", { name: new RegExp(variants[SKU].l.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")) }).first().click().catch(() => {});
  await client.page.getByText("En rupture").first().waitFor({ timeout: 15000 });
  assert(await client.page.getByRole("button", { name: /Ajouter au panier/ }).first().isDisabled(), "l'ajout au panier doit être désactivé");
  await client.page.getByRole("button", { name: "Me prévenir" }).click();
  await client.page.getByText("C'est noté").waitFor({ timeout: 15000 });
  await staff.go("/admin/alertes/");
  await staff.page.getByRole("region", { name: /Prévenus automatiquement/ }).locator("li", { hasText: SKU }).getByText("En rupture").waitFor({ timeout: 15000 });
  const back = await openVariant();
  await back.getByLabel(`Disponibilité ${SKU}`).selectOption("in_stock"); await saveRow(back);
  await client.go("/compte/notifications/");
  await client.page.getByText(/de retour|retour en stock|disponible/i).first().waitFor({ timeout: 15000 });
});

await test("Administration : fiche client avec son activité", async () => {
  await staff.go("/admin/clients/");
  const row = staff.page.locator("tr", { hasText: CLIENT_EMAIL });
  await row.waitFor({ timeout: 15000 });
  assert((await row.innerText()).includes("Test Automatique"), "nom du client absent");
});

await test("E-mails : préparés à chaque étape, rien n'est envoyé tant que la messagerie n'est pas configurée", async () => {
  await staff.go("/admin/emails/");
  await staff.page.getByRole("heading", { name: "E-mails automatiques" }).waitFor({ timeout: 15000 });
  const table = staff.page.locator("table").last();   // la première table est celle des résultats d'envoi
  await table.waitFor({ timeout: 15000 });
  const text = await table.innerText();
  for (const t of ["Commande reçue", "Commande confirmée", "Prête à retirer", "Livrée / retirée", "Retour en stock", CLIENT_EMAIL, orderNumber]) assert(text.includes(t), `e-mail attendu absent de la liste : ${t}`);
  assert(!/\bEnvoyé\b/.test(text) && text.includes("Non envoyé"), "sans messagerie configurée, les e-mails doivent être « Non envoyé »");
  await staff.page.getByText("Envoi non configuré").first().waitFor();   // sinon l'essai s'arrête ici, avant d'écrire à qui que ce soit
  await setSetting("notifications.staff_email", null); await staff.page.reload({ waitUntil: "networkidle" });
  const testButton = staff.page.getByRole("button", { name: "Envoyer un e-mail d'essai" });
  await testButton.click();
  await staff.page.getByText("Renseignez d'abord l'adresse e-mail de l'équipe.").waitFor({ timeout: 15000 });
  const save = (id) => staff.page.locator("form", { has: staff.page.locator(id) }).getByRole("button", { name: "Enregistrer" }).click();
  await staff.page.locator("#e-staff").fill("pas-une-adresse"); await save("#e-staff");
  await staff.page.getByText("saisissez une adresse e-mail complète").waitFor({ timeout: 5000 });
  await staff.page.locator("#e-staff").fill("Equipe-Test@aurapetshop.test"); await save("#e-staff");
  await staff.page.getByText("Chaque nouvelle commande sera signalée à equipe-test@aurapetshop.test.").waitFor({ timeout: 15000 });
  const seen = await staff.page.getByText("Chaque nouvelle commande sera signalée à equipe-test@aurapetshop.test.").evaluate((el) => {
    document.querySelector("#e-staff").scrollIntoView({ block: "end" });
    const r = el.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight;
  });
  assert(seen, "la confirmation doit rester visible à côté du champ enregistré, même page défilée");
  await staff.page.locator("#e-site").fill("exemple.tn"); await save("#e-site");
  await staff.page.getByText("elle commence par https://").waitFor({ timeout: 5000 });
  await staff.page.locator("#e-site").fill("https://www.exemple.tn/"); await save("#e-site");
  await staff.page.getByText("Les e-mails contiendront des liens vers le site.").waitFor({ timeout: 15000 });
  await testButton.click();
  await staff.page.getByText("l'envoi n'est pas encore configuré").waitFor({ timeout: 30000 });
  await staff.page.locator("tr", { hasText: "AURA PET SHOP : e-mail d'essai" }).first().getByText("Non envoyé").waitFor({ timeout: 15000 });
  await staff.page.locator("#e-staff").fill(""); await save("#e-staff"); await staff.page.getByText("L'équipe ne recevra plus d'e-mail à chaque commande.").waitFor({ timeout: 15000 });
  await staff.page.locator("#e-site").fill(""); await save("#e-site"); await staff.page.getByText("Les e-mails ne contiendront plus de lien vers le site.").waitFor({ timeout: 15000 });
});

await test("Remise en état : variante, réglages et code promo d'avant l'essai, prix visible sur la boutique", async () => {
  await restore();
  const v = await session();
  await v.go(`/p/${slug}/`);
  const price = `${(before.variant.price_millimes / 1000).toFixed(3).replace(".", ",")} DT`;
  await v.page.waitForFunction((t) => document.querySelector("main").innerText.includes(t), price, { timeout: 15000 });
  await v.page.getByText("Aucun avis pour le moment").waitFor({ timeout: 15000 });
  const promos = await db("product_variants?select=id,products!inner(status)&products.status=eq.published&is_active=is.true&compare_at_price_millimes=not.is.null&limit=1");
  assert(await v.page.getByRole("navigation", { name: "Rayons" }).getByRole("link", { name: "Promotions" }).isVisible() === promos.length > 0, "le lien Promotions du menu ne correspond pas aux prix barrés de la base");
  await v.ctx.close();
});

await test("Aucune erreur JavaScript pendant le scénario", async () => {
  assert(errors.length === 0, errors.slice(0, 4).join(" | "));
});

await browser.close(); await api.dispose();
console.log(results.join("\n"));
console.log(`\n${results.length - failures}/${results.length} étapes réussies (boutique + administration, base ${url})`);
process.exit(failures ? 1 : 0);
