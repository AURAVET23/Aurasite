// Parcours exhaustif du site exporté (mode démonstration) : node tests/parcours.mjs
//   1. Liens      : chaque lien interne et chaque image du site répondent.
//   2. Appareils  : iPhone, iPad, Android, tablettes, ordinateurs — pas de défilement horizontal, un seul titre,
//                   pas d'image cassée, zones tactiles assez grandes, aucun texte hors de sa case, aucune erreur JavaScript.
//   3. Boutons    : chaque bouton visible des pages clés est pressé ; rien ne casse.
//   4. Retour     : les boutons « précédent » et « suivant » du navigateur ramènent au bon endroit, filtres compris.
// Prérequis : `npm run build` (sans clés Supabase) puis `python3 tests/serve.py 4173`.
import { createRequire } from "node:module";
import { textsOut } from "./cases.mjs";
const { chromium, devices } = createRequire(import.meta.url)("playwright");

const BASE = (process.env.BASE || "http://localhost:4173").replace(/\/$/, "");
const ORIGIN = new URL(BASE).origin, PREFIX = new URL(BASE).pathname.replace(/\/$/, "");
const bare = (href) => (PREFIX && href.startsWith(PREFIX) ? href.slice(PREFIX.length) || "/" : href);
const results = [], jobs = []; let failures = 0;
/** Inscrit un contrôle ; ils ont chacun leur fenêtre et sont lancés ensemble à la fin du fichier, trois à la fois (WORKERS=1 pour un seul). */
function test(name, fn) {
  const rank = jobs.length;
  jobs.push(async () => {
    try { const note = await fn(); results[rank] = `  ok   ${name}${note ? ` — ${note}` : ""}`; }
    catch (e) { failures++; results[rank] = `  FAIL ${name}\n       ${String(e.message || e).split("\n").slice(0, 6).join("\n       ")}`; }
  });
}
const assert = (c, m) => { if (!c) throw new Error(m); };

const browser = await chromium.launch();
const api = await (await browser.newContext()).newPage();
const cards = await (await api.request.get(BASE + "/data/cards.json")).json();
const variants = await (await api.request.get(BASE + "/data/variants.json")).json();
const multi = cards.find((c) => c.variantCount > 2 && c.image && !c.isVet);          // fiche avec choix de format
const single = cards.find((c) => c.singleSku && c.image && !c.isVet);
const skus = Object.keys(variants).filter((k) => !variants[k].v && variants[k].w && variants[k].w <= 2000).slice(0, 2);
const CART = skus.map((sku, i) => ({ sku, qty: i + 1 }));
const DEMO_TOKEN = "00000000-0000-4000-8000-000000000001";

// ───────────────────────── 1. Liens et images ─────────────────────────
test("Liens : toutes les pages du site se répondent entre elles, aucune image manquante", async () => {
  const seen = new Set(["/"]), queue = ["/"], assets = new Set(), broken = [];
  while (queue.length) {
    const path = queue.shift();
    const res = await api.request.get(BASE + path, { maxRedirects: 0 });
    if (res.status() !== 200) { broken.push(`${path} -> ${res.status()}`); continue; }
    if (!(res.headers()["content-type"] || "").includes("text/html")) continue;
    const html = await res.text();
    for (const m of html.matchAll(/(?:href|src)="(\/[^"#?]*)(?:[?#][^"]*)?"/g)) {
      const p = bare(m[1]);
      if (p.startsWith("/_next/")) continue;
      if (/\.[a-z0-9]{2,12}$/i.test(p)) { assets.add(p); continue; }
      const page = p.endsWith("/") ? p : p + "/";
      if (!seen.has(page)) { seen.add(page); queue.push(page); }
    }
  }
  for (const a of assets) { const r = await api.request.head(BASE + a); if (r.status() !== 200) broken.push(`${a} -> ${r.status()}`); }
  assert(broken.length === 0, `${broken.length} adresse(s) en erreur : ${broken.slice(0, 8).join(", ")}`);
  assert(seen.size > 450, `seulement ${seen.size} pages parcourues`);
  return `${seen.size} pages, ${assets.size} images et fichiers`;
});

// ───────────────────────── 2. Appareils ─────────────────────────
const dev = (name, fallback) => devices[name] ?? fallback;
const DEVICES = [
  ["Très petit téléphone (320)", { viewport: { width: 320, height: 568 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }],
  ["iPhone SE (375)", dev("iPhone SE", { viewport: { width: 375, height: 667 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 })],
  ["iPhone 14 (390)", dev("iPhone 14", { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 })],
  ["iPhone 14 Pro Max (430)", dev("iPhone 14 Pro Max", { viewport: { width: 430, height: 932 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 })],
  ["Android Pixel 7 (412)", dev("Pixel 7", { viewport: { width: 412, height: 915 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2.6 })],
  ["Petit Android (360)", dev("Galaxy S8", { viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 })],
  ["iPad Mini portrait (768)", dev("iPad Mini", { viewport: { width: 768, height: 1024 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 })],
  ["iPad couché (1024)", { viewport: { width: 1024, height: 768 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }],
  ["iPad Pro 11 paysage (1194)", dev("iPad Pro 11 landscape", { viewport: { width: 1194, height: 834 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 })],
  ["Tablette Android (712)", dev("Galaxy Tab S4", { viewport: { width: 712, height: 1138 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2.25 })],
  ["Ordinateur portable (1366)", { viewport: { width: 1366, height: 768 } }],
  ["Grand écran (1920)", { viewport: { width: 1920, height: 1080 } }],
];
const PAGES = [
  "/", "/chat/", "/chien/", "/oiseaux-et-rongeurs/", "/hygiene-et-soins/", "/sante/", "/transport/", "/chat/alimentation/croquettes/", `/p/${multi.slug}/`, `/p/${single.slug}/`, "/panier/", "/commande/", "/connexion/", "/connexion/?mode=inscription",
  "/trouver-son-alimentation/", "/trouver-son-alimentation/?animal=chat&age=adulte&sterilise=non&type=tout&besoin=aucun", "/recherche/?q=croquettes", "/promotions/", "/comparer/", "/favoris/",
  "/infolettre/", `/desabonnement/?t=${DEMO_TOKEN}`, "/suivi-commande/", "/nutrition-veterinaire/", "/marques/", "/guides/", "/guides/trouver-la-bonne-taille-de-collier-et-de-harnais/", "/faq/", "/livraison/", "/retrait-hammamet/", "/contact/", "/a-propos/", "/cgv/", "/page-qui-n-existe-pas/",
];
const ACCOUNT_PAGES = ["/compte/", "/compte/commandes/", "/compte/favoris/", "/compte/animaux/", "/compte/adresses/", "/compte/avis/", "/compte/alertes/", "/compte/notifications/", "/compte/profil/", "/compte/securite/"];

/** Contrôles faits dans la page : débordement, titre, images, zones tactiles. */
const audit = (touch) => {
  const out = [];
  // Sur téléphone, innerWidth grandit avec un contenu trop large (la page dézoome) : la référence est la largeur de l'écran.
  const vw = Math.min(window.innerWidth, screen.width || window.innerWidth);
  if (document.documentElement.scrollWidth > vw + 1) {
    const wide = [...document.querySelectorAll("body *")].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.right > vw + 1 && getComputedStyle(e).position !== "fixed"; }).slice(0, 3)
      .map((e) => `${e.tagName.toLowerCase()}${e.className && typeof e.className === "string" ? "." + e.className.split(" ")[0] : ""}`);
    out.push(`défilement horizontal (${document.documentElement.scrollWidth} px pour ${vw}) : ${wide.join(", ")}`);
  }
  const shown = (e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none" && s.opacity !== "0"; };
  const h1 = [...document.querySelectorAll("h1")].filter(shown).length;
  if (h1 !== 1) out.push(`${h1} titre(s) principal(aux) au lieu d'un`);
  const dead = [...document.images].filter((i) => i.complete && i.naturalWidth === 0 && i.getAttribute("src")).map((i) => i.getAttribute("src")).slice(0, 3);
  if (dead.length) out.push(`image(s) cassée(s) : ${dead.join(", ")}`);
  if (touch) {
    // Zone tactile : au moins 24 × 24 px (WCAG 2.2). Les liens dans une phrase et les cases portées par leur libellé sont exemptés.
    const small = [...document.querySelectorAll("a[href], button, select, [role=button], [role=tab], input:not([type=hidden])")].filter((e) => {
      if (!shown(e) || e.closest(".sr-only") || e.disabled) return false;
      const s = getComputedStyle(e), r = e.getBoundingClientRect();
      if (e.tagName === "A" && s.display === "inline") return false;
      if (e.tagName === "INPUT" && ["checkbox", "radio"].includes(e.type) && e.closest("label")) return false;
      if (r.bottom < 0 || r.top > document.documentElement.scrollHeight) return false;
      return r.width < 24 || r.height < 24;
    }).slice(0, 4).map((e) => `« ${(e.getAttribute("aria-label") || e.textContent || e.tagName).trim().slice(0, 30)} » ${Math.round(e.getBoundingClientRect().width)}×${Math.round(e.getBoundingClientRect().height)}`);
    if (small.length) out.push(`zone(s) tactile(s) trop petite(s) : ${small.join(" ; ")}`);
  }
  return out;
};
const seedCart = (page, lines = CART) => page.evaluate((l) => localStorage.setItem("aura-cart", JSON.stringify({ state: { lines: l }, version: 0 })), lines);
async function signUp(page, tag) {
  await page.goto(BASE + "/connexion/?mode=inscription", { waitUntil: "networkidle" });
  await page.locator("#a-first").fill("Lina"); await page.locator("#a-last").fill("Parcours");
  await page.locator("#a-email").fill(`parcours-${tag}-${Date.now()}@exemple.tn`); await page.locator("#a-pass").fill("motdepasse-solide");
  await page.getByRole("button", { name: "Créer mon compte" }).click();
  await page.locator("#a-code").fill("123456");
  await page.getByRole("button", { name: "Confirmer mon adresse" }).click();
  await page.waitForURL(/\/compte\/$/);
}

for (const [name, descriptor] of DEVICES) {
  test(`Appareil ${name} : ${PAGES.length + ACCOUNT_PAGES.length} pages`, async () => {
    const ctx = await browser.newContext({ ...descriptor });
    const page = await ctx.newPage();
    const errors = [], problems = [];
    page.on("pageerror", (e) => errors.push(`${page.url().replace(ORIGIN, "")} : ${e.message}`));
    const touch = !!descriptor.hasTouch;
    await page.goto(BASE + "/", { waitUntil: "networkidle" });
    await seedCart(page);
    const visit = async (path) => {
      await page.goto(BASE + path, { waitUntil: "networkidle" });
      await page.waitForTimeout(250);
      for (const p of [...await page.evaluate(audit, touch), ...await page.evaluate(textsOut)]) problems.push(`${path} : ${p}`);
    };
    for (const path of PAGES) await visit(path);
    await signUp(page, name.replace(/\W+/g, ""));
    for (const path of ACCOUNT_PAGES) await visit(path);
    await ctx.close();
    assert(errors.length === 0, `erreur(s) JavaScript : ${errors.slice(0, 3).join(" | ")}`);
    assert(problems.length === 0, `${problems.length} défaut(s) :\n       ${problems.slice(0, 8).join("\n       ")}`);
  });
}

// ───────────────────────── 3. Boutons ─────────────────────────
const SKIP = /déconnecter|supprimer|vider|réabonner/i;   // actions qui changent l'état du compte : couvertes par tests/e2e.mjs
function pressEverything(label, descriptor, paths, prepare) {
  test(`Boutons (${label}) : chaque bouton visible est pressé sans rien casser`, async () => {
    const ctx = await browser.newContext({ ...descriptor });
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(`${page.url().replace(ORIGIN, "")} : ${e.message}`));
    page.on("dialog", (d) => d.dismiss().catch(() => {}));
    await page.goto(BASE + "/", { waitUntil: "networkidle" });
    if (prepare) await prepare(page);
    let pressed = 0;
    for (const path of paths) {
      const open = async () => { await seedCart(page); await page.goto(BASE + path, { waitUntil: "networkidle" }); };
      await open();
      const count = Math.min(await page.locator("button:visible").count(), 45);
      for (let i = 0; i < count; i++) {
        const b = page.locator("button:visible").nth(i);
        if (!(await b.count())) break;
        const text = ((await b.getAttribute("aria-label").catch(() => null)) || (await b.innerText().catch(() => "")) || "").trim();
        if (SKIP.test(text) || (await b.isDisabled().catch(() => true))) continue;
        const before = errors.length;
        await b.click({ timeout: 1500 }).then(() => { pressed++; }).catch(() => {});   // masqué par un volet ouvert : sans objet
        await page.waitForTimeout(120);
        assert(errors.length === before, `le bouton « ${text.slice(0, 40)} » de ${path} provoque : ${errors[errors.length - 1]}`);
        assert(await page.locator("body").isVisible(), `page vide après « ${text} » sur ${path}`);
        await page.keyboard.press("Escape").catch(() => {});
        if (bare(new URL(page.url()).pathname) !== path.split("?")[0] || (i + 1) % 10 === 0) await open();
      }
    }
    await ctx.close();
    assert(pressed > paths.length * 3, `trop peu de boutons pressés (${pressed})`);
    return `${pressed} boutons`;
  });
}
const KEY_PAGES = ["/", "/chat/alimentation/croquettes/", `/p/${multi.slug}/`, "/panier/", "/commande/", "/connexion/", "/trouver-son-alimentation/", "/comparer/", "/infolettre/", "/suivi-commande/", "/faq/"];
pressEverything("ordinateur", { viewport: { width: 1366, height: 768 } }, KEY_PAGES);
pressEverything("iPhone", dev("iPhone 14", { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }), KEY_PAGES);
pressEverything("compte client", { viewport: { width: 1366, height: 768 } }, ["/compte/", "/compte/favoris/", "/compte/animaux/", "/compte/adresses/", "/compte/avis/", "/compte/alertes/", "/compte/notifications/", "/compte/profil/"], (page) => signUp(page, "boutons"));

// ───────────────────────── 4. Retour et suivant ─────────────────────────
for (const [label, descriptor] of [["ordinateur", { viewport: { width: 1366, height: 768 } }], ["iPhone", dev("iPhone 14", { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })]]) {
  test(`Retour (${label}) : accueil → rayon → fiche, puis précédent et suivant`, async () => {
    const ctx = await browser.newContext({ ...descriptor });
    const page = await ctx.newPage();
    await page.goto(BASE + "/", { waitUntil: "networkidle" });
    await page.locator("main a[href$='/chat/alimentation/croquettes/']").first().click();
    await page.waitForURL(/\/chat\/alimentation\/croquettes\/$/);
    const heading = await page.locator("h1").innerText();
    await page.locator("article a").first().click();
    await page.waitForURL(/\/p\//);
    const product = await page.locator("h1").innerText();
    await page.goBack(); await page.waitForURL(/\/chat\/alimentation\/croquettes\/$/);
    assert((await page.locator("h1").innerText()) === heading, "le rayon n'est pas revenu");
    await page.goBack(); await page.waitForURL(BASE + "/");
    assert((await page.locator("h1").count()) === 1, "l'accueil n'est pas revenu");
    await page.goForward(); await page.waitForURL(/\/chat\/alimentation\/croquettes\/$/);
    await page.goForward(); await page.waitForURL(/\/p\//);
    assert((await page.locator("h1").innerText()) === product, "la fiche n'est pas revenue");
    await ctx.close();
  });

  test(`Retour (${label}) : les filtres d'un rayon sont conservés au retour d'une fiche`, async () => {
    const ctx = await browser.newContext({ ...descriptor });
    const page = await ctx.newPage();
    await page.goto(BASE + "/chat/alimentation/croquettes/?brand=royal-canin&tri=prix-asc", { waitUntil: "networkidle" });
    const count = await page.locator("p[aria-live=polite]").innerText();
    const first = await page.locator("article h3, article h2").first().innerText();
    await page.locator("article a").first().click();
    await page.waitForURL(/\/p\//);
    await page.goBack();
    await page.waitForURL(/brand=royal-canin/);
    assert(page.url().includes("tri=prix-asc"), "le tri a disparu de l'adresse : " + page.url());
    await page.locator("article").first().waitFor();
    assert((await page.locator("p[aria-live=polite]").innerText()) === count, "le nombre de produits a changé au retour");
    assert((await page.locator("article h3, article h2").first().innerText()) === first, "l'ordre des produits a changé au retour");
    await ctx.close();
  });

  test(`Retour (${label}) : recherche → fiche → retour, la recherche est toujours là`, async () => {
    const ctx = await browser.newContext({ ...descriptor });
    const page = await ctx.newPage();
    await page.goto(BASE + "/recherche/?q=royal%20canin", { waitUntil: "networkidle" });
    await page.locator("article").first().waitFor();
    const n = await page.locator("article").count();
    await page.locator("article a").first().click();
    await page.waitForURL(/\/p\//);
    await page.goBack();
    await page.waitForURL(/\/recherche\/\?q=royal/);
    await page.locator("article").first().waitFor();
    assert((await page.locator("article").count()) === n, "les résultats ont changé au retour");
    await ctx.close();
  });

  test(`Retour (${label}) : panier → commande → retour, le panier et la saisie sont intacts`, async () => {
    const ctx = await browser.newContext({ ...descriptor });
    const page = await ctx.newPage();
    await page.goto(BASE + "/", { waitUntil: "networkidle" });
    await seedCart(page);
    await page.goto(BASE + "/panier/", { waitUntil: "networkidle" });
    await page.getByRole("link", { name: "Passer la commande" }).click();
    await page.waitForURL(/\/commande\/$/);
    await page.locator("#f-firstName").fill("Lina");
    await page.goBack(); await page.waitForURL(/\/panier\/$/);
    const cart = await page.evaluate(() => JSON.parse(localStorage.getItem("aura-cart")).state.lines);
    assert(cart.length === CART.length && cart.every((l, i) => l.qty === CART[i].qty), "le panier a changé au retour : " + JSON.stringify(cart));
    assert((await page.locator("main ul").first().locator("> li").count()) === CART.length, "les lignes du panier ne sont plus affichées");
    await page.goForward(); await page.waitForURL(/\/commande\/$/);
    await page.locator("#f-firstName").waitFor();
    await ctx.close();
  });
}

const total = jobs.length;
await Promise.all(Array.from({ length: Number(process.env.WORKERS || 3) }, async () => { while (jobs.length) await jobs.shift()(); }));
await browser.close();
console.log(results.join("\n"));
console.log(`\n${results.length - failures}/${total} contrôles du parcours réussis`);
process.exit(failures || results.filter(Boolean).length !== total ? 1 : 0);
