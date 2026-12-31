// Scénario complet sur la VRAIE base : boutique + administration.
// Prérequis : un compte client et un compte équipe de test (voir docs), variables CLIENT_EMAIL/CLIENT_PASSWORD/STAFF_EMAIL/STAFF_PASSWORD.
// Le script modifie puis RESTAURE la variante AURA-0006-01 et le seuil de gratuité, et supprime son code promo.
// Restent en base après son passage : la commande, l'avis, l'alerte et les notifications du compte de test (à supprimer).
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");

const BASE = process.env.BASE || "http://localhost:4173";
const { CLIENT_EMAIL, CLIENT_PASSWORD, STAFF_EMAIL, STAFF_PASSWORD } = process.env;
const SKU = "AURA-0006-01";
const results = []; let failures = 0;
async function test(name, fn) {
  try { await fn(); results.push(`  ok   ${name}`); }
  catch (e) { failures++; results.push(`  FAIL ${name}\n       ${String(e.message || e).split("\n")[0]}`); }
}
const assert = (c, m) => { if (!c) throw new Error(m); };
const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
const browser = await chromium.launch(proxy ? { proxy: { server: proxy, bypass: "localhost,127.0.0.1" } } : {});
const errors = [];
async function session() {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(`${page.url()} : ${e.message}`));
  page.on("dialog", (d) => d.accept());
  return { ctx, page, go: (p) => page.goto(BASE + p, { waitUntil: "networkidle" }) };
}
async function login(s, email, password, back = "/compte/") {
  await s.go("/connexion/");
  await s.page.locator("#a-email").fill(email); await s.page.locator("#a-pass").fill(password);
  await s.page.getByRole("button", { name: "Me connecter" }).click();
  // Un membre de l'équipe arrive dans l'administration, un client dans son espace.
  await s.page.waitForURL(email === STAFF_EMAIL ? /\/admin\/$/ : /\/compte\/$/, { timeout: 20000 });
  if (back !== "/compte/" && back !== "/admin/") await s.go(back);
}
const client = await session(), staff = await session();
const variants = await (await client.page.request.get(BASE + "/data/variants.json")).json();
const slug = variants[SKU].s, productName = variants[SKU].n;
const setCart = (s, lines) => s.page.evaluate((l) => localStorage.setItem("aura-cart", JSON.stringify({ state: { lines: l }, version: 0 })), lines);
let orderNumber = "";

await test("Client : commande rattachée à son compte", async () => {
  await login(client, CLIENT_EMAIL, CLIENT_PASSWORD);
  await setCart(client, [{ sku: SKU, qty: 2 }]); await client.go("/commande/");
  await client.page.getByText("Retrait à la clinique vétérinaire AURA").first().click();
  await client.page.locator("#f-lastName").fill("AUTOMATIQUE");
  await client.page.locator("#f-terms").check();
  await client.page.getByRole("button", { name: "Confirmer ma commande" }).click();
  await client.page.waitForURL(/\/commande\/confirmation\//, { timeout: 20000 });
  await client.page.getByText("Numéro de commande").waitFor({ timeout: 15000 });
  orderNumber = (await client.page.locator("main").innerText()).match(/AP-\d{6}-[0-9A-Z]{4,}/)?.[0] ?? "";
  assert(orderNumber, "numéro de commande absent");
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
  await staff.go("/admin/commandes/");
  await staff.page.getByRole("button", { name: orderNumber }).click();
  const panel = staff.page.getByRole("dialog", { name: "Détail de la commande" });
  await panel.getByRole("heading", { name: `Commande ${orderNumber}` }).waitFor({ timeout: 15000 });
  assert((await panel.innerText()).includes("Compte client"), "la commande doit être rattachée au compte");
  for (const [action, label] of [["J'appelle le client", "En attente de confirmation"], ["Le client a confirmé", "Confirmée"], ["Je prépare la commande", "En préparation"], ["La commande est prête", "Prête"], ["Livrée / remise au client", "Livrée"]]) {
    await panel.getByRole("button", { name: action }).click();
    await panel.locator("section", { hasText: "État" }).first().getByText(label, { exact: true }).first().waitFor({ timeout: 15000 });
  }
  assert(!(await panel.getByRole("button", { name: "Remise au transporteur" }).count()), "un retrait ne s'expédie pas");
  await panel.getByText("Cette commande est dans un état final.").waitFor().catch(() => {});
  await panel.getByRole("button", { name: "Fermer" }).first().click();
  await staff.go("/admin/");
  await staff.page.getByText("Livrées (chiffre réel)").waitFor({ timeout: 15000 });
  assert((await staff.page.locator("main").innerText()).includes("1 · 100 % des passées"), "la commande livrée doit apparaître dans le chiffre réel");
});

await test("Administration : mise en promotion d'une variante", async () => {
  await staff.go("/admin/produits/");
  await staff.page.getByPlaceholder("Nom, marque, référence ou SKU").fill(SKU);
  await staff.page.getByRole("button", { name: new RegExp(productName.slice(0, 24).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")) }).click();
  const row = staff.page.locator("tr", { hasText: SKU });
  await row.getByLabel(`Prix de vente ${SKU}`).fill("15,000");
  await row.getByLabel(`Prix barré ${SKU}`).fill("14,000");
  await row.getByRole("button", { name: "Enregistrer" }).click();
  await staff.page.getByText("le prix barré doit être supérieur").waitFor({ timeout: 5000 });   // garde-fou
  await row.getByLabel(`Prix barré ${SKU}`).fill("18,000");
  await row.getByRole("button", { name: "Enregistrer" }).click();
  await row.getByText("Enregistré").waitFor({ timeout: 15000 });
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

await test("Administration : création d'un code promo, appliqué à la commande", async () => {
  await staff.go("/admin/codes-promo/");
  await staff.page.locator("#pc-code").fill("TESTADMIN10"); await staff.page.locator("#pc-value").fill("10");
  await staff.page.getByRole("button", { name: "Créer le code" }).click();
  await staff.page.getByRole("cell", { name: "TESTADMIN10", exact: true }).waitFor({ timeout: 15000 });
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

await test("Client : notifications de suivi reçues, avis déposé sur la commande livrée", async () => {
  await client.go("/compte/notifications/");
  await client.page.getByText(new RegExp(`Commande ${orderNumber}`)).first().waitFor({ timeout: 15000 });
  await client.go("/compte/commandes/");
  await client.page.getByRole("button", { name: "Donner mon avis" }).click();
  await client.page.getByRole("radio", { name: "5 étoiles" }).click();
  await client.page.locator("input[id^='rv-t-']").fill("Essai automatique");
  await client.page.locator("textarea[id^='rv-b-']").fill("Avis de test, à supprimer.");
  await client.page.getByRole("button", { name: "Envoyer mon avis" }).click();
  await client.page.getByText("Avis en attente de validation").waitFor({ timeout: 15000 });
});

await test("Administration : modération de l'avis, publié sur la fiche avec auteur abrégé", async () => {
  const v = await session();
  await v.go(`/p/${slug}/`);
  await v.page.getByText("Aucun avis pour le moment").waitFor({ timeout: 15000 });   // non publié tant que non validé
  await staff.go("/admin/avis/");
  await staff.page.getByText("Essai automatique").waitFor({ timeout: 15000 });
  await staff.page.getByRole("button", { name: "Publier" }).click();
  await staff.page.getByText("Aucun avis en attente.").waitFor({ timeout: 15000 });
  await v.go(`/p/${slug}/`);
  await v.page.getByText("Essai automatique").waitFor({ timeout: 15000 });
  const text = await v.page.locator("section", { hasText: "Avis clients" }).last().innerText();
  assert(text.includes("Test A.") && text.includes("achat vérifié") && text.includes("5 sur 5"), "auteur abrégé ou note absents : " + text.slice(0, 160));
  await v.ctx.close();
});

await test("Rupture de stock : fiche non commandable, demande « prévenez-moi », notification au retour", async () => {
  await staff.go("/admin/produits/");
  await staff.page.getByPlaceholder("Nom, marque, référence ou SKU").fill(SKU);
  await staff.page.getByRole("button", { name: new RegExp(productName.slice(0, 24).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")) }).click();
  const row = staff.page.locator("tr", { hasText: SKU });
  await row.getByLabel(`Disponibilité ${SKU}`).selectOption("out_of_stock");
  await row.getByRole("button", { name: "Enregistrer" }).click();
  await row.getByText("Enregistré").waitFor({ timeout: 15000 });
  await client.go(`/p/${slug}/`);
  await client.page.getByRole("radio", { name: new RegExp(variants[SKU].l.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")) }).first().click().catch(() => {});
  await client.page.getByText("En rupture").first().waitFor({ timeout: 15000 });
  assert(await client.page.getByRole("button", { name: /Ajouter au panier/ }).first().isDisabled(), "l'ajout au panier doit être désactivé");
  await client.page.getByRole("button", { name: "Me prévenir" }).click();
  await client.page.getByText("C'est noté").waitFor({ timeout: 15000 });
  await staff.go("/admin/reglages/");
  await staff.page.locator("#alertes").getByText("Client connecté (notification automatique)").waitFor({ timeout: 15000 });
  await staff.go("/admin/produits/");
  await staff.page.getByPlaceholder("Nom, marque, référence ou SKU").fill(SKU);
  await staff.page.getByRole("button", { name: new RegExp(productName.slice(0, 24).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")) }).click();
  const row2 = staff.page.locator("tr", { hasText: SKU });
  await row2.getByLabel(`Disponibilité ${SKU}`).selectOption("in_stock");
  await row2.getByRole("button", { name: "Enregistrer" }).click();
  await row2.getByText("Enregistré").waitFor({ timeout: 15000 });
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
  await staff.page.getByText("Envoi non configuré").first().waitFor();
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
  await staff.page.locator("tr", { hasText: "AURA PET SHOP : e-mail d'essai" }).getByText("Non envoyé").waitFor({ timeout: 15000 });
});

await test("Remise en état : prix d'origine, « disponible », code promo supprimé — visible sur la boutique", async () => {
  await staff.go("/admin/emails/");
  for (const [id, msg] of [["#e-staff", "L'équipe ne recevra plus d'e-mail à chaque commande."], ["#e-site", "Les e-mails ne contiendront plus de lien vers le site."]]) {
    await staff.page.locator(id).fill("");
    await staff.page.locator("form", { has: staff.page.locator(id) }).getByRole("button", { name: "Enregistrer" }).click();
    await staff.page.getByText(msg).waitFor({ timeout: 15000 });
  }
  await staff.go("/admin/produits/");
  await staff.page.getByPlaceholder("Nom, marque, référence ou SKU").fill(SKU);
  await staff.page.getByRole("button", { name: new RegExp(productName.slice(0, 24).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")) }).click();
  const row = staff.page.locator("tr", { hasText: SKU });
  await row.getByLabel(`Prix de vente ${SKU}`).fill("18,000");
  await row.getByLabel(`Prix barré ${SKU}`).fill("");
  await row.getByLabel(`Disponibilité ${SKU}`).selectOption("on_order");
  await row.getByRole("button", { name: "Enregistrer" }).click();
  await row.getByText("Enregistré").waitFor({ timeout: 15000 });
  await staff.go("/admin/codes-promo/");
  await staff.page.getByRole("button", { name: "Supprimer le code TESTADMIN10" }).click();   // la confirmation est acceptée automatiquement
  await staff.page.getByRole("cell", { name: "TESTADMIN10", exact: true }).waitFor({ state: "detached", timeout: 15000 });
  const v = await session();
  await v.go(`/p/${slug}/`);
  await v.page.getByText(/^\s*(En stock|Disponible)\s*$/).first().waitFor({ timeout: 15000 });
  const text = await v.page.locator("main").innerText();
  assert(text.includes("18,000 DT") && !text.includes("15,000 DT"), "le prix d'origine n'est pas revenu sur la fiche");
  assert(!(await v.page.getByRole("navigation", { name: "Rayons" }).getByRole("link", { name: "Promotions" }).isVisible()), "le lien Promotions devrait avoir disparu");
  await v.ctx.close();
});

await test("Aucune erreur JavaScript pendant le scénario", async () => {
  assert(errors.length === 0, errors.slice(0, 4).join(" | "));
});

await browser.close();
console.log(results.join("\n"));
console.log(`\n${results.length - failures}/${results.length} étapes réussies (boutique + administration)`);
process.exit(failures ? 1 : 0);
