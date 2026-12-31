// L'espace client, avec un vrai compte sur la plateforme locale (tests/repetition.sh) : chaque page s'ouvre sans erreur
// sur ordinateur et sur téléphone, et chaque fonction enregistre vraiment dans la base (profil, adresses, animaux,
// favoris, commandes, avis, alertes, notifications, sécurité). Un dossier en argument reçoit une capture de chaque page.
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { textsOut } from "./cases.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = process.env.BASE || "http://localhost:4173", shots = process.argv[2];
const { CLIENT_EMAIL, CLIENT_PASSWORD } = process.env;
const sql = (q) => execFileSync("psql", ["-X", "-q", "-At", "-v", "ON_ERROR_STOP=1", "-h", "127.0.0.1", "-p", process.env.AURA_PG_PORT ?? "54329", "-U", "postgres", "-d", process.env.AURA_PG_DB ?? "aura_repetition", "-c", q], { encoding: "utf8" }).trim();
let ok = 0, ko = 0;
const test = async (name, fn) => { try { await fn(); ok++; console.log("  ok   " + name); } catch (e) { ko++; console.log("  FAIL " + name + "\n       " + String(e.message ?? e).split("\n").slice(0, 3).join(" ")); } };
const assert = (c, m) => { if (!c) throw new Error(m); };
const browser = await chromium.launch();

async function open(viewport, password = CLIENT_PASSWORD) {
  const page = await (await browser.newContext({ viewport })).newPage();
  const seen = [];
  page.on("pageerror", (e) => seen.push("JavaScript : " + e.message));
  page.on("response", (r) => { if (r.status() >= 400 && /\/(rest|auth)\/v1/.test(r.url())) seen.push(`base : ${r.status()} ${r.url().split("/v1/")[1].slice(0, 80)}`); });
  page.on("dialog", (d) => d.accept());
  const go = (p) => page.goto(BASE + p, { waitUntil: "networkidle" });
  await go("/connexion/");
  await page.locator("#a-email").fill(CLIENT_EMAIL); await page.locator("#a-pass").fill(password);
  await page.getByRole("button", { name: "Me connecter" }).click();
  await page.waitForURL(/\/compte\/$/, { timeout: 12000 });
  return { page, seen, go };
}
const SKU = "AURA-0006-01", OUT = "AURA-0007-01";
const variants = await (await fetch(BASE + "/data/variants.json")).json();
/** Met l'article d'essai au panier comme un client : ouvrir sa fiche, choisir l'option, ajouter. */
const toCart = async (p) => {
  await p.goto(BASE + `/p/${variants[SKU].s}/`, { waitUntil: "networkidle" });
  await p.getByRole("radio", { name: variants[SKU].l }).first().click(); await p.getByRole("button", { name: "Ajouter au panier" }).first().click();
  await p.waitForFunction((sku) => localStorage.getItem("aura-cart")?.includes(sku), SKU, { timeout: 8000 });
};
const desk = await open({ width: 1366, height: 900 }), { page, go, seen } = desk;

await test("Profil : nom, téléphone et accord e-mail enregistrés dans la base et retrouvés", async () => {
  await go("/compte/profil/");
  await page.locator("#pr-first").fill("Amira"); await page.locator("#pr-phone").fill("abc");
  await page.getByRole("button", { name: "Enregistrer" }).click(); await page.getByText("Indiquez un numéro tunisien à 8 chiffres.").waitFor({ timeout: 5000 });
  await page.locator("#pr-phone").fill("22 333 444"); await page.getByLabel("Recevoir les conseils et offres par e-mail").check();
  await page.getByRole("button", { name: "Enregistrer" }).click(); await page.getByText("Profil enregistré.").waitFor({ timeout: 8000 });
  assert(sql(`select first_name||'|'||phone||'|'||marketing_email from profiles p join auth.users u on u.id=p.id where u.email='${CLIENT_EMAIL}'`) === "Amira|22333444|true", "profil non enregistré dans la base");
  await page.reload({ waitUntil: "networkidle" });
  assert(await page.locator("#pr-first").inputValue() === "Amira" && await page.getByLabel("Recevoir les conseils et offres par e-mail").isChecked(), "profil non retrouvé après rechargement");
  await page.getByText("Bonjour Amira").waitFor({ timeout: 5000 });
});

await test("Adresses : ajout, modification, adresse par défaut, pré-remplissage de la commande, suppression", async () => {
  await go("/compte/adresses/");
  await page.getByRole("button", { name: "Ajouter une adresse" }).click();
  await page.locator("#ad-label").fill("Maison"); await page.locator("#ad-phone").fill("22 333 444"); await page.locator("#ad-gov").selectOption("Sousse");
  await page.locator("#ad-city").fill("Sousse Ville"); await page.locator("#ad-street").fill("5 avenue Habib Bourguiba");
  await page.getByRole("button", { name: "Enregistrer" }).click(); await page.getByText("5 avenue Habib Bourguiba").waitFor({ timeout: 8000 });
  await page.getByRole("button", { name: "Modifier l'adresse Maison" }).click();
  await page.locator("#ad-street").fill("7 rue de la Plage"); await page.getByRole("button", { name: "Enregistrer" }).click();
  await page.getByText("7 rue de la Plage").waitFor({ timeout: 8000 });
  await page.reload({ waitUntil: "networkidle" }); await page.getByText("7 rue de la Plage").waitFor({ timeout: 8000 });
  assert(sql("select count(*)||'|'||bool_and(is_default) from addresses") === "1|true", "une seule adresse, par défaut, attendue dans la base");
  assert(/22 333 444/.test(await page.locator("main").innerText()) && await page.getByText("Par défaut").count() === 1, "téléphone lisible et mention « Par défaut » attendus");
  await page.evaluate((s) => localStorage.setItem("aura-cart", JSON.stringify({ state: { lines: [{ sku: s, qty: 1 }] }, version: 0 })), SKU);
  await go("/commande/");
  await page.waitForFunction(() => document.querySelector("#f-city")?.value === "Sousse Ville", null, { timeout: 8000 });
  assert(await page.locator("#f-governorate").inputValue() === "Sousse" && await page.locator("#f-address").inputValue() === "7 rue de la Plage", "adresse non pré-remplie à la commande");
  // Une adresse refusée (30 par compte) ne retire pas à l'ancienne la mention « Par défaut ».
  sql("insert into addresses (user_id, label, full_name, phone, governorate_id, city, street) select user_id, 'Essai ' || n, full_name, phone, governorate_id, city, street from addresses, generate_series(1, 29) n");
  await go("/compte/adresses/");
  await page.getByRole("button", { name: "Ajouter une adresse" }).click();
  await page.locator("#ad-label").fill("Bureau"); await page.locator("#ad-gov").selectOption("Tunis"); await page.locator("#ad-city").fill("Tunis"); await page.locator("#ad-street").fill("1 rue d'essai");
  await page.getByRole("checkbox", { name: /Utiliser par défaut/ }).check(); await page.getByRole("button", { name: "Enregistrer" }).click(); await page.locator("main form [role=alert]").waitFor({ timeout: 8000 });
  assert(sql("select string_agg(label, ',') from addresses where is_default") === "Maison", "adresse par défaut perdue après un refus");
  sql("delete from addresses where label like 'Essai %'"); seen.length = 0;
  await go("/compte/adresses/");
  await page.getByRole("button", { name: "Supprimer l'adresse Maison" }).click(); await page.getByText("Aucune adresse enregistrée").waitFor({ timeout: 8000 });
});

await test("Animaux : fiche créée, modifiée, retrouvée, puis supprimée", async () => {
  await go("/compte/animaux/");
  await page.getByRole("button", { name: "Ajouter un animal" }).click();
  await page.locator("#p-name").fill("Mimi"); await page.locator("#p-weight").fill("3.8"); await page.getByRole("button", { name: "Oui", exact: true }).click();
  await page.getByRole("button", { name: "Enregistrer" }).click(); await page.getByRole("heading", { name: "Mimi" }).waitFor({ timeout: 8000 });
  assert(await page.getByRole("link", { name: "Alimentation pour chat stérilisé" }).isVisible(), "lien vers le rayon adapté absent");
  await page.getByRole("button", { name: "Modifier la fiche de Mimi" }).click(); await page.locator("#p-breed").fill("Européen");
  await page.getByRole("button", { name: "Enregistrer" }).click(); await page.getByText("Européen").first().waitFor({ timeout: 8000 });
  await page.reload({ waitUntil: "networkidle" }); await page.getByRole("heading", { name: "Mimi" }).waitFor({ timeout: 8000 });
  await go("/compte/"); await page.getByText("Mimi").first().waitFor({ timeout: 8000 });   // repris sur le tableau de bord
  await go("/compte/animaux/");
  await page.getByRole("button", { name: "Supprimer la fiche de Mimi" }).click(); await page.getByText("Aucun animal enregistré").waitFor({ timeout: 8000 });
});

let favorite = "";
await test("Favoris : ajoutés depuis un rayon, gardés dans le compte et retrouvés sur un autre appareil", async () => {
  await go("/chien/jouets/");
  const card = page.locator("article").first(); favorite = await card.locator("h3").textContent();
  await card.getByRole("button", { name: /aux favoris/ }).click();
  await go("/compte/favoris/"); await page.locator("article", { hasText: favorite }).first().waitFor({ timeout: 8000 });
  assert(sql("select count(*) from favorites") === "1", "favori non enregistré dans la base");
  const other = await open({ width: 1280, height: 800 });
  await other.go("/compte/favoris/"); await other.page.locator("article", { hasText: favorite }).first().waitFor({ timeout: 10000 });
  await other.page.locator("article", { hasText: favorite }).first().getByRole("button", { name: /favoris/ }).click();
  await other.page.waitForFunction(() => !document.querySelector("main article"), null, { timeout: 8000 });
  assert(sql("select count(*) from favorites") === "0", "favori non retiré de la base");
  await other.page.context().close();
});

let number = "";
await test("Commandes : nouvelle commande visible dans le compte, annulable avant confirmation, « Commander à nouveau »", async () => {
  await page.evaluate((s) => localStorage.setItem("aura-cart", JSON.stringify({ state: { lines: [{ sku: s, qty: 1 }] }, version: 0 })), SKU);
  await go("/commande/");
  await page.getByText("Retrait à la clinique vétérinaire AURA").first().click();
  await page.locator("#f-lastName").fill("Automatique"); await page.locator("#f-terms").check();
  await page.getByRole("button", { name: "Confirmer ma commande" }).click();
  await page.waitForURL(/\/commande\/confirmation\//, { timeout: 15000 }); await page.getByText("Numéro de commande").waitFor({ timeout: 10000 });
  number = (await page.locator("main").innerText()).match(/AP-\d{6}-[0-9A-Z]{4,}/)?.[0] ?? ""; assert(number, "numéro de commande absent");
  await go("/compte/commandes/");
  const item = page.locator("li", { has: page.getByRole("heading", { name: `Commande ${number}` }) });
  await item.waitFor({ timeout: 8000 });
  await item.getByRole("button", { name: "Annuler cette commande" }).click(); await page.getByRole("button", { name: "Oui, annuler" }).click();
  await item.getByText("Annulée", { exact: true }).first().waitFor({ timeout: 8000 });
  assert(sql(`select status from orders where number='${number}'`) === "cancelled", "annulation non enregistrée");
  await page.evaluate(() => localStorage.setItem("aura-cart", JSON.stringify({ state: { lines: [] }, version: 0 })));
  await go("/compte/commandes/");
  await page.getByRole("button", { name: "Commander à nouveau" }).first().click(); await page.waitForURL(/\/panier\/$/, { timeout: 8000 });
  await page.locator("main li").first().waitFor({ timeout: 8000 });
});

await test("Avis : l'avis déposé figure dans « Avis déposés », avec son état", async () => {
  await go("/compte/avis/");
  const mine = page.getByRole("region", { name: "Avis déposés" }); await mine.getByText("Essai automatique").waitFor({ timeout: 8000 });
  assert(/Publié|En ligne|validé/i.test(await mine.innerText()), "état de l'avis absent : " + (await mine.innerText()).slice(0, 160));
});

await test("Alertes : « Me prévenir » sur un article en rupture, retrouvée dans le compte, puis retirée", async () => {
  sql(`update product_variants set availability='out_of_stock' where sku='${OUT}'`);
  await go(`/p/${variants[OUT].s}/`);
  await page.getByRole("radio", { name: new RegExp(variants[OUT].l.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")) }).first().click().catch(() => {});
  await page.getByText("En rupture").first().waitFor({ timeout: 10000 });
  await page.getByRole("button", { name: "Me prévenir" }).click(); await page.getByText("C'est noté").waitFor({ timeout: 8000 });
  await go("/compte/alertes/");
  const waiting = page.getByRole("region", { name: "En attente du retour" }); await waiting.getByText(variants[OUT].n).waitFor({ timeout: 8000 });
  await waiting.getByRole("button", { name: /Ne plus me prévenir pour/ }).click();
  await page.waitForFunction(() => !document.querySelector('[aria-labelledby="al-wait"]'), null, { timeout: 8000 });
  assert(sql("select count(*) from stock_alerts where user_id is not null and notified_at is null") === "0", "alerte non retirée de la base");
});

await test("Notifications : le suivi des commandes y figure, la pastille « non lu » disparaît après lecture", async () => {
  assert(Number(sql("select count(*) from notifications where read_at is null")) > 0, "aucune notification non lue avant l'essai");
  await go("/compte/");
  assert(await page.getByRole("navigation", { name: "Mon compte" }).getByRole("link", { name: /Notifications\s*\d+/ }).count() === 1, "pastille des notifications non lues absente");
  await go("/compte/notifications/"); await page.getByText(new RegExp(`Commande ${number}`)).first().waitFor({ timeout: 8000 });
  await page.getByText("Nouveau", { exact: true }).first().waitFor({ timeout: 3000 });   // le client voit d'abord ce qui est nouveau…
  await page.waitForFunction(() => true, null, { timeout: 100 }); await page.waitForTimeout(2200);   // … puis tout est marqué lu
  await go("/compte/");
  assert(await page.getByRole("navigation", { name: "Mon compte" }).getByRole("link", { name: /Notifications\s*\d+/ }).count() === 0, "la pastille reste après lecture");
  assert(sql("select count(*) from notifications where read_at is null") === "0", "notifications non marquées lues dans la base");
});

await test("Panier sur deux onglets : l'article retiré dans l'un ne revient pas par une lecture arrivée en retard dans l'autre", async () => {
  sql("delete from carts");
  const one = await open({ width: 1280, height: 800 }), late = await one.page.context().newPage(), items = () => sql("select items from carts");
  await toCart(one.page); await one.page.waitForTimeout(2500); assert(items().includes(SKU), "panier non enregistré dans le compte : " + items());
  let arrive; const held = new Promise((done) => (arrive = done));
  await late.route(/\/rest\/v1\/carts/, async (r) => { const answer = await r.fetch(); await held; await r.fulfill({ response: answer }).catch(() => {}); });
  const read = late.waitForRequest((r) => /\/rest\/v1\/carts/.test(r.url()) && r.method() === "GET"); await late.goto(BASE + "/panier/"); await read; await late.waitForTimeout(500);
  await one.go("/panier/"); await one.page.getByRole("button", { name: /^(Retirer|Supprimer)/ }).first().click(); await one.page.waitForTimeout(1500);
  assert(items() === "[]", "panier du compte non vidé : " + items());
  arrive(); await late.waitForTimeout(1500);
  const here = await late.evaluate(() => JSON.parse(localStorage.getItem("aura-cart")).state.lines.length);
  assert(here === 0 && items() === "[]", `l'article est revenu : ${here} sur l'appareil, ${items()} dans le compte`);
  await one.page.context().close();
});

await test("Appareil partagé : session fermée depuis un autre onglet, la commande ne montre plus les coordonnées du client", async () => {
  const one = await open({ width: 1280, height: 800 });
  await toCart(one.page); await one.go("/commande/");
  await one.page.waitForFunction(() => document.querySelector("#f-phone")?.value, null, { timeout: 8000 });
  await one.page.goto("about:blank");   // cet onglet est ailleurs quand la session se ferme
  const two = await one.page.context().newPage(); await two.goto(BASE + "/compte/", { waitUntil: "networkidle" });
  await two.getByRole("button", { name: "Me déconnecter", exact: true }).click(); await two.waitForURL(BASE + "/", { timeout: 8000 });
  await toCart(two);   // le visiteur suivant remplit son panier
  await one.go("/commande/"); await one.page.locator("#f-phone").waitFor({ timeout: 8000 });
  await one.page.waitForFunction(() => ["firstName", "lastName", "phone", "email"].every((k) => !document.querySelector("#f-" + k).value), null, { timeout: 5000 });
  await one.page.context().close();
});

const PAGES = { "": "Tableau de bord", commandes: "Mes commandes", favoris: "Mes favoris", animaux: "Mes animaux", adresses: "Mes adresses", avis: "Mes avis", alertes: "Mes alertes", notifications: "Notifications", profil: "Mon profil", securite: "Sécurité" };
const phone = await open({ width: 390, height: 844 });
const visit = (s, kind) => async () => { for (const [f, title] of Object.entries(PAGES)) await test(`${kind} : ${title}`, async () => {
  s.seen.length = 0;
  await s.go(`/compte/${f ? f + "/" : ""}`);
  await s.page.getByRole("heading", { level: 1, name: title }).waitFor({ timeout: 8000 });
  await s.page.waitForFunction(() => !document.querySelector("main .animate-pulse"), null, { timeout: 8000 });
  const wide = await s.page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  if (shots) await s.page.screenshot({ path: `${shots}/${kind === "téléphone" ? "tel" : "ordi"}-${f || "accueil"}.png`, fullPage: true });
  assert(!s.seen.length, s.seen.join(" ; ")); assert(wide <= 1, `la page déborde de ${wide} px`);
  const out = await s.page.evaluate(textsOut); assert(!out.length, out.slice(0, 5).join(" ; "));
  assert(await s.page.getByText(/n'a pas pu être chargé|Réessayer/).count() === 0, "message d'échec de chargement affiché");
}); };
await test("menu du compte : dix rubriques, chacune mène à sa page", async () => {
  const links = await page.getByRole("navigation", { name: "Mon compte" }).getByRole("link").evaluateAll((a) => a.map((x) => new URL(x.href).pathname));
  assert(JSON.stringify(links) === JSON.stringify(Object.keys(PAGES).map((f) => `/compte/${f ? f + "/" : ""}`)), links.join(" "));
});
await Promise.all([visit(desk, "ordinateur")(), visit(phone, "téléphone")()]);

await test("Sécurité : mot de passe actuel exigé, changement, demande de suppression, déconnexion partout, reconnexion", async () => {
  await go("/compte/securite/");
  await page.locator("#se-current").fill("pas-le-bon"); await page.locator("#se-next").fill("nouveau-motdepasse-2");
  await page.getByRole("button", { name: "Changer le mot de passe" }).click(); await page.getByText("Le mot de passe actuel est incorrect.").waitFor({ timeout: 8000 });
  await page.locator("#se-current").fill(CLIENT_PASSWORD);
  await page.getByRole("button", { name: "Changer le mot de passe" }).click(); await page.getByText("Mot de passe changé.").waitFor({ timeout: 8000 });
  await page.getByRole("button", { name: "Demander la suppression" }).click(); await page.getByRole("button", { name: "Oui, envoyer la demande" }).click();
  await page.getByText(/Demande envoyée/).waitFor({ timeout: 8000 });
  assert(sql("select count(*) from contact_messages where message like 'Demande de suppression de compte%'") === "1", "demande de suppression non reçue par l'équipe");
  await page.getByRole("button", { name: "Me déconnecter partout" }).click(); await page.waitForURL(/\/connexion\/$/, { timeout: 8000 });
  await page.locator("#a-email").fill(CLIENT_EMAIL); await page.locator("#a-pass").fill(CLIENT_PASSWORD);
  await page.getByRole("button", { name: "Me connecter" }).click(); await page.getByText("E-mail ou mot de passe incorrect.").waitFor({ timeout: 8000 });
  await page.locator("#a-pass").fill("nouveau-motdepasse-2"); await page.getByRole("button", { name: "Me connecter" }).click();
  await page.waitForURL(/\/compte\/$/, { timeout: 12000 });
});
await browser.close();
console.log(`\n${ok}/${ok + ko} contrôles de l'espace client réussis`);
if (ko) process.exit(1);
