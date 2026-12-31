// Toutes les pages de l'administration, ouvertes avec un vrai compte d'équipe : aucune page vide, aucune erreur de la
// base, aucune erreur JavaScript, aucun débordement (ordinateur et téléphone). À lancer sur la plateforme locale
// (tests/repetition.sh). Un dossier en argument reçoit une capture de chaque page.
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { textsOut } from "./cases.mjs";
import { readdirSync } from "node:fs";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = process.env.BASE || "http://localhost:4173", shots = process.argv[2];
const { CLIENT_EMAIL, CLIENT_PASSWORD, STAFF_EMAIL, STAFF_PASSWORD } = process.env;
const sql = (q) => execFileSync("psql", ["-X", "-q", "-At", "-v", "ON_ERROR_STOP=1", "-h", "127.0.0.1", "-p", process.env.AURA_PG_PORT ?? "54329", "-U", "postgres", "-d", process.env.AURA_PG_DB ?? "aura_repetition", "-c", q], { encoding: "utf8" }).trim();
let ok = 0, ko = 0;
const test = async (name, fn) => { try { await fn(); ok++; console.log("  ok   " + name); } catch (e) { ko++; console.log("  FAIL " + name + "\n       " + String(e.message ?? e).split("\n").slice(0, 3).join(" ")); } };
const assert = (c, m) => { if (!c) throw new Error(m); };
const browser = await chromium.launch();

async function login(email, password, viewport) {
  const page = await (await browser.newContext({ viewport })).newPage();
  const seen = { errors: [] };
  page.on("pageerror", (e) => seen.errors.push("JavaScript : " + e.message));
  page.on("response", (r) => { if (r.status() >= 400 && /\/(rest|auth)\/v1/.test(r.url())) seen.errors.push(`base : ${r.status()} ${r.url().split("/v1/")[1].slice(0, 80)}`); });
  await page.goto(BASE + "/connexion/", { waitUntil: "networkidle" });
  await page.locator("#a-email").fill(email); await page.locator("#a-pass").fill(password);
  await page.getByRole("button", { name: "Me connecter" }).click();
  return { page, seen };
}

const TITLES = { "": "Tableau de bord", alertes: "Demandes « prévenez-moi »", avis: "Avis clients", campagnes: "Campagnes", clients: "Clients", "codes-promo": "Codes promo", commandes: "Commandes", emails: "E-mails automatiques", equipe: "Équipe", journal: "Journal", messages: "Messages", nouveautes: "Nouveautés du fournisseur", preparation: "À préparer", produits: "Produits et prix", recherches: "Recherches", reglages: "Réglages" };

const desk = await login(STAFF_EMAIL, STAFF_PASSWORD, { width: 1440, height: 900 }); desk.page.on("dialog", (d) => d.accept());
await test("connexion d'un membre de l'équipe : arrivée dans l'administration", () => desk.page.waitForURL(/\/admin\/$/, { timeout: 10000 }));
await test("un membre de l'équipe n'a pas d'espace client : « Compte » et toute page du compte ouvrent l'administration", async () => {
  for (const p of ["/compte/", "/compte/commandes/", "/compte/profil/"]) {
    await desk.page.goto(BASE + p, { waitUntil: "networkidle" }); await desk.page.waitForURL(/\/admin\/$/, { timeout: 10000 });
    await desk.page.getByRole("heading", { level: 1, name: "Tableau de bord" }).waitFor({ timeout: 8000 });
  }
  await desk.page.goto(BASE + "/", { waitUntil: "networkidle" });
  await desk.page.getByRole("navigation", { name: "Compte et panier" }).getByRole("link", { name: "Compte" }).click(); await desk.page.waitForURL(/\/admin\/$/, { timeout: 10000 });
});
await test("équipe : « Mot de passe et sécurité » depuis l'administration, sans le menu client, et retour", async () => {
  const { page } = desk;
  await page.getByRole("link", { name: "Mot de passe et sécurité" }).click(); await page.waitForURL(/\/compte\/securite\/$/, { timeout: 10000 });
  await page.getByRole("heading", { name: "Changer mon mot de passe" }).waitFor({ timeout: 8000 });
  const links = await page.getByRole("navigation", { name: "Mon compte" }).getByRole("link").allInnerTexts();
  assert(links.length === 1 && /Sécurité/.test(links[0]), "menu client montré à l'équipe : " + links.join(", "));
  await page.getByRole("link", { name: "Retour à l'administration" }).click(); await page.waitForURL(/\/admin\/$/, { timeout: 10000 });
});
await test("client ordinaire : arrivée dans son espace, sans lien vers l'administration, accès refusé s'il force l'adresse", async () => {
  const c = await login(CLIENT_EMAIL, CLIENT_PASSWORD, { width: 1280, height: 800 });
  await c.page.waitForURL(/\/compte\/$/, { timeout: 10000 }); await c.page.waitForTimeout(600);
  await c.page.getByRole("heading", { level: 1, name: "Tableau de bord" }).waitFor({ timeout: 8000 });
  assert(await c.page.getByRole("navigation", { name: "Mon compte" }).getByRole("link").count() === 10, "le client doit garder ses 10 rubriques");
  assert(await c.page.getByRole("link", { name: /administration/i }).count() === 0, "lien d'administration montré à un client");
  await c.page.goto(BASE + "/admin/nouveautes/", { waitUntil: "networkidle" }); await c.page.getByRole("heading", { name: "Accès refusé" }).waitFor({ timeout: 8000 });
  assert(!/Prix d'achat/.test(await c.page.locator("body").innerText()), "prix d'achat visible d'un client");
});

const folders = ["", ...readdirSync(new URL("../src/app/admin/", import.meta.url), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name)];
await test("menu : chaque page de l'administration y figure, et chaque lien mène à une page", async () => {
  const links = (await desk.page.getByRole("navigation", { name: "Administration" }).getByRole("link").evaluateAll((a) => a.map((x) => new URL(x.href).pathname))).sort();
  const pages = folders.map((f) => `/admin/${f ? f + "/" : ""}`).sort();
  assert(JSON.stringify(links) === JSON.stringify(pages), `menu : ${links.join(" ")} | pages : ${pages.join(" ")}`);
});
const phone = await login(STAFF_EMAIL, STAFF_PASSWORD, { width: 390, height: 844 }); await phone.page.waitForURL(/\/admin\/$/, { timeout: 10000 }).catch(() => {});
const visit = async ({ page, seen }, f, kind) => test(`${kind} : ${TITLES[f] ?? f}`, async () => {
  seen.errors.length = 0;
  await page.goto(`${BASE}/admin/${f ? f + "/" : ""}`, { waitUntil: "networkidle" });
  assert(TITLES[f], "page inconnue de cet essai : ajoutez son titre");
  await page.getByRole("heading", { level: 1, name: TITLES[f] }).waitFor({ timeout: 8000 });
  await page.waitForFunction(() => !document.querySelector('main [aria-busy="true"], [aria-busy="true"]') && !/Chargement…/.test(document.body.innerText), null, { timeout: 8000 });
  const alerts = (await page.locator('[role="alert"].bg-coral-50').allInnerTexts()).filter((t) => /erreur|denied|refus|introuvable|failed|column|function/i.test(t));
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  if (shots) await page.screenshot({ path: `${shots}/${kind === "téléphone" ? "tel" : "ordi"}-${f || "accueil"}.png`, fullPage: false });
  assert(!alerts.length && !seen.errors.length, [...alerts, ...seen.errors].join(" ; "));
  assert(wide <= 1, `la page déborde de ${wide} px`);
  const out = await page.evaluate(textsOut); assert(!out.length, out.slice(0, 5).join(" ; "));
  const twice = (await page.locator("body").innerText()).match(/\b(\d+) \1 [a-zé]+/); assert(!twice, "nombre écrit deux fois : " + twice?.[0]);
});
await Promise.all([(async () => { for (const f of folders) await visit(desk, f, "ordinateur"); })(), (async () => { for (const f of folders) await visit(phone, f, "téléphone"); })()]);

await test("menu rangé en cinq rubriques, dans l'ordre du travail", async () => {
  const groups = await desk.page.getByRole("navigation", { name: "Administration" }).getByRole("group").evaluateAll((g) => g.map((x) => x.querySelector("p").textContent + " : " + x.querySelectorAll("a").length));
  assert(groups.join(" | ") === "Au quotidien : 4 | Catalogue : 3 | Clients : 4 | Communication : 2 | Gestion : 3", groups.join(" | "));
});
await test(`téléphone : le menu se déplie, montre les ${folders.length} pages et la déconnexion, puis se referme`, async () => {
  const { page } = phone; await page.goto(BASE + "/admin/journal/", { waitUntil: "networkidle" });
  const nav = page.getByRole("navigation", { name: "Administration" }); assert(!(await nav.isVisible()), "menu déplié d'office");
  await page.getByRole("button", { name: /^Menu/ }).click();
  assert(await nav.getByRole("link").count() === folders.length && await page.getByRole("button", { name: "Me déconnecter" }).isVisible() && await page.getByRole("link", { name: "Voir la boutique" }).isVisible(), "menu incomplet");
  if (shots) await page.screenshot({ path: `${shots}/tel-menu.png` });
  await nav.getByRole("link", { name: "Réglages" }).click(); await page.waitForURL(/reglages/); await page.waitForTimeout(500); assert(!(await nav.isVisible()), "menu resté ouvert");
});
await test("Nouveautés : « Je le veux », « Écarter » et écart groupé par recherche", async () => {
  const { page } = desk;
  await page.goto(BASE + "/admin/nouveautes/", { waitUntil: "networkidle" });
  const item = page.locator("li", { hasText: "Collier d'essai" }); await item.waitFor({ timeout: 8000 });
  assert(/50,000 DT/.test(await item.innerText()) && /23 %/.test(await item.innerText()), "prix d'achat ou marge absents : " + (await item.innerText()).slice(0, 200));
  await item.getByRole("button", { name: "Je le veux" }).click(); await page.getByRole("tab", { name: "Retenus (1)" }).waitFor({ timeout: 8000 });
  await page.locator("#n-q").fill("présentoir"); await page.getByRole("button", { name: "Écarter les 2 affichés" }).click();
  await page.getByRole("tab", { name: "Écartés (2)" }).waitFor({ timeout: 8000 });
});
await test("Stock du fournisseur : recherche d'un article et filtre « En rupture »", async () => {
  const { page } = desk;
  await page.goto(BASE + "/admin/reglages/", { waitUntil: "networkidle" });
  const box = page.locator("section", { has: page.locator("#r-stock") });
  await box.getByText("AURA-0006-01").waitFor({ timeout: 8000 });
  await page.locator("#r-stock-q").fill("AURA-0007"); await box.getByText("AURA-0006-01").waitFor({ state: "detached", timeout: 8000 });
  await page.locator("#r-stock-q").fill(""); await box.getByRole("button", { name: "En rupture" }).click();
  await box.locator("tbody tr").first().waitFor(); await page.waitForTimeout(800);
  const rows = await box.locator("tbody tr").allInnerTexts(); assert(rows.length === 1 && /Rupture/.test(rows[0]), "une seule rupture attendue : " + rows.length);
});

await test("Prévenez-moi : la personne à rappeler, avec son article et son téléphone, puis demande classée", async () => {
  const { page } = desk;
  await page.goto(BASE + "/admin/alertes/", { waitUntil: "networkidle" });
  const section = (title) => page.locator("section", { has: page.getByRole("heading", { level: 2, name: title }) });
  const row = section(/^À rappeler/).locator("li"); await row.waitFor({ timeout: 8000 });
  const said = await row.innerText(); assert(/AURA-0006-01/.test(said) && /22 333 444/.test(said), "article ou téléphone absent : " + said);
  assert(/attente@essai\.test/.test(await section("Prévenus automatiquement").innerText()), "demande par e-mail absente");
  await row.getByRole("button", { name: "Classer" }).click(); await page.getByText("Personne à rappeler.").waitFor({ timeout: 8000 });
  assert(/attente@essai\.test/.test(await section("Prévenus automatiquement").innerText()), "l'autre demande a été classée aussi");
});
await test("Messages : une note complétée pendant son enregistrement, ou pendant qu'un collègue classe le message, n'est pas perdue", async () => {
  const { page } = desk, slow = /\/rest\/v1\/contact_messages/;
  await page.goto(BASE + "/admin/messages/", { waitUntil: "networkidle" });
  const card = page.locator("li", { hasText: "Essai Note" }), note = card.getByLabel(/^Note interne/);
  const more = async (text) => { await note.focus(); await page.keyboard.press("End"); await page.keyboard.type(text, { delay: 60 }); };
  const shown = async (text) => { await page.waitForTimeout(1200); assert(await note.inputValue() === text, `à l'écran : « ${await note.inputValue()} »`); };
  const kept = (text) => { const now = sql("select staff_note || '|' || status from contact_messages where name = 'Essai Note'"); assert(now === text, "en base : " + now); };
  await page.route(slow, async (r) => { await new Promise((next) => setTimeout(next, 400)); await r.continue().catch(() => {}); });
  await more("Rappelé"); await note.blur(); await more(" deux fois"); await shown("Rappelé deux fois");
  await note.blur(); await card.getByText("Note enregistrée.").waitFor({ timeout: 8000 }); kept("Rappelé deux fois|new");
  await more(" ce matin"); sql("update contact_messages set status = 'archived' where name = 'Essai Note'");
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); await shown("Rappelé deux fois ce matin");
  await note.blur(); await card.waitFor({ state: "detached", timeout: 8000 }); kept("Rappelé deux fois ce matin|archived");
  await page.unroute(slow);
});

// Droits : chaque rôle ouvre ses pages sans erreur, et seulement elles.
const PAGES = { "employe@essai.test": ["commandes", "messages", "preparation"], "gestion@essai.test": ["", "alertes", "avis", "clients", "codes-promo", "commandes", "messages", "preparation", "produits", "recherches"] };
await Promise.all(Object.entries(PAGES).map(([email, mine]) => test(`droits de ${email} : ${mine.length} pages, les autres fermées`, async () => {
  const { page, seen } = await login(email, STAFF_PASSWORD, { width: 1280, height: 850 });
  await page.waitForURL(mine.includes("") ? /\/admin\/$/ : /\/admin\/commandes\/$/, { timeout: 12000 });
  const nav = page.getByRole("navigation", { name: "Administration" }); await nav.waitFor({ timeout: 8000 });
  const links = (await nav.getByRole("link").evaluateAll((a) => a.map((x) => new URL(x.href).pathname.replace(/^\/admin\/|\/$/g, "")))).sort();
  assert(JSON.stringify(links) === JSON.stringify(mine), "menu : " + links.join(" "));
  for (const f of folders) {
    seen.errors.length = 0;
    await page.goto(`${BASE}/admin/${f ? f + "/" : ""}`, { waitUntil: "networkidle" });
    if (f === "" && !mine.includes("")) { await page.waitForURL(/\/admin\/commandes\/$/, { timeout: 8000 }); continue; }
    await page.getByRole("heading", { level: 1, name: mine.includes(f) ? TITLES[f] : "Page réservée" }).waitFor({ timeout: 8000 });
    assert(!seen.errors.length, `${f} : ${seen.errors.join(" ; ")}`);
    if (!mine.includes(f)) assert(!/Prix d'achat/.test(await page.locator("body").innerText()), "prix d'achat visible");
  }
})));
await test("Équipe : trois rôles expliqués, « Employé » proposé d'office", async () => {
  await desk.page.goto(BASE + "/admin/equipe/", { waitUntil: "networkidle" });
  assert(await desk.page.locator("#t-role").inputValue() === "support", "le rôle proposé doit être le plus limité");
  assert((await desk.page.locator("#t-role option").allInnerTexts()).join() === "Employé,Gestionnaire,Administrateur", "rôles");
  assert(await desk.page.getByLabel("Rôle de Employe Essai").inputValue() === "support", "rôle de l'employé mal affiché");
  if (shots) await desk.page.screenshot({ path: `${shots}/ordi-equipe.png` });
});
await browser.close();
console.log(`\n${ok}/${ok + ko} contrôles de l'administration réussis`);
if (ko) process.exit(1);
