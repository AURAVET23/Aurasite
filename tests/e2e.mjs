// Tests de bout en bout sur le site exporté (mode démonstration) : node tests/e2e.mjs
// Prérequis : `npm run build` puis un serveur statique sur out/ (BASE, défaut http://localhost:4173).
import { createRequire } from "node:module";
import { existsSync, readFileSync } from "node:fs";
import { sameNames, textsOut } from "./cases.mjs";
const playwright = createRequire(import.meta.url)("playwright"), { devices } = playwright;
// MOTEUR=webkit (Safari, iPhone) ou firefox : les mêmes parcours dans un autre navigateur (.github/workflows/navigateurs.yml).
const ENGINE = process.env.MOTEUR || "chromium";

const BASE = (process.env.BASE || "http://localhost:4173").replace(/\/$/, "");
// Site servi dans un sous-dossier (BASE=http://localhost:4173/aurasite) : les liens lus dans la page le contiennent déjà.
const PREFIX = new URL(BASE).pathname.replace(/\/$/, "");
const bare = (href) => (PREFIX && href && href.startsWith(PREFIX) ? href.slice(PREFIX.length) || "/" : href);
const results = [], failed = [];
let failures = 0;
// ONLY="mot du titre" ne lance que les parcours dont le titre le contient (ceux qui ouvrent leur propre fenêtre).
const ONLY = process.env.ONLY;
// PART="35-52" ne lance que cette tranche : des tranches indépendantes peuvent tourner en même temps.
const [FROM, TO] = (process.env.PART || "1-9999").split("-").map(Number);
let rank = 0;
async function test(name, fn) {
  rank++;
  if ((ONLY && !name.includes(ONLY)) || rank < FROM || rank > TO) return;
  const start = Date.now(), took = () => `(${((Date.now() - start) / 1000).toFixed(1)} s)`;   // pour équilibrer les tranches de tests/e2e.sh
  try { await fn(); results.push(`  ok   ${name} ${took()}`); }
  catch (e) { failures++; failed.push(rank); results.push(`  FAIL ${name} ${took()}\n       ${String(e.message || e).split("\n").filter((l) => l.trim() && !/^Call log/.test(l)).slice(0, 2).join(" ")}`); }
}
const assert = (cond, msg) => { if (!cond) throw new Error(msg); };
// Noms complets des cartes : la marque, déjà écrite au-dessus du nom, n'y est lue que par les lecteurs d'écran.
const cardNames = async (titles) => (await titles.allTextContents()).map((n) => n.replace(/\u00a0/g, " ").trim());
const num = (s) => Number(String(s).replace(/[^\d,]/g, "").replace(",", "."));
// Les totaux sont recalculés par un devis (asynchrone) : on attend le résultat au lieu de lire tout de suite.
async function until(fn, msg, timeout = 6000) {
  const end = Date.now() + timeout; let last;
  while (Date.now() < end) { try { last = await fn(); if (last === true) return; } catch (e) { last = e.message; } await new Promise((r) => setTimeout(r, 100)); }
  throw new Error(typeof msg === "function" ? msg(last) : msg);
}

// Sans carte graphique (machine d'essai), Chrome ne dessine le relief du chat et du chien que si on le lui demande.
const browser = await playwright[ENGINE].launch(ENGINE === "chromium" ? { args: ["--enable-unsafe-swiftshader"] } : {});
if (ENGINE !== "chromium") {
  const open = browser.newContext.bind(browser);
  browser.newContext = async ({ isMobile, permissions, ...o } = {}) => {
    const ctx = await open(ENGINE === "webkit" ? { ...o, isMobile } : o);   // Firefox ne sait pas imiter un téléphone
    // Sans carte graphique, WebKit pour Linux redessine toutes les ombres à chaque image (5 images par seconde sur un rayon) ; Safari garde les zones déjà dessinées.
    if (ENGINE === "webkit") await ctx.addInitScript(() => { const s = new CSSStyleSheet(); s.replaceSync("*, ::before, ::after { box-shadow: none !important }"); document.adoptedStyleSheets = [...document.adoptedStyleSheets, s]; });
    // Le presse-papiers n'y est pas accessible aux essais : un faux le remplace.
    if (permissions) await ctx.addInitScript(() => { let t = ""; Object.defineProperty(navigator, "clipboard", { value: { writeText: async (s) => { t = s; }, readText: async () => t } }); });
    return ctx;
  };
}
const desktop = await browser.newContext({ viewport: { width: 1366, height: 850 } });
const page = await desktop.newPage();
if (ENGINE !== "chromium") {   // plus lents ici : le réseau se calme avant que React ait branché les boutons
  const proto = Object.getPrototypeOf(page), goto = proto.goto;
  proto.goto = async function (url, o) {
    const r = await goto.call(this, url, o);
    if (o?.waitUntil === "networkidle") await this.waitForFunction(() => [...document.querySelectorAll("button, input, form")].every((e) => Object.keys(e).some((k) => k.startsWith("__react"))), null, { timeout: 5000 }).catch(() => {});
    return r;
  };
}
const consoleErrors = [];
// Quitter une page coupe ses chargements en cours. Safari (« access control checks ») et Firefox (« Image corrupt or truncated ») le
// notent comme une erreur ; pour un fichier du site lui-même, ce n'en est pas une.
const leftPage = (text) => ENGINE !== "chromium" && text.includes(`/${new URL(BASE).host}/`) && /due to access control checks\.$|Image corrupt or truncated/.test(text);
page.on("pageerror", (e) => leftPage(e.message) || consoleErrors.push(`${page.url()} : ${e.message}`));
page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text()) && !leftPage(m.text())) consoleErrors.push(`${page.url()} : ${m.text()}`); });
const go = (p) => page.goto(BASE + p, { waitUntil: "networkidle" });
const served = (r) => r.status() === 200 || r.status() === 304;   // 304 : déjà en mémoire et inchangée
if (FROM > 1 || ONLY) await go("/");   // une tranche (ou un parcours seul) commence sur le site, comme la série entière

await test("Accueil : titre, H1 unique, sections clés", async () => {
  await go("/");
  assert((await page.title()).includes("AURA PET SHOP"), "titre absent");
  assert((await page.locator("h1").count()) === 1, "il faut exactement un H1");
  for (const t of ["Notre sélection", "Nutrition vétérinaire", "Pour votre chat", "Pour votre chien", "Les marques du catalogue"]) assert(await page.getByRole("heading", { name: t }).first().isVisible(), `section manquante : ${t}`);
  assert((await page.locator("article").count()) >= 20, "peu de cartes produit");
});

await test("Accueil : la clinique n'y est citée que pour le retrait et la mention de la gamme vétérinaire ; accroche et bandeaux", async () => {
  // Le menu et le pied de page gardent leur lien « La clinique ». Le contenu de l'accueil ne nomme la clinique que comme lieu
  // du retrait et dans la mention obligatoire, dite une fois, dans le bloc « Nutrition vétérinaire ».
  const MENTION = "Nutrition vétérinaire – sous l’accompagnement d’AURA Clinique Vétérinaire Hammamet.";
  const body = await page.locator("main").innerText();
  assert((await page.locator("header").innerText()).includes("Retrait gratuit à la clinique vétérinaire AURA"), "bandeau du haut : retrait à la clinique vétérinaire AURA");
  assert(body.includes("sur recommandation de votre vétérinaire"), "rappel « sur recommandation de votre vétérinaire » absent");
  assert(body.split(MENTION).length - 1 === 1, "accueil : la mention obligatoire doit figurer une fois, dans le bloc « Nutrition vétérinaire »");
  assert(body.split("Les aliments Royal Canin Veterinary et Virbac Veterinary HPM s'utilisent sur recommandation de votre vétérinaire.").length - 1 === 1 && !body.includes("Des aliments formulés"), "accueil : texte attendu dans les blocs « Nutrition vétérinaire »");
  assert(!/sous (la )?(supervision|expertise)/i.test(body), "formulation interdite présente");
  assert(body.includes("Retrait gratuit à la clinique vétérinaire AURA") && !/Retrait (gratuit )?à Hammamet/.test(body), "accueil : le retrait se fait « à la clinique vétérinaire AURA »");
  assert(!/clini/i.test(body.replace(/à la clinique vétérinaire AURA/g, "").split(MENTION).join("")), "accueil : la clinique n'est nommée que pour le retrait et la mention obligatoire");
  assert(body.includes("Commandez en quelques clics") && !body.includes("sans compte, et vous payez à la réception"), "accroche manuscrite attendue sous les boutons");
});

await test("Accueil : le grand titre est dans sa forme finale dès le début, même si les polices n'arrivent jamais", async () => {
  // Ses lettres sont dans la feuille de style (scripts/police_titre.py). Une lettre oubliée après un changement de texte se voit ici.
  const lines = async (blocked) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" }), p = await ctx.newPage(), out = {};
    try {
      if (blocked) await p.route("**/*.woff2", (r) => r.abort());
      await p.goto(BASE + "/", { waitUntil: "networkidle" });
      for (const width of [320, 360, 375, 390, 412, 430, 768, 1024, 1366, 1920]) {
        await p.setViewportSize({ width, height: 844 });
        await p.evaluate((w) => new Promise((ok) => (function wait() { requestAnimationFrame(innerWidth === w ? () => requestAnimationFrame(ok) : wait); })()), width);
        // La taille du titre suit la largeur de l'écran : on la lit une fois la fenêtre posée, quand deux lectures de suite sont égales.
        for (let k = 0, avant; k < 20 && (out[width] !== avant || !avant); k++) {
          await p.waitForTimeout(150); avant = out[width];
          out[width] = await p.evaluate(() => { const r = document.createRange(); r.selectNodeContents(document.querySelector("h1")); return [...r.getClientRects()].map((c) => `${Math.round(c.width)}×${Math.round(c.height)}`).join(" "); });
        }
      }
      return out;
    } finally { await ctx.close(); }
  };
  const [with_, without] = await Promise.all([lines(false), lines(true)]);
  for (const w of Object.keys(with_)) assert(with_[w] && with_[w] === without[w], `à ${w} px, le titre change : ${without[w]} puis ${with_[w]}`);
});

await test("Titres : presque tous les noms du catalogue gardent leur nombre de lignes quand la police arrive", async () => {
  // Liberation Sans a exactement les largeurs d'Arial, la police d'attente des iPhone, Mac et Windows ; elle vient avec le navigateur de test.
  const file = ["liberation", "liberation2"].map((d) => `/usr/share/fonts/truetype/${d}/LiberationSans-Regular.ttf`).find((f) => existsSync(f));
  assert(file, "police Liberation Sans absente de cette machine (paquet fonts-liberation)");
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" }), p = await ctx.newPage();
  try {
    await p.goto(BASE + "/p/royal-canin-mini-adult-croquettes-et-patee-pour-petit-chien/", { waitUntil: "networkidle" });
    const names = (await (await p.request.get(BASE + "/data/cards.json")).json()).map((c) => c.name);
    const { real, moved } = await p.evaluate(async ({ data, names }) => {
      const h = document.querySelector("h1"), [first, wait] = getComputedStyle(h).fontFamily.split(",").map((f) => f.trim().replace(/["']/g, ""));
      const rule = [...document.styleSheets].flatMap((s) => [...s.cssRules]).find((r) => r instanceof CSSFontFaceRule && r.style.getPropertyValue("font-family").replace(/["']/g, "") === wait);
      document.head.appendChild(document.createElement("style")).textContent = `@font-face{font-family:"essai";src:url(data:font/ttf;base64,${data});size-adjust:${rule?.style.getPropertyValue("size-adjust")}}`;
      await document.fonts.load('800 28px "essai"'); await document.fonts.ready;
      h.style.fontVariationSettings = `"opsz" ${parseFloat(getComputedStyle(h).fontSize)}, ${getComputedStyle(h).fontVariationSettings}`;   // réglage automatique partout, sauf dans WebKit pour Linux
      const height = (family) => { h.style.fontFamily = family; return names.map((n) => { h.textContent = n; return h.getBoundingClientRect().height; }); };
      const after = height(""), before = height('"essai"');
      return { real: [...document.fonts].some((f) => f.family.replace(/["']/g, "") === first && f.status === "loaded"), moved: names.filter((_, i) => Math.abs(after[i] - before[i]) > 5) };
    }, { data: readFileSync(file).toString("base64"), names });
    assert(real, "le titre d'une fiche n'utilise pas la police du site");
    assert(moved.length <= names.length * 0.06, `${moved.length} noms sur ${names.length} changent de nombre de lignes, par exemple « ${moved[0]} »`);
  } finally { await ctx.close(); }
});

await test("Bandeaux défilants : ils défilent, même en « animations réduites », et se mettent en pause", async () => {
  for (const reducedMotion of ["no-preference", "reduce"]) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion });
    const p = await ctx.newPage();
    try {
      await p.goto(BASE + "/", { waitUntil: "networkidle" });
      const xs = () => p.locator(".marquee > ul:first-of-type").evaluateAll((l) => l.map((u) => u.getBoundingClientRect().x));
      const a = await xs(); await p.waitForTimeout(1200); const b = await xs();
      assert(a.length === 2, "deux bandeaux attendus sur l'accueil");
      for (let i = 0; i < a.length; i++) assert(a[i] - b[i] > 15, `bandeau ${i + 1} immobile (${reducedMotion}) : ${a[i]} → ${b[i]}`);
      // Pause accessible au clavier : le bouton n'apparaît qu'au focus, et arrête tous les bandeaux.
      const pause = p.getByRole("button", { name: "Mettre le défilement en pause" });
      await pause.focus(); await p.keyboard.press("Enter");
      await p.getByRole("button", { name: "Relancer le défilement" }).waitFor();
      await until(() => p.locator(".marquee > ul").evaluateAll((l) => l.every((u) => u.getAnimations().every((a) => a.playState === "paused" && !a.pending))), "la pause n'arrête pas tous les bandeaux");
      // Le temps de chaque bandeau, et non sa place : celui du bas peut encore changer de largeur quand ses logos arrivent.
      const times = () => p.locator(".marquee > ul").evaluateAll((l) => l.map((u) => u.getAnimations()[0].currentTime));
      const c = await times(); await p.waitForTimeout(600); const d = await times();
      for (let i = 0; i < c.length; i++) assert(c[i] === d[i], `bandeau ${i + 1} : la pause ne l'arrête pas`);
    } finally { await ctx.close(); }
  }
});

await test("Liens internes de l'accueil : aucun lien cassé", async () => {
  const hrefs = [...new Set(await page.locator("a[href^='/']").evaluateAll((as) => as.map((a) => a.getAttribute("href").split("?")[0])))];
  const bad = [];
  assert(hrefs.every((h) => !PREFIX || h.startsWith(PREFIX)), "lien hors du sous-dossier du site : " + hrefs.find((h) => !h.startsWith(PREFIX)));
  for (const h of hrefs.map(bare)) { const r = await page.request.get(BASE + h); if (r.status() !== 200) bad.push(`${h} -> ${r.status()}`); }
  assert(hrefs.length > 60, `seulement ${hrefs.length} liens`);
  assert(bad.length === 0, "liens cassés : " + bad.slice(0, 5).join(", "));
});

await test("Recherche : suggestions tolérantes aux fautes (« croquete chat »)", async () => {
  await go("/");
  const input = page.getByRole("combobox").first();
  await input.fill("croquete chat");
  await page.waitForSelector("[role=option]", { timeout: 8000 });
  assert((await page.locator("[role=option]").count()) >= 3, "pas assez de suggestions");
  // Aux flèches du clavier, la proposition choisie est annoncée par les lecteurs d'écran.
  await input.press("ArrowDown"); await input.press("ArrowDown");
  assert(await input.evaluate((e) => { const o = document.querySelectorAll("[role=option]")[1]; return !!o.id && e.getAttribute("aria-activedescendant") === o.id && o.getAttribute("aria-selected") === "true"; }), "la proposition choisie au clavier n'est pas annoncée");
  await input.press("ArrowUp"); await input.press("ArrowUp");
  await input.press("Enter");
  await page.waitForURL(/\/recherche\/\?q=/);
  await page.waitForSelector("article");
  assert((await page.locator("article").count()) >= 6, "résultats insuffisants");
});

await test("Gamme vétérinaire : confirmation obligatoire avant l'ajout au panier", async () => {
  await go("/nutrition-veterinaire/");
  const href = bare(await page.locator("article a").first().getAttribute("href"));
  await go(href);
  const radios = page.locator("[role=radio]");
  if (await radios.count()) await radios.first().click();
  await page.getByRole("button", { name: /Ajouter au panier/ }).first().click();
  await page.getByText("Cochez cette confirmation").waitFor();
  await page.getByText("Avant d'ajouter au panier : cochez la confirmation du vétérinaire.").waitFor();
  assert((await page.getByRole("dialog", { name: "Votre panier" }).count()) === 0, "le panier ne doit pas s'ouvrir sans confirmation");
  await page.getByLabel(/recommandé pour mon animal par un vétérinaire/).check();
  await page.getByRole("button", { name: /Ajouter au panier/ }).first().click();
  await page.getByRole("dialog", { name: "Votre panier" }).waitFor();
  await page.evaluate(() => localStorage.removeItem("aura-cart"));
});

await test("Prix affichés identiques à la base (aucun arrondi)", async () => {
  const variants = await (await page.request.get(BASE + "/data/variants.json")).json();
  assert(variants["AURA-0148-01"] && Object.values(variants).some((v) => v.p % 5 !== 0), "des prix comme 119,999 DT doivent être conservés tels quels");
});

await test("Variantes couleur × taille : choix à deux niveaux et photo de la variante", async () => {
  await go("/p/felican-premium-uni-harnais-pour-chien/");
  const colors = page.getByRole("radiogroup", { name: "Couleur" }).getByRole("radio");
  const sizes = page.getByRole("radiogroup", { name: "Taille ou modèle" }).getByRole("radio");
  assert((await colors.count()) >= 5 && (await sizes.count()) >= 4, "pastilles de couleur et tailles attendues");
  await page.getByRole("radio", { name: "Rouge" }).click();
  await sizes.filter({ hasText: "2 cm" }).first().click();
  const main = page.locator("img[fetchpriority=high]");
  const red = await main.getAttribute("src");
  await page.getByRole("radio", { name: "Bleu" }).click();
  const blue = await main.getAttribute("src");
  assert(red !== blue && /rouge/.test(red) && /bleu/.test(blue), `la photo doit suivre la couleur (${red} / ${blue})`);
  await page.getByRole("button", { name: /Ajouter au panier/ }).first().click();
  const drawer = page.getByRole("dialog", { name: "Votre panier" });
  await drawer.waitFor();
  // Le détail des lignes arrive avec l'index du catalogue : on attend son affichage, comme un client sur une connexion lente.
  try { await until(async () => /bleu 2\s?cm/i.test(await drawer.innerText()), "la variante Bleu 2 cm doit être dans le panier", 15000); }
  finally { await page.evaluate(() => localStorage.removeItem("aura-cart")); }
});

await test("Recherche par code EAN", async () => {
  await go("/recherche/?q=4048422108764");
  await page.waitForSelector("article");
  assert((await page.locator("article").count()) === 1, "l'EAN doit donner exactement un produit");
});

await test("Recherche sans résultat : message utile", async () => {
  await go("/recherche/?q=zzzzqqqq");
  await page.getByText("Aucun produit trouvé").waitFor();
});

await test("Recherche : une autre recherche depuis les résultats, le retour arrière, un catalogue qui ne se charge pas", async () => {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 850 } }); const p = await ctx.newPage();
  const errors = []; p.on("pageerror", (e) => errors.push(e.message));
  const title = (q) => p.getByRole("heading", { level: 1, name: `Résultats pour « ${q} »` }).waitFor({ timeout: 8000 });
  try {
    await p.goto(BASE + "/recherche/?q=yorkshire", { waitUntil: "networkidle" });
    await title("yorkshire"); await p.locator("main article").first().waitFor();
    await p.getByRole("combobox").first().fill("zzzzqqqq"); await p.getByRole("combobox").first().press("Enter");
    await title("zzzzqqqq"); await p.getByText("Aucun produit trouvé").waitFor();
    await p.goBack();
    await title("yorkshire"); await p.locator("main article").first().waitFor();
    // Catalogue injoignable : la page le dit au lieu d'annoncer « Aucun produit trouvé », et reprend dès qu'il répond.
    await p.route("**/data/cards.json", (r) => r.abort());
    await p.goto(BASE + "/recherche/?q=yorkshire");
    const notice = p.getByRole("alert").filter({ hasText: "Connexion instable" });
    await notice.waitFor({ timeout: 10000 });
    assert(!(await p.getByText("Aucun produit trouvé").count()), "un catalogue non chargé passe pour une recherche sans résultat");
    await p.unroute("**/data/cards.json");
    await notice.getByRole("link", { name: "Réessayer" }).click();
    await p.locator("main article").first().waitFor({ timeout: 10000 });
    assert(!errors.length, "erreur dans la page : " + errors[0]);
  } finally { await ctx.close(); }
});

await test("Catégorie : filtre marque + tri prix croissant", async () => {
  await go("/chien/alimentation/croquettes/");
  const count = async () => num(await page.locator("p[aria-live=polite]").innerText());
  const before = await count();
  await page.locator("aside label", { hasText: "Royal Canin" }).first().click();
  await page.waitForTimeout(200);
  const after = await count();
  assert(after > 0 && after < before, `filtre sans effet (${before} -> ${after})`);
  assert(page.url().includes("brand=royal-canin"), "filtre absent de l'URL");
  await page.getByLabel("Trier les produits").selectOption("prix-asc");
  await page.waitForTimeout(200);
  const prices = await page.locator("article .font-display.font-extrabold").evaluateAll((els) => els.map((e) => Number(e.textContent.replace(/[^\d,]/g, "").replace(",", "."))));
  assert(prices.length >= 2 && prices.every((p, i) => i === 0 || prices[i - 1] <= p), "tri par prix incorrect : " + prices.slice(0, 6).join(" "));
  await page.getByRole("button", { name: "Tout effacer" }).click();
  assert((await count()) === before, "la remise à zéro ne restaure pas la liste");
});

let productUrl = "";
await test("Fiche produit : variante obligatoire, prix mis à jour, ajout au panier", async () => {
  await go("/chat/alimentation/croquettes/");
  productUrl = bare(await page.locator("article", { hasText: "choix disponibles" }).first().locator("a").first().getAttribute("href"));
  await go(productUrl);
  assert((await page.locator("h1").count()) === 1, "H1 unique attendu");
  await page.getByRole("button", { name: /Ajouter au panier/ }).first().click();
  await page.getByText(/avant d'ajouter au panier/).waitFor();
  const radios = page.locator("[role=radio]");
  const n = await radios.count();
  assert(n >= 2, "variantes absentes");
  await radios.nth(n - 1).click();
  const label = await radios.nth(n - 1).locator("span.font-semibold").innerText();
  const priceText = await radios.nth(n - 1).locator("span.tabular-nums").innerText();
  const shown = num(await page.locator("h1 + div .font-display.font-extrabold").first().innerText());
  assert(Math.abs(shown - num(priceText.split("·")[0])) < 0.001, `prix affiché ${shown} ≠ prix variante ${priceText}`);
  await page.getByRole("button", { name: /Ajouter au panier/ }).first().click();
  const drawer = page.getByRole("dialog", { name: "Votre panier" });
  await drawer.waitFor();
  await until(async () => (await drawer.innerText()).includes(label), "la variante choisie n'est pas dans le panier", 15000);
});

await test("Fiche produit : données structurées Product valides", async () => {
  await go(productUrl);
  const blocks = await page.locator('script[type="application/ld+json"]').allInnerTexts();
  const product = blocks.map((b) => JSON.parse(b)).find((j) => j["@type"] === "Product");
  assert(product && product.offers.length >= 2, "JSON-LD Product absent");
  assert(product.offers.every((o) => o.priceCurrency === "TND" && Number(o.price) > 0), "offres invalides");
  assert(await page.locator('link[rel="canonical"]').count() === 1, "canonical absent");
  const icon = await page.locator('link[rel="icon"]').first().getAttribute("href", { timeout: 2000 }).catch(() => null);
  assert(icon && (await page.request.get(new URL(icon, page.url()).href)).ok(), "icône de l'onglet absente ou introuvable");
  assert((await page.locator('meta[name="description"]').getAttribute("content")).length > 50, "meta description trop courte");
});

await test("Panier : quantité, total recalculé, suppression", async () => {
  await go("/panier/");
  await page.locator("main li").first().waitFor();
  const total = async () => num(await page.locator("aside .font-display.font-extrabold").last().innerText());
  const t1 = await total();
  await page.getByRole("button", { name: "Augmenter la quantité" }).first().click();
  await until(async () => Math.abs((await total()) - 2 * t1) < 0.001, `total attendu ${2 * t1} après avoir doublé la quantité`);
  await page.getByRole("button", { name: "Diminuer la quantité" }).first().click();
  await until(async () => Math.abs((await total()) - t1) < 0.001, "le total ne revient pas à sa valeur");
});

await test("Commande : erreurs de validation claires", async () => {
  await go("/commande/");
  await page.getByRole("button", { name: "Confirmer ma commande" }).click();
  for (const t of ["Indiquez votre prénom.", "Indiquez un numéro tunisien", "Choisissez votre gouvernorat.", "Acceptez les conditions générales"]) await page.getByText(t).first().waitFor({ timeout: 3000 });
  await page.locator("#f-phone").fill("123");
  await page.getByRole("button", { name: "Confirmer ma commande" }).click();
  await page.getByText("Indiquez un numéro tunisien").first().waitFor();
});

let orderNumber = "";
await test("Commande invitée en livraison : confirmation avec numéro", async () => {
  await go("/commande/");
  await page.locator("#f-firstName").fill("Test");
  await page.locator("#f-lastName").fill("Automatique");
  await page.locator("#f-phone").fill("+216 20 123 456");
  await page.locator("#f-governorate").selectOption("Nabeul");
  await page.locator("#f-city").fill("Hammamet");
  await page.locator("#f-address").fill("12 rue des Jasmins, près de la pharmacie");
  await page.locator("#f-terms").check();
  await page.getByRole("button", { name: "Confirmer ma commande" }).click();
  await page.waitForURL(/\/commande\/confirmation\//);
  await page.getByText("Numéro de commande").waitFor({ timeout: 15000 });
  const text = await page.locator("main").innerText();
  orderNumber = text.match(/TEST-\d{6}-\d{4}/)?.[0] ?? "";
  assert(orderNumber, "numéro de commande absent");
  assert(text.includes("20 123 456"), "téléphone normalisé absent");
  assert(text.includes("Commande de test"), "la mention commande de test doit apparaître en démonstration");
});

await test("Panier vidé après commande", async () => {
  await go("/panier/");
  await page.getByText("Votre panier est vide").waitFor();
});

await test("Suivi de commande : numéro + téléphone", async () => {
  await go("/suivi-commande/");
  await page.locator("#t-number").fill(orderNumber);
  await page.locator("#t-phone").fill("20123456");
  await page.getByRole("button", { name: "Voir ma commande" }).click();
  await page.getByRole("heading", { name: `Commande ${orderNumber}` }).waitFor();
  await page.locator("#t-phone").fill("99999999");
  await page.getByRole("button", { name: "Voir ma commande" }).click();
  await page.getByText("Aucune commande ne correspond").waitFor();
});

await test("Frais de livraison : grille au poids, petit colis sans poids à 9 DT, volumineux « à confirmer », retrait gratuit", async () => {
  // article léger au poids connu
  await page.evaluate(() => localStorage.setItem("aura-cart", JSON.stringify({ state: { lines: [] }, version: 0 })));
  const variants = await (await page.request.get(BASE + "/data/variants.json")).json();
  const light = Object.entries(variants).find(([, v]) => v.w && v.w <= 1000)[0];
  const heavy = Object.entries(variants).find(([, v]) => v.w && v.w >= 10000)[0];
  const unknown = Object.entries(variants).find(([, v]) => v.w == null && !v.st)[0];
  const ordinary = Object.entries(variants).find(([, v]) => v.w == null && v.st)[0];
  const setCart = async (lines) => { await page.evaluate((l) => localStorage.setItem("aura-cart", JSON.stringify({ state: { lines: l }, version: 0 })), lines); await go("/commande/"); await page.locator("aside dl").waitFor(); };
  const aside = async () => page.locator("aside").innerText();
  await setCart([{ sku: light, qty: 1 }]);
  await until(async () => (await page.locator("aside dl").innerText()).includes("9,000 DT"), "9 DT attendus pour un colis léger");
  const sub = variants[light].p / 1000;
  await until(async () => Math.abs(num(await page.locator("aside .font-display.font-extrabold").last().innerText()) - (sub + 9)) < 0.001, "total = sous-total + 9 DT attendu");
  await page.getByText("Retrait à la clinique vétérinaire AURA").first().click();
  await until(async () => (await page.locator("aside dl").innerText()).includes("Gratuit"), "retrait gratuit attendu");
  await until(async () => Math.abs(num(await page.locator("aside .font-display.font-extrabold").last().innerText()) - sub) < 0.001, "en retrait, total = sous-total attendu");
  await page.getByText("Livraison à domicile").first().click();   // la saisie est gardée d'une page à l'autre
  // Au-dessus de 5 kg, la grille continue : 10,700 DT jusqu'à 20 kg, 16,050 DT jusqu'à 50 kg, puis à confirmer.
  const kg = variants[heavy].w / 1000;
  await setCart([{ sku: heavy, qty: 1 }]);
  await until(async () => (await page.locator("aside dl").innerText()).includes(kg <= 20 ? "10,700 DT" : "16,050 DT"), `colis de ${kg} kg : tarif de la grille attendu`);
  await setCart([{ sku: heavy, qty: Math.ceil(51 / kg) }]);
  await until(async () => (await aside()).includes("À confirmer") && (await aside()).includes("plus de 50 kg"), "plus de 50 kg : frais à confirmer attendus");
  // Article sans poids d'un rayon « petit colis ordinaire » : 9 DT, et le total le compte.
  await setCart([{ sku: ordinary, qty: 1 }]);
  await until(async () => (await page.locator("aside dl").innerText()).includes("9,000 DT"), "petit colis sans poids : 9 DT attendus");
  await until(async () => Math.abs(num(await page.locator("aside .font-display.font-extrabold").last().innerText()) - (variants[ordinary].p / 1000 + 9)) < 0.001, "petit colis : total = sous-total + 9 DT attendu");
  // Article volumineux ou non classé, sans poids : à confirmer, comme avant.
  await setCart([{ sku: unknown, qty: 1 }]);
  await until(async () => (await aside()).includes("À confirmer") && (await aside()).includes("volumineux"), "article volumineux : frais à confirmer attendus");
  await setCart([{ sku: ordinary, qty: 1 }, { sku: unknown, qty: 1 }]);
  await until(async () => (await aside()).includes("À confirmer"), "un article volumineux dans le panier : tout est à confirmer");
  // La grille écrite sur le site est celle de la base.
  const conf = readFileSync(new URL("../src/lib/config.ts", import.meta.url), "utf8"), mig = readFileSync(new URL("../supabase/migrations/20261229100000_livraison.sql", import.meta.url), "utf8");
  for (const [g, m] of [[20000, 10700], [50000, 16050]]) assert(conf.includes(`{ maxGrams: ${g}, millimes: ${m} }`) && new RegExp(`${g}, 0, ${m}, true`).test(mig), `la tranche ${g} g à ${m} millimes doit être la même sur le site et dans la base`);
});

await test("Favoris : ajout depuis une carte, retrouvé sur /favoris/", async () => {
  await go("/chien/jouets/");
  const card = page.locator("article").first();
  const [name] = await cardNames(card.locator("h3"));
  await card.getByRole("button", { name: /aux favoris/ }).click();
  await go("/favoris/");
  await page.locator("article").first().waitFor();
  assert((await cardNames(page.locator("main article h3"))).includes(name), "favori absent");
});

const email = `test-${Date.now()}@exemple.tn`;
await test("Compte : accès protégé, inscription, tableau de bord", async () => {
  await go("/compte/");
  await page.waitForURL(/\/connexion\//);
  await page.getByRole("tab", { name: "Créer un compte" }).click();
  await page.locator("#a-first").fill("Amira");
  await page.locator("#a-last").fill("Test");
  await page.locator("#a-email").fill(email);
  await page.locator("#a-pass").fill("court");
  await page.getByRole("button", { name: "Créer mon compte" }).click();
  await page.getByText("au moins 8 caractères").waitFor();
  await page.locator("#a-pass").fill("motdepasse-solide");
  await page.getByRole("button", { name: "Créer mon compte" }).click();
  // Vérification de l'adresse : le compte ne s'ouvre qu'avec le code reçu par e-mail.
  await page.getByRole("heading", { name: "Vérifiez votre adresse e-mail" }).waitFor();
  assert((await page.locator("main").innerText()).includes(email), "l'adresse à vérifier n'est pas rappelée");
  assert(!(await page.url()).endsWith("/compte/"), "le compte ne doit pas s'ouvrir avant la vérification");
  await page.getByRole("button", { name: "Confirmer mon adresse" }).click();
  await page.getByText("Saisissez le code à chiffres reçu par e-mail.").waitFor();
  await page.locator("#a-code").fill("000000");
  await page.getByRole("button", { name: "Confirmer mon adresse" }).click();
  await page.getByText("Ce code est incorrect ou a expiré").waitFor();
  assert(await page.getByRole("button", { name: /Renvoyer le code dans \d+ s/ }).isDisabled(), "le renvoi doit être temporisé juste après l'envoi");
  await page.locator("#a-code").fill("123 456");
  await page.getByRole("button", { name: "Confirmer mon adresse" }).click();
  await page.waitForURL(/\/compte\/$/);
  await page.getByText("Bonjour Amira").waitFor();
});

await test("Vérification de l'adresse : un compte non confirmé ne peut pas se connecter, la connexion renvoie un code", async () => {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 850 } });
  const p = await ctx.newPage();
  const mail = `non-confirme-${Date.now()}@exemple.tn`;
  await p.goto(BASE + "/connexion/?mode=inscription", { waitUntil: "networkidle" });
  await p.locator("#a-first").fill("Sami"); await p.locator("#a-last").fill("Test"); await p.locator("#a-email").fill(mail); await p.locator("#a-pass").fill("motdepasse-solide");
  await p.getByRole("button", { name: "Créer mon compte" }).click();
  await p.getByRole("heading", { name: "Vérifiez votre adresse e-mail" }).waitFor();
  // Il ferme la page sans saisir le code, puis revient se connecter.
  await p.goto(BASE + "/connexion/", { waitUntil: "networkidle" });
  await p.locator("#a-email").fill(mail); await p.locator("#a-pass").fill("motdepasse-solide");
  await p.getByRole("button", { name: "Me connecter" }).click();
  await p.getByRole("heading", { name: "Vérifiez votre adresse e-mail" }).waitFor();
  await p.getByText("n'est pas encore confirmée").waitFor();
  await p.getByRole("button", { name: "Modifier mon adresse" }).click();
  await p.getByRole("heading", { name: "Créer mon compte" }).waitFor();
  // Lien de confirmation expiré : message clair sur la page de connexion.
  await p.goto(BASE + "/compte/#error=access_denied&error_code=otp_expired", { waitUntil: "networkidle" });
  await p.waitForURL(/\/connexion\/\?mode=lien-expire/);
  await p.getByText("Ce lien a expiré ou a déjà été utilisé").waitFor();
  await ctx.close();
});

await test("Compte : fiche animal (création, affichage, lien rayon)", async () => {
  await go("/compte/animaux/");
  await page.getByRole("button", { name: "Ajouter un animal" }).click();
  await page.locator("#p-name").fill("Mimi");
  await page.locator("#p-weight").fill("3.8");
  await page.getByRole("button", { name: "Oui", exact: true }).click();
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await page.getByRole("heading", { name: "Mimi" }).waitFor();
  assert(await page.getByRole("link", { name: "Alimentation pour chat stérilisé" }).isVisible(), "lien rayon adapté absent");
});

await test("Compte : adresse enregistrée puis pré-remplie à la commande", async () => {
  await go("/compte/adresses/");
  await page.getByRole("button", { name: "Ajouter une adresse" }).click();
  await page.locator("#ad-phone").fill("22 333 444");
  await page.locator("#ad-gov").selectOption("Sousse");
  await page.locator("#ad-city").fill("Sousse Ville");
  await page.locator("#ad-street").fill("5 avenue Habib Bourguiba");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await page.getByText("5 avenue Habib Bourguiba").waitFor();
  const variants = await (await page.request.get(BASE + "/data/variants.json")).json();
  await page.evaluate((sku) => localStorage.setItem("aura-cart", JSON.stringify({ state: { lines: [{ sku, qty: 2 }] }, version: 0 })), Object.keys(variants)[5]);
  await go("/commande/");
  await page.waitForFunction(() => document.querySelector("#f-city")?.value === "Sousse Ville", null, { timeout: 5000 });
  assert((await page.locator("#f-governorate").inputValue()) === "Sousse", "gouvernorat non pré-rempli");
  assert((await page.locator("#f-firstName").inputValue()) === "Amira", "prénom non pré-rempli");
  await page.locator("#f-phone").fill("22333444");
  await page.locator("#f-terms").check();
  await page.getByRole("button", { name: "Confirmer ma commande" }).click();
  await page.waitForURL(/\/commande\/confirmation\//);
});

await test("Compte : commande visible, notification reçue, déconnexion", async () => {
  await go("/compte/commandes/");
  await page.getByRole("heading", { name: /Commande TEST-/ }).first().waitFor();
  // Commander à nouveau : les articles reviennent dans le panier, sans doublon si l'on clique deux fois.
  await page.evaluate(() => localStorage.setItem("aura-cart", JSON.stringify({ state: { lines: [] }, version: 0 })));
  await go("/compte/commandes/");
  await page.getByRole("button", { name: "Commander à nouveau" }).first().click();
  await page.waitForURL(/\/panier\/$/);
  await page.locator("main li").first().waitFor();
  const firstCount = await page.locator("main ul").first().locator("> li").count();
  await go("/compte/commandes/");
  await page.getByRole("button", { name: "Commander à nouveau" }).first().click();
  await page.waitForURL(/\/panier\/$/);
  await page.locator("main li").first().waitFor();
  assert((await page.locator("main ul").first().locator("> li").count()) === firstCount, "commander deux fois ne doit pas doubler les lignes");
  // Suggestions personnalisées : Mimi (chat adulte) est enregistrée dans le compte.
  await go("/");
  await page.getByRole("heading", { name: "Pour Mimi" }).waitFor({ timeout: 15000 });
  const forMimi = page.getByRole("region", { name: "Suggestions pour Mimi" });
  assert((await forMimi.locator("article").count()) >= 3, "suggestions pour Mimi absentes");
  await go("/compte/notifications/");
  await page.getByText(/Commande TEST-.* reçue/).first().waitFor();
  await page.getByRole("button", { name: "Me déconnecter" }).click();
  await page.waitForURL(BASE + "/");
  await go("/compte/");
  await page.waitForURL(/\/connexion\//);
});

await test("Connexion : mauvais mot de passe refusé, bon mot de passe accepté", async () => {
  await go("/connexion/");
  await page.locator("#a-email").fill(email);
  await page.locator("#a-pass").fill("mauvais-mot-de-passe");
  await page.getByRole("button", { name: "Me connecter" }).click();
  await page.getByText("E-mail ou mot de passe incorrect.").waitFor();
  await page.locator("#a-pass").fill("motdepasse-solide");
  await page.getByRole("button", { name: "Me connecter" }).click();
  await page.waitForURL(/\/compte\/$/);
});

await test("Nouveau mot de passe : changement puis reconnexion avec le nouveau", async () => {
  await go("/connexion/?mode=nouveau-mot-de-passe#type=recovery");   // arrivée par le lien reçu par e-mail
  await page.getByRole("heading", { name: "Nouveau mot de passe" }).waitFor();
  await page.locator("#a-pass").fill("nouveau-motdepasse-2");
  await page.getByRole("button", { name: "Enregistrer le mot de passe" }).click();
  await page.waitForURL(/\/compte\/$/);
  await page.getByRole("button", { name: "Me déconnecter" }).click();
  await page.waitForURL(BASE + "/");
  await go("/connexion/");
  await page.locator("#a-email").fill(email);
  await page.locator("#a-pass").fill("motdepasse-solide");
  await page.getByRole("button", { name: "Me connecter" }).click();
  await page.getByText("E-mail ou mot de passe incorrect.").waitFor();
  await page.locator("#a-pass").fill("nouveau-motdepasse-2");
  await page.getByRole("button", { name: "Me connecter" }).click();
  await page.waitForURL(/\/compte\/$/);
});

await test("Espace client : toutes les rubriques s'ouvrent depuis le menu, avec un état vide qui explique quoi faire", async () => {
  await go("/compte/");
  const nav = page.getByRole("navigation", { name: "Mon compte" });
  const labels = await nav.getByRole("link").allInnerTexts();
  for (const l of ["Tableau de bord", "Mes commandes", "Mes favoris", "Mes animaux", "Mes adresses", "Mes avis", "Mes alertes", "Notifications", "Mon profil", "Sécurité"]) assert(labels.some((x) => x.trim().startsWith(l)), `rubrique absente du menu : ${l}`);
  for (const [label, url, h1, text] of [
    ["Mes avis", /\/compte\/avis\/$/, "Mes avis", "Aucun avis pour le moment"],
    ["Mes alertes", /\/compte\/alertes\/$/, "Mes alertes", "Aucune alerte en cours"],
    ["Sécurité", /\/compte\/securite\/$/, "Sécurité", "Changer mon mot de passe"],
    ["Mes favoris", /\/compte\/favoris\/$/, "Mes favoris", null],
  ]) {
    await nav.getByRole("link", { name: label }).click();
    await page.waitForURL(url);
    await page.getByRole("heading", { level: 1, name: h1 }).waitFor();
    if (text) await page.getByText(text).first().waitFor();
    assert((await nav.locator('[aria-current="page"]').innerText()).trim().startsWith(label), `la rubrique ouverte n'est pas repérée dans le menu : ${label}`);
  }
  // Les favoris du compte sont ceux du cœur : le produit ajouté plus haut s'y retrouve, et le cœur l'en retire.
  const cards = page.locator("main article");
  await until(async () => (await cards.count()) >= 1, "le favori ajouté depuis une carte n'apparaît pas dans le compte");
  const before = await cards.count();
  await cards.first().getByRole("button", { name: /^Retirer .* des favoris$/ }).click();
  await until(async () => (await cards.count()) === before - 1, "le cœur ne retire pas le produit des favoris du compte");
});

await test("Mes alertes : la demande « Me prévenir » s'y retrouve, se retire, et une alerte honorée renvoie vers le produit", async () => {
  const variants = await (await fetch(BASE + "/data/variants.json")).json();
  const withPhoto = Object.entries(variants).filter(([, v]) => v.i);
  const [skuA, a] = withPhoto[0];
  const [skuB, b] = withPhoto.find(([, v]) => v.s !== a.s);   // deux produits différents
  // Aucun produit du catalogue de démonstration n'est indisponible : les deux demandes sont déposées telles que le bouton les enregistre.
  await page.evaluate(([skuA, a, skuB, b]) => {
    const db = JSON.parse(localStorage.getItem("aura-demo"));
    (db.alerts ??= {})[db.session] = [
      { id: "al-1", sku: skuA, productName: a.n, label: a.l, slug: a.s, image: a.i, createdAt: "2026-12-01T10:00:00Z", notifiedAt: null },
      { id: "al-2", sku: skuB, productName: b.n, label: b.l, slug: b.s, image: b.i, createdAt: "2026-11-20T10:00:00Z", notifiedAt: "2026-11-28T09:00:00Z" }];
    localStorage.setItem("aura-demo", JSON.stringify(db));
  }, [skuA, a, skuB, b]);
  await go("/compte/alertes/");
  const waiting = page.getByRole("region", { name: "En attente du retour" });
  await waiting.getByText(a.n).waitFor();
  assert(await waiting.getByText("Demandée le 1 décembre 2026").isVisible(), "date de la demande absente");
  const back = page.getByRole("region", { name: "De retour en boutique" });
  assert(await back.getByText("nous vous avons prévenu le 28 novembre 2026").isVisible(), "date de l'alerte honorée absente");
  assert(bare(await back.getByRole("link", { name: "Voir le produit" }).getAttribute("href")) === `/p/${b.s}/`, "l'alerte honorée ne mène pas au produit");
  await waiting.getByRole("button", { name: /Ne plus me prévenir pour/ }).click();
  await until(async () => (await page.getByRole("region", { name: "En attente du retour" }).count()) === 0, "l'alerte retirée reste affichée");
  await page.reload({ waitUntil: "networkidle" });
  await back.getByText(b.n).waitFor();
  assert((await page.getByText(a.n).count()) === 0, "l'alerte retirée revient après rechargement");
});

await test("Sécurité : mot de passe actuel exigé, changement effectif, demande de suppression avec confirmation, déconnexion de tous les appareils", async () => {
  await go("/compte/securite/");
  await page.locator("#se-current").fill("pas-le-bon");
  await page.locator("#se-next").fill("court");
  await page.getByRole("button", { name: "Changer le mot de passe" }).click();
  assert(await page.locator("#se-next").evaluate((el) => !el.checkValidity()), "un mot de passe de 5 caractères est accepté");
  await page.locator("#se-next").fill("troisieme-motdepasse-3");
  await page.getByRole("button", { name: "Changer le mot de passe" }).click();
  await page.getByText("Le mot de passe actuel est incorrect.").waitFor();
  await page.locator("#se-current").fill("nouveau-motdepasse-2");
  await page.getByRole("button", { name: "Afficher les mots de passe" }).click();
  assert((await page.locator("#se-next").getAttribute("type")) === "text", "« Afficher » ne montre pas le mot de passe");
  await page.getByRole("button", { name: "Changer le mot de passe" }).click();
  await page.getByText("Mot de passe changé.").waitFor();
  assert((await page.locator("#se-current").inputValue()) === "", "les champs ne sont pas vidés après le changement");

  // Suppression du compte : une demande, jamais un effacement en un clic.
  await page.getByRole("button", { name: "Demander la suppression" }).click();
  await page.getByRole("button", { name: "Non, garder mon compte" }).click();
  await page.getByRole("button", { name: "Demander la suppression" }).click();
  await page.getByRole("button", { name: "Oui, envoyer la demande" }).click();
  await page.getByText(/Demande envoyée\. L'équipe vous répond à/).waitFor();
  await go("/compte/");
  await page.getByRole("heading", { level: 1, name: "Tableau de bord" }).waitFor();   // le compte est toujours là

  await go("/compte/securite/");
  await page.getByRole("button", { name: "Me déconnecter partout" }).click();
  await page.waitForURL(/\/connexion\/$/);
  await page.locator("#a-email").fill(email);
  await page.locator("#a-pass").fill("nouveau-motdepasse-2");
  await page.getByRole("button", { name: "Me connecter" }).click();
  await page.getByText("E-mail ou mot de passe incorrect.").waitFor();
  await page.locator("#a-pass").fill("troisieme-motdepasse-3");
  await page.getByRole("button", { name: "Me connecter" }).click();
  await page.waitForURL(/\/compte\/$/);
});

await test("Espace client sur téléphone : le tableau de bord liste toutes les rubriques et le menu amène la rubrique ouverte à l'écran", async () => {
  const state = await page.evaluate(() => localStorage.getItem("aura-demo"));
  const ctx = await browser.newContext({ ...devices["iPhone 13"] });
  const m = await ctx.newPage();
  try {
    await m.goto(BASE + "/", { waitUntil: "domcontentloaded" });
    await m.evaluate((s) => localStorage.setItem("aura-demo", s), state);
    await m.goto(BASE + "/compte/", { waitUntil: "networkidle" });
    const all = m.getByRole("navigation", { name: "Tout mon compte" });
    await all.waitFor();
    assert((await all.getByRole("link").count()) === 9, "la liste « Tout mon compte » n'a pas ses 9 rubriques");
    await all.getByRole("link", { name: /Sécurité/ }).click();
    await m.waitForURL(/\/compte\/securite\/$/);
    await m.getByRole("heading", { level: 1, name: "Sécurité" }).waitFor();
    const nav = m.getByRole("navigation", { name: "Mon compte" });
    await until(async () => nav.locator('[aria-current="page"]').evaluate((el) => { const r = el.getBoundingClientRect(); return r.left >= 0 && r.right <= window.innerWidth; }), "la rubrique ouverte reste hors de l'écran dans le menu");
    assert(await m.evaluate(() => document.documentElement.scrollWidth <= Math.min(window.innerWidth, screen.width) + 1), "défilement horizontal sur la page Sécurité");
  } finally { await ctx.close(); }
});

await test("Pages d'information, guides, marques, 404", async () => {
  for (const p of ["/livraison/", "/retrait-hammamet/", "/retours/", "/faq/", "/a-propos/", "/contact/", "/cgv/", "/confidentialite/", "/mentions-legales/", "/guides/", "/guides/choisir-la-litiere-de-son-chat/", "/marques/", "/marques/royal-canin/", "/nutrition-veterinaire/", "/hygiene-et-soins/", "/sante/", "/transport/"]) {
    const r = await go(p);
    assert(served(r), `${p} -> ${r.status()}`);
    assert((await page.locator("h1").count()) === 1, `${p} : H1 unique attendu`);
  }
  const r = await page.request.get(BASE + "/page-qui-n-existe-pas/");
  assert(r.status() === 404, "une page inconnue doit répondre 404");
  for (const f of ["/sitemap.xml", "/robots.txt", "/manifest.webmanifest"]) assert((await page.request.get(BASE + f)).status() === 200, `${f} manquant`);
  assert((await (await page.request.get(BASE + "/robots.txt")).text()).includes("Disallow: /"), "le site de test doit bloquer l'indexation");
});

await test("Guides : photos d'illustration, produits du catalogue, schémas, liens", async () => {
  const slugs = ["choisir-la-litiere-de-son-chat", "trouver-la-bonne-taille-de-collier-et-de-harnais", "changer-d-aliment-en-7-jours", "hygiene-dentaire-du-chien", "comprendre-la-nutrition-veterinaire"];
  // Toutes les images affichées doivent être chargées, et venir du catalogue ou des photos d'illustration des guides : jamais de la clinique.
  const images = async (where, scope = "[data-guide] img") => {
    await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 500) { window.scrollTo(0, y); await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 40))); } window.scrollTo(0, 0); });
    await until(async () => page.locator(scope).evaluateAll((l) => l.every((i) => i.complete)), `${where} : images encore en chargement`);
    const list = await page.locator(scope).evaluateAll((l) => l.map((i) => ({ src: i.currentSrc || i.src, ok: i.naturalWidth > 0 })));
    const broken = list.filter((i) => !i.ok).map((i) => i.src);
    assert(broken.length === 0, `${where} : image absente ${broken[0]}`);
    const odd = list.map((i) => new URL(i.src).pathname).filter((u) => !/\/media\/(p|guides)\//.test(u) || /\/guide-[^/]+$/.test(u));
    assert(odd.length === 0, `${where} : image qui n'est ni un produit ni une photo d'illustration de guide : ${odd[0]}`);
    return list.length;
  };
  await go("/guides/");
  const links = await page.locator("main a[href*='/guides/']").evaluateAll((as) => as.map((a) => a.getAttribute("href")));
  for (const sl of slugs) assert(links.some((h) => h.endsWith(`/guides/${sl}/`)), `guide absent de la liste : ${sl}`);
  assert((await images("/guides/", "main img")) >= 5, "la liste des guides doit montrer une couverture par guide");
  for (const sl of slugs) {
    const r = await go(`/guides/${sl}/`);
    assert(served(r), `${sl} -> ${r.status()}`);
    assert(await page.getByRole("heading", { name: "L'essentiel" }).isVisible(), `${sl} : encadré « L'essentiel » absent`);
    assert((await page.locator("section[aria-labelledby='g-essentiel'] li").count()) === 3, `${sl} : trois points attendus dans « L'essentiel »`);
    assert(/\d+ min de lecture/.test(await page.locator("[data-guide] header").innerText()), `${sl} : temps de lecture absent`);
    // Le sommaire mène à des sections qui existent.
    const anchors = await page.locator("nav[aria-labelledby='g-sommaire'] a").evaluateAll((as) => as.map((a) => a.getAttribute("href").slice(1)));
    assert(anchors.length >= 3, `${sl} : sommaire trop court`);
    for (const id of anchors) assert((await page.locator(`section#${id} h2`).count()) === 1, `${sl} : section « ${id} » introuvable`);
    assert((await images(sl)) >= 3, `${sl} : un guide doit être illustré`);
    // En-tête : la photo d'illustration du guide, décrite et annoncée comme telle.
    const hero = page.locator("[data-guide] header figure");
    assert(/\/media\/guides\//.test(await hero.locator("img").evaluate((i) => i.currentSrc || i.src)) && ((await hero.locator("img").getAttribute("alt")) ?? "").length > 20, `${sl} : photo d'en-tête décrite attendue`);
    assert((await hero.locator("figcaption").innerText()).includes("Photo d'illustration"), `${sl} : la légende doit annoncer une photo d'illustration`);
    // Chaque produit montré mène à une vraie fiche.
    const fiches = [...new Set(await page.locator("[data-guide] a[href*='/p/']").evaluateAll((as) => as.map((a) => a.getAttribute("href"))))];
    if (sl !== "comprendre-la-nutrition-veterinaire" || fiches.length) assert(fiches.length >= 2, `${sl} : produits du catalogue attendus`);
    for (const h of fiches.map(bare)) assert((await page.request.get(BASE + h)).status() === 200, `${sl} : fiche produit introuvable ${h}`);
  }
  // Schémas tracés à partir de données réelles.
  await go("/guides/changer-d-aliment-en-7-jours/");
  const jours = page.getByRole("list", { name: "Calendrier de transition sur sept jours" }).getByRole("listitem");
  assert((await jours.count()) === 7, "le calendrier doit compter sept jours");
  assert((await jours.nth(0).innerText()).includes("25 % de nouvel aliment") && (await jours.nth(6).innerText()).includes("uniquement le nouvel aliment"), "calendrier : 25 % le premier jour, 100 % le septième");
  await go("/guides/trouver-la-bonne-taille-de-collier-et-de-harnais/");
  const tailles = await page.locator("section#lire figure").first().innerText();
  for (const t of ["Minimini", "40–53", "Mini", "49–67", "58–76", "96–138"]) assert(tailles.includes(t), `échelle des tailles : « ${t} » absent`);
  assert(!/965/.test(tailles), "une plage mal saisie dans le catalogue ne doit pas être affichée");
  assert(/60 cm de tour de poitrail/.test(tailles) && /taille Mini/.test(tailles), "exemple de lecture absent");
  // Rappel « parlez-en à votre vétérinaire » sur les guides santé seulement, avec le conseil de la clinique (texte et lien, aucune photo).
  await go("/guides/comprendre-la-nutrition-veterinaire/");
  assert(await page.getByRole("heading", { name: "Un doute ? Parlez-en à votre vétérinaire." }).isVisible(), "rappel vétérinaire absent du guide de nutrition");
  assert((await page.locator("#g-veto").locator("xpath=..").innerText()).includes("L'équipe d'AURA Clinique Vétérinaire Hammamet est disponible pour vous conseiller au 28 741 717."), "guide santé : le conseil de la clinique doit être proposé");
  assert((await page.locator("aside a[href$='/clinique/']").count()) === 1 && (await page.locator("img[src*='/media/clinique/']").count()) === 0, "guide santé : un lien vers la clinique, aucune photo d'elle");
  await go("/guides/choisir-la-litiere-de-son-chat/");
  assert((await page.getByRole("heading", { name: "Un doute ? Parlez-en à votre vétérinaire." }).count()) === 0, "le rappel vétérinaire est réservé aux guides santé");
  // Une fiche produit liée à un guide montre la couverture du guide et y mène.
  await page.locator("[data-guide] a[href*='/p/']").first().click();
  await page.waitForURL("**/p/**");
  const retour = page.locator("a[href*='/guides/choisir-la-litiere-de-son-chat/']").first();
  assert(await retour.isVisible(), "la fiche d'une litière doit renvoyer vers son guide");
  await until(async () => retour.locator("img").evaluate((i) => i.complete && i.naturalWidth > 0 && /\/media\/guides\/litiere-c\.webp$/.test(i.currentSrc || i.src)), "vignette du guide absente sur la fiche produit");
});

await test("Catalogue : 546 fiches produit accessibles, sans donnée fournisseur exposée", async () => {
  const sitemap = await (await page.request.get(BASE + "/sitemap.xml")).text();
  const urls = [...sitemap.matchAll(/<loc>([^<]*\/p\/[^<]+)<\/loc>/g)].map((m) => m[1]);
  assert(urls.length === 546, `${urls.length} fiches dans le sitemap`);
  let bad = 0;
  for (const u of urls.filter((_, i) => i % 9 === 0)) { const r = await page.request.get(BASE + new URL(u, BASE).pathname); if (r.status() !== 200) bad++; }
  assert(bad === 0, `${bad} fiches en erreur`);
  for (const f of ["/data/cards.json", "/data/variants.json"]) { const t = await (await page.request.get(BASE + f)).text(); assert(!/supplier_ref|supplier_url|supplier_|cost_|pack_size|match_quality/i.test(t), `${f} expose des données fournisseur`); }
});

// ── Mobile ──
const mobile = await browser.newContext({ ...devices["iPhone 13"] });
const m = await mobile.newPage();
m.on("pageerror", (e) => leftPage(e.message) || consoleErrors.push(`[mobile] ${m.url()} : ${e.message}`));
await test("Mobile : pas de défilement horizontal, aucun nom ni prix hors de sa case, produits reconnaissables (accueil, rayons, fiche, panier, commande)", async () => {
  const size = m.viewportSize(), out = [], same = [];
  for (const p of ["/", "/chat/", "/chien/", "/hygiene-et-soins/", "/sante/", "/chien/alimentation/croquettes/", productUrl, "/panier/", "/connexion/", "/nutrition-veterinaire/"]) {
    await m.goto(BASE + p, { waitUntil: "networkidle" });
    // La largeur de l'écran sert de référence : sur téléphone, clientWidth grandit avec un contenu trop large.
    const over = await m.evaluate(() => document.documentElement.scrollWidth - Math.min(document.documentElement.clientWidth, screen.width));
    assert(over <= 1, `${p} déborde de ${over}px`);
    const moved = await m.evaluate(() => [...document.querySelectorAll(".scroll-row")].filter((e) => e.getBoundingClientRect().width && e.scrollLeft > 0).length);
    assert(!moved, `${p} : ${moved} rangée(s) déjà décalée(s) à l'ouverture, la première carte est collée au bord`);
    // Les cartes et les cases se resserrent à chaque palier : du plus petit téléphone à la petite tablette couchée.
    for (const width of [320, 360, 390, 640, 1024]) {
      await m.setViewportSize({ width, height: size.height });
      out.push(...(await m.evaluate(textsOut)).map((x) => `${p} (${width} px) : ${x}`));
      same.push(...(await m.evaluate(sameNames)).map((x) => `${p} (${width} px) : ${x}`));
    }
    await m.setViewportSize(size);
  }
  assert(!out.length, `${out.length} texte(s) hors de leur case : ${out.slice(0, 6).join(" ; ")}`);
  assert(!same.length, `noms coupés avant le mot qui les distingue : ${same.slice(0, 6).join(" ; ")}`);
});
await test("Mobile : les suggestions de recherche tiennent dans l'écran, clavier ouvert compris, et leur dernier lien reste accessible", async () => {
  const size = m.viewportSize();
  await m.setViewportSize({ width: 375, height: 553 });   // petit iPhone, barres du navigateur affichées
  try {
    await m.goto(BASE + "/", { waitUntil: "networkidle" });
    await m.getByRole("combobox").locator("visible=true").first().fill("croquettes chat");
    await m.getByRole("option").first().waitFor();
    const all = m.getByRole("button", { name: /Voir tous les résultats/ });
    // L'en-tête reste collé en haut : ce qui dépasse du bas de l'écran ne peut être atteint en faisant défiler la page.
    for (const height of [553, 420]) {
      await m.setViewportSize({ width: 375, height });
      await until(async () => (await all.locator("..").evaluate((e) => Math.round(e.getBoundingClientRect().bottom))) <= height, `les suggestions dépassent d'un écran de ${height} px`);
      await all.scrollIntoViewIfNeeded();
      const b = await all.boundingBox();
      assert(b.y > 0 && b.y + b.height <= height, `« Voir tous les résultats » hors de l'écran de ${height} px`);
    }
    await all.tap();
    await m.getByRole("heading", { level: 1, name: "Résultats pour « croquettes chat »" }).waitFor();
  } finally { await m.setViewportSize(size); }
});
await test("Commande : le récapitulatif montre tous les articles sur téléphone ; sur ordinateur, il annonce leur nombre et sa liste défile sur place", async () => {
  const size = m.viewportSize(), variants = await (await m.request.get(BASE + "/data/variants.json")).json();
  const lines = Object.entries(variants).filter(([, v]) => !v.off).sort((a, b) => b[1].n.length + b[1].l.length - a[1].n.length - a[1].l.length).slice(0, 5).map(([sku]) => ({ sku, qty: 1 }));
  try {
    await m.goto(BASE + "/");
    await m.evaluate((l) => localStorage.setItem("aura-cart", JSON.stringify({ state: { lines: l }, version: 0 })), lines);
    const recap = m.getByRole("complementary", { name: "Votre commande" }), list = recap.locator("ul").first();
    for (const p of ["/panier/", "/commande/"]) {
      await m.goto(BASE + p, { waitUntil: "networkidle" });
      await m.getByText(variants[lines[4].sku].n).locator("visible=true").first().waitFor();
      for (const width of [320, 360, 390, 1024, 1366]) {
        await m.setViewportSize({ width, height: 768 });
        const out = await m.evaluate(textsOut);
        assert(!out.length, `${p} (${width} px), noms longs hors de leur case : ${out.slice(0, 4).join(" ; ")}`);
        if (p === "/commande/" && width < 1024) assert((await list.evaluate((e) => e.scrollHeight - e.clientHeight)) <= 1, `articles cachés à ${width} px`);
      }
    }
    await recap.getByText("(5 articles)").waitFor();
    assert(await list.evaluate((e) => e.scrollHeight > e.clientHeight + 1), "sur ordinateur, la longue liste devrait défiler sur place");
    const last = list.locator("li").last(); await last.scrollIntoViewIfNeeded();
    const [a, b] = [await last.boundingBox(), await list.boundingBox()];
    assert(a.y >= b.y - 1 && a.y + a.height <= b.y + b.height + 1, "le dernier article de la liste reste hors de vue");
  } finally { await m.setViewportSize(size); await m.evaluate(() => localStorage.removeItem("aura-cart")); }
});
await test("Mobile : menu des rayons, navigation basse, filtres en volet", async () => {
  await m.goto(BASE + "/", { waitUntil: "networkidle" });
  await m.getByRole("button", { name: "Ouvrir le menu des rayons" }).click();
  await m.getByRole("dialog", { name: "Rayons" }).waitFor();
  // Le menu doit couvrir tout l'écran : enfermé dans l'en-tête, il serait coupé au bout de deux rayons.
  const menuBox = await m.getByRole("dialog", { name: "Rayons" }).boundingBox();
  assert(menuBox && menuBox.height >= m.viewportSize().height - 2, `menu des rayons coupé : ${Math.round(menuBox?.height ?? 0)} px de haut sur ${m.viewportSize().height}`);
  await m.getByRole("dialog", { name: "Rayons" }).locator("summary", { hasText: "Chat" }).click();
  await m.getByRole("dialog", { name: "Rayons" }).getByRole("link", { name: /Litières/ }).click();
  await m.waitForURL(/\/chat\/litieres-et-accessoires\//);
  assert(await m.getByRole("navigation", { name: "Navigation rapide" }).isVisible(), "navigation basse absente");
  await m.getByRole("button", { name: /Filtrer/ }).click();
  await m.getByRole("dialog", { name: "Filtres" }).waitFor();
  const sheetBox = await m.getByRole("dialog", { name: "Filtres" }).boundingBox();
  assert(sheetBox && sheetBox.height >= m.viewportSize().height - 2, "volet des filtres coupé");
  await m.getByRole("dialog", { name: "Filtres" }).locator("label").first().click();
  await m.getByRole("button", { name: /^Voir \d+ produit/ }).click();
  assert(m.url().includes("brand="), "filtre mobile non appliqué");
});
await test("Mobile : sur une carte, les pastilles ne passent pas sous les boutons et l'achat tient dans l'écran", async () => {
  const size = m.viewportSize();
  for (const path of ["/", "/nutrition-veterinaire/"]) {
    await m.goto(BASE + path, { waitUntil: "networkidle" });
    for (const width of [320, 360, 390, 640, 768, 1024]) {
      await m.setViewportSize({ width, height: size.height });
      const hidden = await m.evaluate(() => {
        const hit = (a, b) => a.width && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
        return [...document.querySelectorAll("article")].filter((card) => [...card.querySelectorAll("button[aria-pressed]")].some((button) => [...card.querySelectorAll(".badge")].some((badge) => hit(button.getBoundingClientRect(), badge.getBoundingClientRect())))).length;
      });
      assert(hidden === 0, `${path} (${width} px) : ${hidden} carte(s) dont une pastille passe sous le bouton des favoris ou du comparateur`);
    }
    await m.setViewportSize(size);
  }
  // Fiche produit : quantité, bouton d'achat et favori ne se chevauchent pas, même sur un petit écran.
  const cards = await (await m.request.get(BASE + "/data/cards.json")).json();
  await m.goto(BASE + `/p/${cards[0].slug}/`, { waitUntil: "networkidle" });
  const clash = await m.evaluate(() => {
    const cta = [...document.querySelectorAll("button")].find((b) => /Ajouter au panier/.test(b.textContent ?? "") && b.classList.contains("btn-lg"));
    if (!cta) return "bouton d'achat introuvable";
    const row = cta.parentElement, r = cta.getBoundingClientRect();
    if (cta.scrollWidth > cta.clientWidth + 1) return "le texte du bouton d'achat dépasse du bouton";
    for (const el of row.children) {
      if (el === cta) continue;
      const o = el.getBoundingClientRect();
      if (o.left < r.right - 1 && r.left < o.right - 1 && o.top < r.bottom - 1 && r.top < o.bottom - 1) return "le bouton d'achat chevauche un voisin";
    }
    return "";
  });
  assert(!clash, clash);
});
await test("Mobile : ajout rapide au panier depuis une carte", async () => {
  const cards = await (await m.request.get(BASE + "/data/cards.json")).json();
  // Une fiche à format unique affichée dès la première page de son rayon (36 cartes, triées par rang).
  const onFirstPage = (c) => cards.filter((x) => x.category === c.category && x.rank >= c.rank).length <= 30;
  const single = cards.find((c) => c.singleSku && c.image && onFirstPage(c));
  await m.goto(BASE + `/${single.category}/`, { waitUntil: "networkidle" });
  await m.getByRole("button", { name: `Ajouter ${single.name} au panier` }).click();
  await m.getByRole("dialog", { name: "Votre panier" }).waitFor();
  await m.getByRole("link", { name: /Passer la commande/ }).click();
  await m.waitForURL(/\/commande\//);
});

await test("Carte produit : « Choisir » ouvre le choix du format et ajoute au panier (téléphone et ordinateur)", async () => {
  const cards = await (await m.request.get(BASE + "/data/cards.json")).json();
  const variants = await (await m.request.get(BASE + "/data/variants.json")).json();
  const multi = cards.find((c) => !c.singleSku && !c.isVet && c.image && c.category === "chat/alimentation/croquettes");
  const own = Object.values(variants).filter((v) => v.s === multi.slug);
  for (const [label, pg] of [["téléphone", m], ["ordinateur", page]]) {
    await pg.evaluate(() => localStorage.removeItem("aura-cart"));
    await pg.goto(BASE + `/${multi.category}/`, { waitUntil: "networkidle" });
    const btn = pg.getByRole("button", { name: `Choisir un format : ${multi.name}` });
    await btn.scrollIntoViewIfNeeded();
    // Le clic vise le centre du bouton lui-même : c'est là que le client appuie.
    const box = await btn.boundingBox();
    assert(box && box.height >= 40, `${label} : bouton « Choisir » trop petit (${box?.height})`);
    const hit = await pg.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest("button")?.getAttribute("aria-label") ?? null, [box.x + box.width / 2, box.y + box.height / 2]);
    assert(hit?.replace(/\s/g, " ") === `Choisir un format : ${multi.name}`, `${label} : un autre élément recouvre le bouton « Choisir » (${hit})`);
    await pg.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    const sheet = pg.getByRole("dialog", { name: `Choisir un format : ${multi.name}` });
    await sheet.waitFor();
    await until(async () => (await sheet.getByRole("button", { name: /^Ajouter au panier\s: / }).count()) === own.length, `${label} : ${own.length} formats attendus dans le choix rapide`, 15000);
    assert(!pg.url().includes("/p/"), `${label} : « Choisir » ne doit pas quitter la liste`);
    await pg.keyboard.press("Escape");
    await sheet.waitFor({ state: "detached" });
    await pg.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await sheet.waitFor();
    const first = sheet.getByRole("button", { name: /^Ajouter au panier\s: / }).first();
    const chosen = (await first.getAttribute("aria-label")).replace(/^Ajouter au panier\s: /, "").replace(/, [^,]+,\d{3}.*$/, "");
    await first.click();
    await sheet.waitFor({ state: "detached" });
    const drawer = pg.getByRole("dialog", { name: "Votre panier" });
    await drawer.waitFor();
    await drawer.getByText(multi.name).first().waitFor({ timeout: 15000 }).catch(() => { throw new Error(`${label} : le produit choisi doit être dans le panier`); });
    const cart = await pg.evaluate(() => JSON.parse(localStorage.getItem("aura-cart")).state.lines);
    assert(cart.length === 1 && cart[0].qty === 1 && variants[cart[0].sku].s === multi.slug && variants[cart[0].sku].l === chosen, `${label} : panier inattendu ${JSON.stringify(cart)} (choisi : ${chosen})`);
    await pg.evaluate(() => localStorage.removeItem("aura-cart"));
  }
  // Gamme vétérinaire : « Choisir » mène à la fiche, où la recommandation est confirmée.
  const vet = cards.find((c) => !c.singleSku && c.isVet);
  if (vet) {
    await go(`/${vet.category}/`);
    const link = page.getByRole("link", { name: `Choisir un format : ${vet.name}` });
    if (await link.count()) { await link.first().click(); await page.waitForURL(new RegExp(`/p/${vet.slug}/$`)); }
  }
});

await test("Comparateur : deux produits côte à côte, retrait, état vide", async () => {
  await go("/chien/alimentation/croquettes/");
  const names = await cardNames(page.locator("article h3, article h2"));
  const compareButtons = page.getByRole("button", { name: /^Comparer / });
  await compareButtons.nth(0).click();
  await page.getByRole("region", { name: "Comparateur" }).getByText("1 produit à comparer").waitFor();
  await page.getByRole("button", { name: /^Comparer / }).nth(0).click();   // la 1re carte porte maintenant « Retirer … du comparateur »
  await page.getByRole("region", { name: "Comparateur" }).getByText("2 produits à comparer").waitFor();
  await page.getByRole("region", { name: "Comparateur" }).getByRole("link", { name: "Comparer" }).click();
  await page.waitForURL(/\/comparer\//);
  await page.getByRole("heading", { name: "Comparer 2 produits" }).waitFor();
  assert(names.length >= 2, "cartes produit introuvables");
  await page.getByRole("button", { name: /de la comparaison$/ }).first().click();
  await page.getByRole("heading", { name: "Choisissez au moins deux produits" }).waitFor();
});

await test("Promotions et avis : états vides honnêtes (aucune promotion ni avis inventé)", async () => {
  await go("/promotions/");
  await page.getByText("Aucune promotion en ce moment").waitFor();
  const cards = await (await page.request.get(BASE + "/data/cards.json")).json();
  await go(`/p/${cards[0].slug}/`);
  await page.getByRole("heading", { name: "Avis clients" }).waitFor();
  await page.getByText("Aucun avis pour le moment").waitFor();
  assert(!(await page.content()).includes("aggregateRating"), "aucune note ne doit figurer dans les données structurées sans avis réel");
});

await test("Code promo inconnu : refusé avec un message clair, total inchangé", async () => {
  const variants = await (await page.request.get(BASE + "/data/variants.json")).json();
  const light = Object.entries(variants).find(([, v]) => v.w && v.w <= 1000 && !v.v)[0];
  await page.evaluate((l) => localStorage.setItem("aura-cart", JSON.stringify({ state: { lines: l }, version: 0 })), [{ sku: light, qty: 1 }]);
  await go("/commande/");
  const total = async () => num(await page.locator("aside .font-display.font-extrabold").last().innerText());
  const expected = variants[light].p / 1000 + 9;
  await until(async () => Math.abs((await total()) - expected) < 0.001, "total initial inattendu");
  await page.getByRole("button", { name: "J'ai un code promo" }).click();
  await page.locator("#f-promoCode").fill("BIENVENUE"); await page.getByRole("button", { name: "Appliquer" }).click();
  await page.getByText("Ce code promo n'est pas reconnu.").first().waitFor();
  await until(async () => Math.abs((await total()) - expected) < 0.001, "le total ne doit pas changer avec un code refusé");
  await page.evaluate(() => localStorage.setItem("aura-cart", JSON.stringify({ state: { lines: [] }, version: 0 })));
});

await test("Assistant « Trouver la bonne alimentation » : questions, retour arrière, résultats cohérents", async () => {
  await go("/");
  await page.getByRole("link", { name: "Trouver la bonne alimentation" }).first().click();
  await page.waitForURL(/\/trouver-son-alimentation\/$/);
  await page.getByRole("heading", { name: "Pour qui cherchez-vous ?" }).waitFor();
  await page.getByRole("button", { name: "Un chat" }).click();
  await page.getByRole("heading", { name: "Quel âge a votre chat ?" }).waitFor();
  await page.getByRole("button", { name: /Chaton/ }).click();
  await page.getByRole("heading", { name: "Est-il stérilisé ?" }).waitFor();
  await page.goBack();   // bouton « retour » du navigateur : question précédente, pas une autre page
  await page.getByRole("heading", { name: "Quel âge a votre chat ?" }).waitFor();
  assert(page.url().includes("animal=chat") && !page.url().includes("age="), "l'adresse doit refléter la question en cours : " + page.url());
  await page.goForward();
  await page.getByRole("heading", { name: "Est-il stérilisé ?" }).waitFor();
  await page.getByRole("button", { name: "Non", exact: true }).click();
  await page.getByRole("button", { name: "Croquettes", exact: true }).click();
  await page.getByRole("heading", { name: "A-t-il un besoin particulier ?" }).waitFor();
  await page.getByRole("button", { name: "Non, aucun", exact: true }).click();
  await page.getByRole("heading", { name: /\d+ aliments? pour votre chat/ }).waitFor();
  // Une fiche qui mêle plusieurs formules n'est proposée que pour les formats que sa carte nomme (« Convient : … ») : ce sont eux qu'on juge.
  const proposed = () => page.locator("#contenu article").evaluateAll((l) => l.map((a) => ({ name: a.querySelector("h3").textContent.replace(/\u00a0/g, " ").trim(), fits: a.innerText.match(/Convient\s: (.*)/)?.[1] ?? "" })));
  const found = await proposed();
  assert(found.length >= 3, "résultats attendus");
  const cards = await (await page.request.get(BASE + "/data/cards.json")).json();
  for (const { name, fits } of found) { const c = cards.find((x) => x.name === name); assert(c && c.category === "chat/alimentation/croquettes" && !c.isVet && (fits ? /kitten|junior/i.test(fits) && !/st[ée]rili/i.test(fits) : c.lifeStage.includes("chaton") && !c.sterilised), `résultat hors profil : ${name} (${fits})`); }
  assert((await page.locator("body").innerText()).includes("Nutrition vétérinaire – sous l’accompagnement d’AURA Clinique Vétérinaire Hammamet."), "mention obligatoire de la gamme vétérinaire absente");
  await page.getByRole("link", { name: "Voir tout le rayon avec ces filtres" }).click();
  await page.waitForURL(/\/chat\/alimentation\/croquettes\/\?life=chaton/);
  // Chat stérilisé : les aliments « stérilisé » passent avant ceux qui conviennent simplement à un adulte.
  await go("/trouver-son-alimentation/?animal=chat&age=adulte&sterilise=oui&type=croquettes&besoin=aucun");
  await page.getByRole("heading", { name: /\d+ aliments? pour votre chat/ }).waitFor();
  const ranked = (await cardNames(page.locator("#contenu article h3, #contenu article h2"))).map((n) => cards.find((x) => x.name === n));
  const firstOther = ranked.findIndex((c) => c && !c.sterilised), lastSter = ranked.map((c) => !!c?.sterilised).lastIndexOf(true);
  assert(ranked[0]?.sterilised && (firstOther === -1 || lastSter < firstOther), "les aliments pour chat stérilisé doivent être en tête : " + ranked.slice(0, 4).map((c) => c?.name).join(" / "));
  // Aucun profil ne reçoit un aliment de race, un aliment diététique ou une formule de soin qu'il n'a pas demandée.
  const BREED = /chihuahua|yorkshire|bouledogue|berger allemand|golden retriever|labrador|rottweiler|carlin|bichon|pomeranian|spitz|west highland|jack russell|persan|maine coon/i;
  const CARE = { digestion: /digest|sensible|\bsensi\b/i, poids: /\blight(ness)?\b|\bléger\b|weight|surpoids|appetite control/i, pelage: /\bhair\b|\bskin\b/i, appetit: /exigent|difficile|savour/i, urinaire: /urinary/i };
  const anyCare = (n) => Object.values(CARE).some((rx) => rx.test(n));
  const results = async (query) => { await go("/trouver-son-alimentation/?" + query); await page.locator("#t-resultats").waitFor(); return proposed(); };
  for (const q of ["animal=chien&age=adulte&taille=maxi&type=tout&besoin=aucun", "animal=chien&age=adulte&taille=mini&type=tout&besoin=aucun", "animal=chien&age=chiot&taille=tous&type=croquettes&besoin=aucun",
    "animal=chat&age=adulte&sterilise=non&type=tout&besoin=aucun", "animal=chat&age=chaton&sterilise=non&type=tout&besoin=aucun"]) {
    const list = await results(q);
    assert(list.length >= 2, `profil ${q} : trop peu de résultats (${list.length})`);
    const bad = list.filter(({ name, fits }) => BREED.test(name) || /di[ée]t[ée]tique/i.test(name) || anyCare(fits || name));
    assert(bad.length === 0, `profil ${q} : aliments inadaptés proposés — ${bad.slice(0, 3).map((x) => x.name).join(" / ")}`);
  }
  // Un besoin choisi : uniquement les formules qui y répondent, et chaque besoin proposé a au moins un aliment. Pour l'appétit
  // difficile, le catalogue n'a que des formules pour petit chien : elles ne sont pas proposées à un chien dont on ignore la taille.
  for (const [animal, extra, needs] of [["chat", "sterilise=non", ["digestion", "poids", "pelage", "appetit", "urinaire"]], ["chien", "taille=tous", ["digestion", "poids"]], ["chien", "taille=mini", ["appetit"]]])
    for (const need of needs) {
      const list = await results(`animal=${animal}&age=adulte&${extra}&type=tout&besoin=${need}`);
      assert(list.length >= 1, `besoin « ${need} » (${animal}) : aucun aliment alors que le choix est proposé`);
      const stray = list.find(({ name, fits }) => !CARE[need].test(`${name} ${fits}`) || BREED.test(name));
      assert(!stray, `besoin « ${need} » (${animal}) : résultat sans rapport — ${stray?.name}`);
    }
  // Les aliments de race restent accessibles par un lien dédié.
  await go("/trouver-son-alimentation/?animal=chien&age=adulte&taille=mini&type=tout&besoin=aucun");
  await page.getByRole("link", { name: "Yorkshire", exact: true }).click();
  await page.waitForURL(/\/recherche\/\?q=Yorkshire/);
  await page.waitForSelector("article");
  // Adresse partagée : on retombe directement sur les résultats.
  await go("/trouver-son-alimentation/?animal=chien&age=adulte&taille=mini&type=tout&besoin=aucun");
  await page.getByRole("heading", { name: /\d+ aliments? pour votre chien/ }).waitFor();
  await page.getByRole("button", { name: "Recommencer" }).click();
  await page.getByRole("heading", { name: "Pour qui cherchez-vous ?" }).waitFor();
});

await test("Accueil : « Acheter par besoin » ouvre le rayon déjà filtré", async () => {
  await go("/");
  const need = page.getByRole("link", { name: /^Chat stérilisé \d+$/ });
  await need.scrollIntoViewIfNeeded(); await page.waitForTimeout(900);   // le bloc remonte de 22 px en apparaissant : on n'appuie qu'une fois en place
  const announced = Number((await need.innerText()).match(/\d+/)[0]);
  await need.click();
  await page.waitForURL(/\/chat\/alimentation\/\?flags=sterilise/);
  await until(async () => num(await page.locator("p[aria-live=polite]").innerText()) === announced, `le rayon filtré doit montrer les ${announced} produits annoncés`);
});

await test("Lien d'e-mail « Reprendre mon panier » : articles restaurés, quantités non doublées, lien nettoyé", async () => {
  const variants = await (await page.request.get(BASE + "/data/variants.json")).json();
  const [a, b] = Object.keys(variants).filter((k) => !variants[k].v).slice(0, 2);
  await page.evaluate((sku) => localStorage.setItem("aura-cart", JSON.stringify({ state: { lines: [{ sku, qty: 1 }] }, version: 0 })), a);
  await go(`/panier/?reprendre=${a}:3,${b}:2,INCONNU:5,${b}:abc`);
  await page.getByText("Vos articles sont dans le panier.").waitFor();
  assert(!page.url().includes("reprendre"), "le paramètre doit disparaître de l'adresse");
  const cart = await page.evaluate(() => JSON.parse(localStorage.getItem("aura-cart")).state.lines);
  assert(cart.length === 2 && cart.find((l) => l.sku === a).qty === 3 && cart.find((l) => l.sku === b).qty === 2, "panier inattendu : " + JSON.stringify(cart));
  await page.reload({ waitUntil: "networkidle" });
  const again = await page.evaluate(() => JSON.parse(localStorage.getItem("aura-cart")).state.lines);
  assert(again.find((l) => l.sku === a).qty === 3, "recharger la page ne doit rien ajouter");
  await page.locator("main li").first().waitFor();   // Safari : quittée pendant qu'elle démarre encore, une page agit sur la suivante et en nettoierait l'adresse
  await page.evaluate(() => localStorage.setItem("aura-cart", JSON.stringify({ state: { lines: [] }, version: 0 })));
  await go("/panier/?reprendre=INCONNU:1");
  await page.getByText("Les articles de ce lien ne sont plus disponibles.").waitFor();
});

await test("Désabonnement en un clic, réabonnement, lien invalide", async () => {
  await go("/desabonnement/?t=00000000-0000-4000-8000-000000000001");
  await page.getByRole("heading", { name: "Vous êtes désabonné" }).waitFor();
  await page.getByText("v•••@exemple.tn").waitFor();
  await page.getByRole("button", { name: "Me réabonner" }).click();
  await page.getByRole("heading", { name: "Vous êtes de nouveau inscrit" }).waitFor();
  await go("/desabonnement/?t=11111111-1111-4111-8111-111111111111");
  await page.getByRole("heading", { name: "Désabonnement impossible" }).waitFor();
  await page.getByText("Ce lien de désabonnement n'est plus valable.").waitFor();
  await go("/desabonnement/");
  await page.getByText("Ce lien de désabonnement est incomplet.").waitFor();
  assert((await page.locator('meta[name="robots"]').getAttribute("content")).includes("noindex"), "la page de désabonnement ne doit pas être indexée");
});

await test("Infolettre : page dédiée, inscription, confirmation par lien", async () => {
  await go("/infolettre/");
  await page.getByRole("heading", { name: "Des conseils utiles, pas de spam", level: 1 }).waitFor();
  const form = page.locator("section[aria-labelledby=t-inscription]");
  assert(await form.getByRole("button", { name: "S'inscrire" }).isDisabled(), "l'inscription doit attendre l'accord");
  await page.locator("#nlp-email").fill("visiteur@exemple.tn");
  await form.getByRole("checkbox").check();
  await form.getByRole("button", { name: "S'inscrire" }).click();
  await form.getByText("Inscription enregistrée.").waitFor();
  await go("/infolettre/?confirmer=00000000-0000-4000-8000-000000000001");
  await page.getByText("Inscription confirmée").waitFor();
  await go("/infolettre/?confirmer=11111111-1111-4111-8111-111111111111");
  await page.getByText("Confirmation impossible").waitFor();
  await go("/infolettre/?confirmer=11111111-1111-4111");   // lien coupé par la messagerie
  await page.getByText("Ce lien de confirmation est incomplet.").waitFor();
});

await test("Commande : case « conseils et offres » facultative, décochée par défaut, visible seulement avec un e-mail", async () => {
  const variants = await (await page.request.get(BASE + "/data/variants.json")).json();
  const light = Object.entries(variants).find(([, v]) => v.w && v.w <= 1000 && !v.v)[0];
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 850 } });   // visiteur sans compte
  const p = await ctx.newPage();
  await p.goto(BASE + "/", { waitUntil: "networkidle" });
  await p.evaluate((l) => localStorage.setItem("aura-cart", JSON.stringify({ state: { lines: l }, version: 0 })), [{ sku: light, qty: 1 }]);
  await p.goto(BASE + "/commande/", { waitUntil: "networkidle" });
  await p.locator("#f-firstName").waitFor();
  assert((await p.locator("#f-offers").count()) === 0, "la case ne doit pas apparaître sans e-mail");
  await p.locator("#f-email").fill("client@exemple.tn");
  await p.locator("#f-offers").waitFor();
  assert(!(await p.locator("#f-offers").isChecked()), "la case doit être décochée par défaut");
  await ctx.close();
});

await test("Mobile : bouton d'ajout au panier toujours accessible sur la fiche produit", async () => {
  const cards = await (await m.request.get(BASE + "/data/cards.json")).json();
  const single = cards.find((c) => c.singleSku && c.image && !c.isVet);
  await m.evaluate(() => localStorage.setItem("aura-cart", JSON.stringify({ state: { lines: [] }, version: 0 })));
  await m.goto(BASE + `/p/${single.slug}/`, { waitUntil: "networkidle" });
  const bar = m.getByRole("region", { name: "Ajout rapide au panier" });
  await m.getByRole("button", { name: "Ajouter au panier", exact: true }).scrollIntoViewIfNeeded();
  await bar.waitFor({ state: "detached" });   // le bouton principal est à l'écran : pas de doublon
  await m.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await bar.waitFor();
  await bar.getByRole("button", { name: "Ajouter" }).click();
  await m.getByRole("dialog", { name: "Votre panier" }).waitFor();
  const cart = await m.evaluate(() => JSON.parse(localStorage.getItem("aura-cart")).state.lines);
  assert(cart.length === 1 && cart[0].sku === single.singleSku, "article non ajouté depuis la barre");
  assert(await m.evaluate(() => document.documentElement.scrollWidth <= Math.min(window.innerWidth, screen.width) + 1), "défilement horizontal sur la fiche");
});

await test("Mobile, fiche à plusieurs formats : « Choisir » ouvre la liste des formats, un appui choisit et ajoute", async () => {
  const cards = await (await m.request.get(BASE + "/data/cards.json")).json();
  const variants = await (await m.request.get(BASE + "/data/variants.json")).json();
  const multi = cards.find((c) => !c.singleSku && !c.isVet && c.image && c.category === "chat/alimentation/croquettes");
  await m.evaluate(() => localStorage.removeItem("aura-cart"));
  await m.goto(BASE + `/p/${multi.slug}/`, { waitUntil: "networkidle" });
  await m.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  const bar = m.getByRole("region", { name: "Ajout rapide au panier" });
  await bar.waitFor();
  await bar.getByRole("button", { name: "Choisir" }).click();
  const sheet = m.getByRole("dialog", { name: `Choisir un format : ${multi.name}` });
  await sheet.waitFor();
  const options = sheet.getByRole("button", { name: /^Ajouter au panier\s: / });
  await until(async () => (await options.count()) >= 2, "formats attendus dans la liste", 15000);
  await options.nth(1).click();
  await sheet.waitFor({ state: "detached" });
  const drawer = m.getByRole("dialog", { name: "Votre panier" });
  await drawer.waitFor();
  const cart = await m.evaluate(() => JSON.parse(localStorage.getItem("aura-cart")).state.lines);
  assert(cart.length === 1 && cart[0].qty === 1 && variants[cart[0].sku]?.s === multi.slug, "format non ajouté depuis la fiche : " + JSON.stringify(cart));
  await drawer.getByRole("button", { name: "Fermer le panier" }).last().click();   // la croix : sur téléphone le tiroir recouvre le fond
  await drawer.waitFor({ state: "detached" });
  // La fiche retient le format choisi : la barre propose maintenant « Ajouter ».
  await bar.getByRole("button", { name: "Ajouter" }).waitFor();
  assert((await bar.innerText()).includes(variants[cart[0].sku].l), "la barre doit afficher le format choisi");
  await m.evaluate(() => localStorage.removeItem("aura-cart"));
  // Gamme vétérinaire : « Choisir » ramène au choix sur la fiche (recommandation à confirmer), sans ouvrir la liste.
  const vet = cards.find((c) => !c.singleSku && c.isVet);
  if (vet) {
    await m.goto(BASE + `/p/${vet.slug}/`, { waitUntil: "networkidle" });
    await m.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await bar.waitFor();
    await bar.getByRole("button", { name: "Choisir" }).click();
    await m.getByRole("alert").filter({ hasText: /avant d'ajouter au panier/ }).first().waitFor();
    assert((await m.getByRole("dialog").count()) === 0, "gamme vétérinaire : pas d'ajout rapide");
  }
});

await test("Panier et commande : l'icône panier mène au panier, un ajout ne bloque jamais le défilement", async () => {
  const cards = await (await page.request.get(BASE + "/data/cards.json")).json();
  const single = cards.find((c) => c.singleSku && c.image && !c.isVet);
  const cart = (lines) => page.evaluate((l) => localStorage.setItem("aura-cart", JSON.stringify({ state: { lines: l }, version: 0 })), lines);
  await go("/"); await cart([{ sku: single.singleSku, qty: 1 }]);
  await go("/commande/");
  await page.getByRole("heading", { name: "Finaliser ma commande" }).waitFor();
  const toCart = page.getByRole("link", { name: /^Voir le panier/ });
  assert((await toCart.count()) === 1 && (await page.getByRole("button", { name: /^Ouvrir le panier/ }).count()) === 0, "sur la commande, l'icône panier doit être un lien vers le panier");
  await toCart.click();
  await page.waitForURL(/\/panier\/$/);
  await page.locator("main li").first().waitFor();
  const extra = page.locator("main").getByRole("button", { name: /^Ajouter .+ au panier$/ }).first();
  if (await extra.count()) {
    await extra.scrollIntoViewIfNeeded();
    await extra.click();
    await page.waitForTimeout(400);
    assert((await page.getByRole("dialog", { name: "Votre panier" }).count()) === 0, "pas de tiroir sur la page panier");
    assert(await page.evaluate(() => document.body.style.overflow !== "hidden"), "le défilement de la page est bloqué après un ajout depuis le panier");
  }
  await page.evaluate(() => localStorage.removeItem("aura-cart"));
});

await test("Panier ancien : un article disparu du catalogue est retiré et annoncé, le compteur reste juste", async () => {
  const cards = await (await page.request.get(BASE + "/data/cards.json")).json();
  const single = cards.find((c) => c.singleSku && c.image && !c.isVet);
  await go("/");
  await page.evaluate((sku) => localStorage.setItem("aura-cart", JSON.stringify({ state: { lines: [{ sku: "AURA-9999-99", qty: 2 }, { sku, qty: 1 }] }, version: 0 })), single.singleSku);
  await go("/panier/");
  await page.getByText(/n'est plus au catalogue/).first().waitFor();
  await until(async () => (await page.evaluate(() => JSON.parse(localStorage.getItem("aura-cart")).state.lines.length)) === 1, "la ligne inconnue doit être retirée du panier");
  assert(/1 article\b/.test(await page.getByRole("link", { name: /^Voir le panier/ }).getAttribute("aria-label")), "compteur du panier faux");
  await page.evaluate(() => localStorage.removeItem("aura-cart"));
});

await test("Commande : un code promo refusé se retire et ne bloque plus la commande", async () => {
  const cards = await (await fetch(BASE + "/data/cards.json")).json();
  const single = cards.find((c) => c.singleSku && c.image && !c.isVet);
  // Visiteur sans compte : navigateur vierge (le compte créé plus haut préremplirait le formulaire).
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 850 } });
  const page = await ctx.newPage();
  const go = (path) => page.goto(BASE + path, { waitUntil: "networkidle" });
  await go("/");
  await page.evaluate((sku) => localStorage.setItem("aura-cart", JSON.stringify({ state: { lines: [{ sku, qty: 1 }] }, version: 0 })), single.singleSku);
  await go("/commande/");
  await page.getByRole("button", { name: "J'ai un code promo" }).click();
  await page.locator("#f-promoCode").fill("INCONNU");
  await page.getByRole("button", { name: "Appliquer" }).click();
  await page.getByText("Ce code promo n'est pas reconnu.").first().waitFor();
  await page.getByRole("button", { name: "Retirer le code" }).click();
  await until(async () => (await page.getByText("Ce code promo n'est pas reconnu.").count()) === 0, "le message du code refusé doit disparaître");
  assert((await page.locator("#f-promoCode").inputValue()) === "", "le champ du code doit être vidé");
  await page.locator("#f-promoCode").fill("ENCORE");
  await page.getByRole("button", { name: "Appliquer" }).click();
  await page.getByText("Ce code promo n'est pas reconnu.").first().waitFor();
  await page.locator("#f-promoCode").fill("");   // vider le champ suffit aussi
  await until(async () => (await page.getByText("Ce code promo n'est pas reconnu.").count()) === 0, "vider le champ doit retirer le code");
  await page.getByRole("button", { name: "Confirmer ma commande" }).click();
  await page.getByText("Indiquez votre prénom.").first().waitFor();
  assert((await page.locator("#e-promoCode").count()) === 0, "le code retiré bloque encore la commande");
  await ctx.close();
});

await test("Couleur × taille : choisir seulement la couleur ne choisit pas la taille à la place du client", async () => {
  await page.evaluate(() => localStorage.removeItem("aura-cart"));
  await go("/p/felican-premium-uni-harnais-pour-chien/");
  await page.getByRole("radio", { name: "Rouge" }).click();
  const sizes = page.getByRole("radiogroup", { name: "Taille ou modèle" }).getByRole("radio");
  assert((await sizes.evaluateAll((els) => els.filter((e) => e.getAttribute("aria-checked") === "true").length)) === 0, "une taille a été choisie d'office");
  await page.getByRole("button", { name: "Ajouter au panier", exact: true }).click();
  await page.getByText("Choisissez une couleur et une taille avant d'ajouter au panier.").waitFor();
  assert(!(await page.evaluate(() => JSON.parse(localStorage.getItem("aura-cart") || '{"state":{"lines":[]}}').state.lines.length)), "rien ne doit être ajouté sans taille");
  await sizes.filter({ hasText: "2 cm" }).first().click();
  await page.getByRole("button", { name: "Ajouter au panier", exact: true }).click();
  await page.getByRole("dialog", { name: "Votre panier" }).waitFor();
  await page.evaluate(() => localStorage.removeItem("aura-cart"));
  // Photo agrandie : Échap la referme.
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Agrandir la photo" }).click();
  await page.getByRole("dialog", { name: "Photo agrandie" }).waitFor();
  await page.keyboard.press("Escape");
  await page.getByRole("dialog", { name: "Photo agrandie" }).waitFor({ state: "detached" });
});

await test("Compte : une adresse e-mail incomplète est refusée avec un message clair", async () => {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 850 } });   // visiteur non connecté
  const page = await ctx.newPage();
  await page.goto(BASE + "/connexion/?mode=inscription", { waitUntil: "networkidle" });
  for (const [id, v] of [["#a-first", "Olfa"], ["#a-last", "Test"], ["#a-email", "abc"], ["#a-pass", "Motdepasse-2026"]]) await page.locator(id).fill(v);
  await page.locator("main form button[type=submit]").first().click();
  await page.getByText("Indiquez une adresse e-mail complète").waitFor();
  assert((await page.locator("#a-code").count()) === 0, "le compte ne doit pas être créé avec une adresse incomplète");
  await ctx.close();
});

// Parcours d'achat contrarié : réponse perdue, double envoi, prix changé, appareil partagé… Chaque essai a son navigateur vierge.
const visitor = async (fn, { init, ...options } = {}) => {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 850 }, ...options });
  if (init) await ctx.addInitScript(init);
  try { await fn(await ctx.newPage(), ctx); } finally { await ctx.close(); }
};
const at = (p, path) => p.goto(BASE + path, { waitUntil: "networkidle" });
const putCart = (p, lines, orderKey = null) => p.evaluate((state) => localStorage.setItem("aura-cart", JSON.stringify({ state, version: 0 })), { lines, orderKey });
const cartOf = (p) => p.evaluate(() => JSON.parse(localStorage.getItem("aura-cart")).state);
const ordersOf = (p) => p.evaluate(() => JSON.parse(localStorage.getItem("aura-demo") || "{}").orders ?? []);
const confirmButton = (p) => p.getByRole("button", { name: "Confirmer ma commande" });
const confirmOrder = async (p) => { await until(() => confirmButton(p).isEnabled(), "« Confirmer ma commande » reste éteint"); await confirmButton(p).click(); };
const fillOrder = async (p, over = {}) => {
  await p.locator("#f-governorate").selectOption(over.governorate ?? "Nabeul");
  for (const [k, v] of Object.entries({ firstName: "Olfa", lastName: "Essai", phone: "20 111 222", city: "Hammamet", address: "12 rue des Jasmins", ...over, governorate: null })) if (v) await p.locator(`#f-${k}`).fill(v);
  await p.locator("#f-terms").check();
};
const confirmed = async (p) => { await p.waitForURL(/\/commande\/confirmation\//); await p.getByRole("heading", { name: /^Commande TEST-/ }).waitFor(); return (await p.locator("main").innerText()).match(/TEST-\d{6}-\d{4}/)[0]; };
const payable = async (p) => num(await p.locator("aside .font-display.font-extrabold").last().innerText());
const catalog = await (await fetch(BASE + "/data/variants.json")).json();
const [skuOne, skuTwo] = Object.keys(catalog).filter((k) => catalog[k].w && catalog[k].w <= 1000 && !catalog[k].v);

await test("Réponse perdue puis commande corrigée : la commande déjà enregistrée est montrée telle quelle, le panier et la saisie restent", async () => {
  await visitor(async (p) => {
    await at(p, "/"); await putCart(p, [{ sku: skuOne, qty: 1 }]); await at(p, "/commande/");
    await fillOrder(p); await confirmOrder(p);
    const number = await confirmed(p), { key } = (await ordersOf(p))[0];
    // La réponse s'est perdue : le panier est toujours là, avec sa clé. Le client change tout, puis renvoie.
    await putCart(p, [{ sku: skuOne, qty: 3 }], key); await at(p, "/commande/");
    await fillOrder(p, { phone: "55 999 888", governorate: "Sfax", city: "Sakiet Ezzit", address: "5 route de Tunis" }); await confirmOrder(p);
    assert((await confirmed(p)) === number, "une deuxième commande a été créée");
    await p.getByText("Vos derniers changements n'y sont pas").waitFor();
    assert(!/55 999 888|Merci/.test(await p.locator("main").innerText()), "la confirmation annonce des changements qui ne sont pas enregistrés");
    assert((await cartOf(p)).lines[0]?.qty === 3 && !(await cartOf(p)).orderKey, "le panier doit rester, sans l'ancienne clé");
    // Il annule la première, puis confirme de nouveau : sa saisie l'attend.
    await p.getByRole("button", { name: "Annuler cette commande" }).click(); await p.getByRole("button", { name: "Oui, annuler" }).click();
    await p.getByText("Cette commande est maintenant annulée.").waitFor();
    await p.getByRole("link", { name: "Confirmer de nouveau mon panier" }).click();
    await p.locator("#f-terms").check();
    assert((await p.locator("#f-address").inputValue()) === "5 route de Tunis", "la saisie corrigée est perdue");
    await confirmOrder(p); await p.getByRole("heading", { name: "Merci Olfa, votre commande est enregistrée" }).waitFor();
    const list = await ordersOf(p);
    assert(list.length === 2 && list[0].lines[0].qty === 3 && list[0].customer.phone === "55999888" && list[1].status === "cancelled", "la commande corrigée n'est pas celle enregistrée");
  });
});

await test("Deux onglets confirment le même panier : une seule commande ; l'achat suivant en est une autre", async () => {
  await visitor(async (p, ctx) => {
    await at(p, "/"); await putCart(p, [{ sku: skuOne, qty: 1 }]); await at(p, "/commande/");
    await fillOrder(p); await until(() => confirmButton(p).isEnabled(), "devis attendu");
    let release; const gate = new Promise((done) => { release = done; });
    await p.route("**/data/variants.json", async (r) => { await gate; await r.continue(); });   // premier onglet : la réponse tarde
    await confirmOrder(p); await p.getByRole("button", { name: "Enregistrement…" }).waitFor();
    const q = await ctx.newPage(); await at(q, "/commande/"); await fillOrder(q); await confirmOrder(q);
    const number = await confirmed(q);
    release();
    assert((await confirmed(p)) === number && (await ordersOf(p)).length === 1, "le même panier a donné deux commandes");
    assert(!(await cartOf(p)).lines.length && !(await cartOf(p)).orderKey, "le panier et sa clé doivent partir ensemble");
    await at(p, "/commande/"); await p.getByText(`Votre commande ${number} est bien enregistrée.`).waitFor();   // retour en arrière
    await putCart(p, [{ sku: skuOne, qty: 1 }]); await at(p, "/commande/"); await fillOrder(p); await confirmOrder(p);
    assert((await confirmed(p)) !== number, "un nouvel achat doit donner une nouvelle commande");
  });
});

await test("Total : frais non calculés annoncés, prix changé revu avant d'enregistrer, code tapé sans « Appliquer » pris en compte", async () => {
  await visitor(async (p) => {
    await at(p, "/"); await putCart(p, [{ sku: skuOne, qty: 1 }]); await at(p, "/commande/");
    const price = catalog[skuOne].p / 1000;
    await until(async () => Math.abs((await payable(p)) - price - 9) < 0.001, "total de départ attendu");
    await fillOrder(p);
    // Devis sans réponse : pas de total incomplet, pas d'envoi possible.
    await p.route("**/data/variants.json", (r) => r.abort());
    await p.locator("#f-governorate").selectOption("Sfax");
    await p.getByText("Les frais de livraison n'ont pas pu être calculés.").waitFor();
    assert((await p.locator("aside").innerText()).includes("Total hors livraison") && (await confirmButton(p).isDisabled()), "le total ne doit pas passer pour complet");
    // Le réseau revient, avec un prix qui vient d'augmenter de 5 DT après l'affichage du devis.
    await p.unroute("**/data/variants.json"); await p.locator("aside").getByRole("button", { name: "Réessayer" }).click();
    await until(async () => Math.abs((await payable(p)) - price - 9) < 0.001 && (await confirmButton(p).isEnabled()), "le devis redemandé doit revenir");
    await p.route("**/data/variants.json", (r) => r.fulfill({ json: { ...catalog, [skuOne]: { ...catalog[skuOne], p: catalog[skuOne].p + 5000 } } }));
    await confirmOrder(p); await p.getByText("Le total a changé").waitFor();
    await until(async () => Math.abs((await payable(p)) - price - 14) < 0.001, "le nouveau total doit s'afficher");
    assert(!(await ordersOf(p)).length, "une commande est partie avec un total que le client n'a pas vu");
    await p.getByRole("button", { name: "J'ai un code promo" }).click(); await p.locator("#f-promoCode").fill("essai"); await confirmOrder(p);
    await p.getByText("Ce code promo n'est pas reconnu.").waitFor();
    assert(!(await ordersOf(p)).length, "un code tapé sans « Appliquer » est ignoré sans un mot");
    await p.getByRole("button", { name: "Retirer le code" }).click(); await confirmOrder(p); await confirmed(p);
    assert(Math.abs((await ordersOf(p))[0].total / 1000 - price - 14) < 0.001, "total enregistré différent du total affiché");
  });
});

await test("Appareil partagé : après « Me déconnecter », ni panier, ni favoris, ni dernière commande ; chaque compte retrouve les siens", async () => {
  const cards = await (await fetch(BASE + "/data/cards.json")).json();
  await visitor(async (p) => {
    const account = (id, firstName) => ({ id, email: `${id}@exemple.tn`, password: "motdepasse-solide", firstName, lastName: "Essai", phone: "", marketingEmail: false, marketingWhatsapp: false, verified: true });
    const signIn = async (id) => { await at(p, "/connexion/"); await p.locator("#a-email").fill(`${id}@exemple.tn`); await p.locator("#a-pass").fill("motdepasse-solide"); await p.getByRole("button", { name: "Me connecter" }).click(); await p.waitForURL(/\/compte\/$/); };
    const signOut = async () => { await p.getByRole("button", { name: "Me déconnecter" }).click(); await p.waitForURL(BASE + "/"); };
    const favorites = () => p.evaluate(() => JSON.parse(localStorage.getItem("aura-prefs")).state.favorites.join());
    await at(p, "/"); await p.evaluate((db) => localStorage.setItem("aura-demo", JSON.stringify(db)), { accounts: [account("amira", "Amira"), account("bilel", "Bilel")], favorites: { bilel: [cards[5].id] } });
    await signIn("amira"); await at(p, "/chien/jouets/"); await p.locator("article").first().getByRole("button", { name: /aux favoris/ }).click();
    const hers = await favorites();
    await putCart(p, [{ sku: skuOne, qty: 1 }]); await at(p, "/commande/"); await fillOrder(p); await confirmOrder(p); await confirmed(p);
    await putCart(p, [{ sku: skuTwo, qty: 2 }]); await at(p, "/compte/"); await signOut();
    assert(!(await cartOf(p)).lines.length && (await favorites()) === "", "le panier ou les favoris restent sur l'appareil");
    await at(p, "/commande/confirmation/"); await p.getByText("Aucune commande récente sur cet appareil").waitFor();
    await signIn("bilel"); await until(async () => (await favorites()) === cards[5].id, "Bilel doit retrouver ses favoris, et seulement les siens");
    await signOut(); await signIn("amira"); await until(async () => (await favorites()) === hers, "Amira doit retrouver son favori");
  });
});

await test("Formulaire de commande : gardé d'une page à l'autre, jamais mélangé à l'adresse enregistrée, effacé après la commande", async () => {
  await visitor(async (p) => {
    const value = (id) => p.locator(`#f-${id}`).inputValue();
    await at(p, "/"); await putCart(p, [{ sku: skuOne, qty: 1 }]); await at(p, "/commande/"); await fillOrder(p);
    await p.getByRole("link", { name: "Modifier mon panier" }).last().click(); await p.waitForURL(/\/panier\/$/);
    await p.getByRole("link", { name: "Passer la commande" }).click(); await p.locator("#f-city").waitFor();
    assert((await value("firstName")) === "Olfa" && (await value("city")) === "Hammamet", "un détour par le panier efface la saisie");
    await at(p, "/commande/"); assert((await value("address")) === "12 rue des Jasmins", "un rechargement efface la saisie");
    await p.locator("#f-terms").check(); await confirmOrder(p); await confirmed(p);
    // Cliente connectée, adresse par défaut au nom de sa mère : le destinataire et le téléphone viennent avec la rue.
    await p.evaluate(() => {
      const db = JSON.parse(localStorage.getItem("aura-demo"));
      Object.assign(db, { session: "amira", accounts: [{ id: "amira", email: "amira@exemple.tn", password: "x", firstName: "Amira", lastName: "Essai", phone: "20111222", marketingEmail: false, marketingWhatsapp: false }],
        addresses: { amira: [{ id: "a1", label: "Maman", fullName: "Fatma Ben Salah", phone: "22333444", governorate: "Nabeul", city: "Hammamet", postalCode: "8050", street: "12 rue des Jasmins", isDefault: true }] } });
      localStorage.setItem("aura-demo", JSON.stringify(db));
    });
    await putCart(p, [{ sku: skuTwo, qty: 1 }]); await at(p, "/commande/");
    await until(async () => (await value("address")) === "12 rue des Jasmins", "adresse enregistrée attendue");
    assert([await value("firstName"), await value("lastName"), await value("phone"), await value("email")].join() === "Fatma,Ben Salah,22333444,amira@exemple.tn", "l'adresse de la mère est mêlée au nom de la titulaire");
    // Elle choisit une autre ville, puis revient sur l'onglet (le compte est relu) : rien ne se remplit à sa place.
    await p.locator("#f-governorate").selectOption("Sfax"); for (const id of ["city", "address", "postalCode"]) await p.locator(`#f-${id}`).fill("");
    await p.evaluate(() => window.dispatchEvent(new Event("aura:auth"))); await p.waitForTimeout(400);
    assert([await value("city"), await value("address"), await value("postalCode")].join("") === "", "l'ancienne adresse est réinscrite sous un autre gouvernorat");
  });
});

await test("Panier : un refus est expliqué, sans faux « volumineux » ni sous-total trompeur, aussi dans le panier latéral", async () => {
  await visitor(async (p) => {
    await at(p, "/"); await putCart(p, Object.keys(catalog).slice(0, 31).map((sku) => ({ sku, qty: 1 }))); await at(p, "/panier/");
    await p.getByText("Un panier est limité à 30 lignes.").waitFor();
    assert(!(await p.locator("aside").innerText()).includes("volumineux") && (await payable(p)) > 0, "le récapitulatif donne une explication ou un montant faux");
    // Un article sur deux n'est plus en vente.
    await p.route("**/data/variants.json", (r) => r.fulfill({ json: { ...catalog, [skuTwo]: { ...catalog[skuTwo], off: true } } }));
    await putCart(p, [{ sku: skuOne, qty: 1 }, { sku: skuTwo, qty: 1 }]); await at(p, "/panier/");
    await until(async () => Math.abs((await payable(p)) - catalog[skuOne].p / 1000) < 0.001, "seul l'article en vente doit être compté");
    assert(!(await p.locator("aside").innerText()).includes("volumineux"), "aucun colis volumineux dans ce panier");
    await at(p, "/"); await p.getByRole("button", { name: /^Ouvrir le panier/ }).click();
    const drawer = p.getByRole("dialog", { name: "Votre panier" });
    await drawer.getByText("Cet article n'est plus disponible").waitFor();
    const link = await drawer.getByRole("link", { name: /Passer la commande/ }).innerText();
    assert(Math.abs(num(link) - catalog[skuOne].p / 1000) < 0.001, `le panier latéral compte l'article retiré de la vente : ${link}`);
  });
});

await test("Stockage du navigateur bloqué (cookies refusés) ou plein : la commande aboutit quand même", async () => {
  const blocked = () => { for (const k of ["localStorage", "sessionStorage"]) Object.defineProperty(window, k, { get() { throw new DOMException("Accès refusé", "SecurityError"); } }); };
  const full = () => { Storage.prototype.setItem = () => { throw new DOMException("Stockage plein", "QuotaExceededError"); }; };
  for (const init of [blocked, full]) await visitor(async (p) => {
    const card = (await (await fetch(BASE + "/data/cards.json")).json()).find((c) => c.singleSku === skuOne || (c.singleSku && !c.isVet && c.image));
    await at(p, `/p/${card.slug}/`); await p.getByRole("button", { name: "Ajouter au panier", exact: true }).first().click();
    await p.getByRole("dialog", { name: "Votre panier" }).getByRole("link", { name: /Passer la commande/ }).click();
    await p.locator("#f-city").waitFor(); await fillOrder(p); await confirmOrder(p);
    await confirmed(p); await p.getByRole("heading", { name: "Merci Olfa, votre commande est enregistrée" }).waitFor();
  }, { init });
});

await test("Clavier : le panier latéral et le menu mobile prennent le focus, le gardent, puis le rendent", async () => {
  const inside = (p, name) => p.evaluate((n) => !!document.activeElement.closest(`[role=dialog][aria-label="${n}"]`), name);
  const trapped = async (p, name) => {
    await until(() => inside(p, name), `« ${name} » s'ouvre sans prendre le focus`);
    const first = await p.evaluateHandle(() => document.activeElement);
    await p.keyboard.press("Shift+Tab"); assert((await inside(p, name)) && !(await first.evaluate((el) => el === document.activeElement)), `Maj+Tab sort de « ${name} »`);
    await p.keyboard.press("Tab"); assert(await first.evaluate((el) => el === document.activeElement), `Tab sort de « ${name} »`);
    await p.keyboard.press("Escape"); await p.getByRole("dialog", { name }).waitFor({ state: "detached" });
  };
  await visitor(async (p) => {
    await at(p, "/"); await putCart(p, [{ sku: skuOne, qty: 1 }]); await at(p, "/");
    const open = p.getByRole("button", { name: /^Ouvrir le panier/ });
    await open.focus(); await p.keyboard.press("Enter"); await p.getByRole("dialog", { name: "Votre panier" }).getByRole("link", { name: /Passer la commande/ }).waitFor();
    await trapped(p, "Votre panier"); assert(await open.evaluate((el) => el === document.activeElement), "le focus ne revient pas à l'icône du panier");
  });
  await visitor(async (p) => {
    await at(p, "/"); const open = p.getByRole("button", { name: "Ouvrir le menu des rayons" });
    await open.focus(); await p.keyboard.press("Enter"); await trapped(p, "Rayons");
    assert(await open.evaluate((el) => el === document.activeElement), "le focus ne revient pas au bouton du menu");
  }, { ...devices["iPhone 13"] });
});

await test("Menu des rayons : un clic après le survol garde le menu ouvert ; deux onglets partagent le même panier", async () => {
  await go("/");
  const chat = page.getByRole("navigation", { name: "Rayons" }).getByRole("button", { name: "Chat" });
  await chat.hover();
  await page.locator("#mega-panel").waitFor();
  await chat.click();
  await page.waitForTimeout(300);
  assert(await page.locator("#mega-panel").isVisible(), "le clic a refermé le menu que le survol venait d'ouvrir");
  await chat.click();
  await page.locator("#mega-panel").waitFor({ state: "detached" });
  // Second onglet : un ajout y est fait, le premier onglet le voit.
  const cards = await (await page.request.get(BASE + "/data/cards.json")).json();
  const single = cards.find((c) => c.singleSku && c.image && !c.isVet);
  await page.evaluate(() => localStorage.removeItem("aura-cart"));
  await go("/");
  const other = await desktop.newPage();
  await other.goto(BASE + `/p/${single.slug}/`, { waitUntil: "networkidle" });
  await other.getByRole("button", { name: "Ajouter au panier", exact: true }).click();
  await other.getByRole("dialog", { name: "Votre panier" }).waitFor();
  await until(async () => /1 article/.test((await page.getByRole("button", { name: /^Ouvrir le panier/ }).getAttribute("aria-label")) || ""), "le premier onglet ne voit pas l'article ajouté dans le second");
  await other.close();
  // Troisième onglet, ouvert en arrière-plan : l'article ajouté ailleurs pendant qu'il se charge n'est pas remplacé par le panier d'avant.
  await page.evaluate(() => localStorage.removeItem("aura-cart"));
  const late = await desktop.newPage();
  await late.addInitScript((sku) => {
    const read = Storage.prototype.getItem; let first = true;
    Storage.prototype.getItem = function (key) {
      const value = read.call(this, key);
      if (key === "aura-cart" && first) {
        first = false;   // juste après la première lecture, l'autre onglet range son panier et le navigateur l'annonce
        queueMicrotask(() => {
          const newValue = JSON.stringify({ state: { lines: [{ sku, qty: 1 }] }, version: 0 });
          localStorage.setItem(key, newValue); window.dispatchEvent(new StorageEvent("storage", { key, newValue, storageArea: localStorage }));
        });
      }
      return value;
    };
  }, single.singleSku);
  await late.goto(BASE + "/", { waitUntil: "networkidle" });
  const cart = async () => [await late.evaluate(() => JSON.parse(localStorage.getItem("aura-cart") || "null")?.state.lines.length ?? 0), await late.getByRole("button", { name: /^Ouvrir le panier/ }).getAttribute("aria-label")];
  await until(async () => { const [kept, shown] = await cart(); return (kept === 1 && /1 article/.test(shown || "")) || `${kept} article rangé, « ${shown} »`; }, (last) => `l'onglet ouvert en arrière-plan a remis l'ancien panier (${last})`);
  await late.close();
  await page.evaluate(() => localStorage.removeItem("aura-cart"));
});

await test("Coordonnées : téléphone cliquable, adresse du retrait, itinéraire et photos d'ambiance", async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  try {
    for (const url of ["/contact/", "/retrait-hammamet/"]) {
      await page.goto(BASE + url, { waitUntil: "networkidle" });
      const main = page.locator("main");
      const text = await main.innerText();
      assert(text.includes("Assad Ibn El Fourat") && text.includes("Radisson Blu"), `${url} : l'adresse du point de retrait et son repère doivent être écrits`);
      assert(text.includes("9h à 20h"), `${url} : les horaires du retrait doivent être écrits`);
      assert((await main.locator('a[href="tel:+21628741717"]').count()) >= 1, `${url} : le téléphone doit s'appeler d'un appui, avec l'indicatif`);
      const maps = main.locator('a[href^="https://www.google.com/maps/search/?api=1&query="]').first();
      assert((await maps.getAttribute("target")) === "_blank" && (await maps.getAttribute("rel"))?.includes("noopener"), `${url} : l'itinéraire s'ouvre dans Google Maps, dans un nouvel onglet`);
      const cible = decodeURIComponent((await maps.getAttribute("href")) ?? "");
      assert(cible.endsWith("query=AURA Clinique Vétérinaire Hammamet"), `${url} : l'itinéraire ouvre la fiche de la clinique, où se fait le retrait`);
      assert(/clinique vétérinaire AURA/i.test(text), `${url} : le retrait se fait à la clinique vétérinaire AURA`);
    }
    assert((await page.locator('footer a[href="tel:+21628741717"]').count()) === 1, "le pied de page doit donner le téléphone");
    // Mentions légales : l'adresse du retrait n'est jamais présentée comme un siège social.
    await page.goto(BASE + "/mentions-legales/", { waitUntil: "networkidle" });
    const legal = await page.locator("main").innerText();
    assert(!legal.includes("Siège social") && legal.includes("Point de retrait"), "mentions légales : pas de siège social déduit de l'adresse du retrait");
    // Photos d'ambiance : celles de la boutique (le chat et le chien détourés compris), toutes chargées ; aucune ne vient de la clinique.
    const real = /\/media\/site\/(chat-porte|chien-porte|chat-maison|chien-promenade)(-s)?\.webp$/;
    for (const url of ["/", "/chat/", "/chien/"]) {
      await page.setViewportSize({ width: 1366, height: 850 });
      await page.goto(BASE + url, { waitUntil: "networkidle" });
      await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 400) { window.scrollTo(0, y); await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 80))); } });
      await page.waitForLoadState("networkidle");
      const imgs = await page.locator('img[src*="/media/site/"]').evaluateAll((els) => els.map((el) => ({ src: el.currentSrc || el.src, ok: el.complete && el.naturalWidth > 0, visible: el.getBoundingClientRect().width > 0 })));
      assert(imgs.length >= 1, `${url} : une image d'ambiance attendue`);
      for (const im of imgs) assert(real.test(new URL(im.src).pathname), `${url} : image d'ambiance inattendue ${im.src}`);
      for (const im of imgs.filter((x) => x.visible)) assert(im.ok, `${url} : image non chargée ${im.src}`);
    }
  } finally { await ctx.close(); }
});

await test("Boutique et clinique : lien « La clinique » au menu ; ailleurs, seulement le retrait, la mention obligatoire et le conseil vétérinaire", async () => {
  // La page de la clinique reste accessible depuis le menu et le pied de page de toutes les pages. Dans le contenu des pages,
  // la clinique n'apparaît que de trois façons : comme lieu du retrait (partout), dans la mention obligatoire de la gamme
  // vétérinaire et dans le conseil de la clinique (là où il est question de cette gamme ou de santé, jamais sur l'accueil, qui porte seulement la mention).
  // Aucune photo d'elle, aucune rubrique à son sujet.
  const RETRAIT = /à la clinique vétérinaire AURA|Clinique vétérinaire AURA|à la clinique avec votre numéro/g;
  const MENTION = /Nutrition vétérinaire – sous l.accompagnement d.AURA Clinique Vétérinaire Hammamet\./g;
  const CONSEIL = /L.équipe d.AURA Clinique Vétérinaire Hammamet est disponible pour vous conseiller au 28 741 717\./g;
  // Sur l'accueil : le retrait et la mention obligatoire (blocs « Nutrition vétérinaire »), pas le conseil de la clinique.
  const sansMention = (url, s) => { const t = s.replace(RETRAIT, ""); return url === "/" ? t.replace(MENTION, "") : t.replace(MENTION, "").replace(CONSEIL, ""); };
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 850 } });
  const page = await ctx.newPage();
  try {
    const cards = await (await page.request.get(BASE + "/data/cards.json")).json();
    const vet = cards.find((c) => c.isVet), std = cards.find((c) => !c.isVet);
    const pages = ["/", "/chat/", "/chien/", "/nutrition-veterinaire/", "/chat/alimentation-veterinaire/", "/chien/alimentation-veterinaire/", "/guides/", "/guides/hygiene-dentaire-du-chien/", "/guides/comprendre-la-nutrition-veterinaire/", "/guides/changer-d-aliment-en-7-jours/",
      "/livraison/", "/retrait-hammamet/", "/faq/", "/a-propos/", "/contact/", "/cgv/", "/mentions-legales/", "/confidentialite/", "/retours/", "/panier/", "/trouver-son-alimentation/", "/marques/",
      `/p/${vet.slug}/`, `/p/${std.slug}/`, "/p/virbac-ostopet-aliment-complementaire-chien-et-chat-150-ml/", "/p/charlotte-celya-matelas-dehoussable-pour-chien-80-cm/"];
    for (const url of pages) {
      const r = await page.goto(BASE + url, { waitUntil: "networkidle" });
      assert(served(r), `${url} -> ${r.status()}`);
      const text = sansMention(url, await page.locator("main").innerText());
      const menu = page.locator("header nav[aria-label='Rayons'] a[href$='/clinique/']"), pied = page.locator("footer a[href$='/clinique/']");
      assert((await menu.count()) === 1 && (await menu.isVisible()) && (await menu.innerText()).trim() === "La clinique", `${url} : le lien « La clinique » doit rester dans le menu`);
      assert((await pied.count()) === 1 && (await pied.innerText()).trim() === "La clinique", `${url} : le lien « La clinique » doit rester dans le pied de page`);
      assert(!/clini/i.test(sansMention(url, await page.locator("footer").innerText()).replace(/^La clinique$/m, "")), `${url} : le pied de page ne cite la clinique que par son lien et le retrait`);
      assert(!/clini/i.test(text), `${url} : le texte parle encore de la clinique (« ${(text.match(/.{0,40}clini.{0,30}/i) ?? [""])[0]} »)`);
      const fiche = url.startsWith("/p/") ? cards.find((c) => `/p/${c.slug}/` === url) : null;
      const veto = url === "/nutrition-veterinaire/" || url.endsWith("/alimentation-veterinaire/") || !!fiche?.isVet || (url.startsWith("/guides/") && url !== "/guides/");
      const liens = await page.locator("main a[href*='/clinique']").count();
      assert(veto ? liens === 1 : liens === 0, `${url} : ${liens} lien(s) vers la page clinique (attendu : ${veto ? "un seul, dans le conseil de la clinique" : "aucun"})`);
      if (veto) { assert(CONSEIL.test(await page.locator("main").innerText()), `${url} : le conseil de la clinique doit être proposé`); CONSEIL.lastIndex = 0; }
      assert((await page.locator("img[src*='/media/clinique/'], video[src*='/media/clinique/']").count()) === 0, `${url} : image de la clinique`);
      assert(!/clini/i.test((await page.title()).replace(RETRAIT, "")), `${url} : le titre de la page ne nomme la clinique que pour le retrait`);
      assert(!/Derrière la boutique|boutique associée/i.test(text), `${url} : plus de rubrique sur la clinique`);
    }
    // La mention obligatoire est bien là où la gamme est vendue : son rayon, ses fiches, les conditions de vente.
    for (const url of ["/nutrition-veterinaire/", "/chat/alimentation-veterinaire/", "/chien/alimentation-veterinaire/", `/p/${vet.slug}/`, "/cgv/"]) {
      await page.goto(BASE + url, { waitUntil: "networkidle" });
      assert(MENTION.test(await page.locator("main").innerText()), `${url} : mention obligatoire de la gamme vétérinaire absente`);
      MENTION.lastIndex = 0;
    }
    // Les données chargées à la demande (recherche, cartes) ne nomment pas la clinique non plus.
    for (const f of ["/data/cards.json", "/data/search.json"]) {
      const res = await page.request.get(BASE + f);
      if (res.status() === 200) assert(!/clini/i.test((await res.text()).replace(RETRAIT, "")), `${f} : la clinique est encore citée`);
    }
    // La page clinique, elle, reste telle quelle : son diaporama, son film, ses coordonnées, sans la photo des deux pékinois.
    const r = await page.goto(BASE + "/clinique/", { waitUntil: "networkidle" });
    assert(served(r) && (await page.locator("h1").count()) === 1, "la page clinique doit rester en place");
    const body = await page.locator("main").innerText();
    assert(body.includes("AURA Clinique Vétérinaire Hammamet") && body.includes("28 741 717") && body.includes("Radisson Blu"), "page clinique : nom, téléphone et adresse attendus");
    const srcs = await page.locator("main img").evaluateAll((l) => l.map((i) => i.getAttribute("src") ?? ""));
    assert(srcs.filter((u) => u.includes("/media/clinique/")).length >= 9, "page clinique : ses photos doivent rester");
    assert(!srcs.some((u) => u.includes("pekinois")) && !/pékinois en salle/i.test(await page.content()), "page clinique : la photo des deux pékinois doit avoir disparu");
    assert((await page.locator("video").count()) === 1, "page clinique : le film doit rester");
    assert((await page.request.get(BASE + "/media/clinique/06-pekinois.webp")).status() === 404, "le fichier de la photo retirée ne doit plus être publié");
  } finally { await ctx.close(); }
});

await test("Fiche produit : une vignette par photo réellement différente — une par couleur, une par emballage", async () => {
  // Le catalogue donne une photo par format ; plusieurs formats partagent la même image. Sous la grande photo, chaque image
  // n'apparaît qu'une fois : six couleurs pour la laisse (et non une vignette par largeur), deux emballages pour Royal Canin Sterilised.
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 850 } });
  const page = await ctx.newPage();
  const vignettes = () => page.locator("ul[aria-label='Photos du produit'] img").evaluateAll((l) => l.map((i) => i.getAttribute("src").split("/").pop()));
  const grande = () => page.locator("button[aria-label='Agrandir la photo'] img").evaluate((i) => ({ src: i.getAttribute("src").split("/").pop(), ok: i.complete && i.naturalWidth > 0 }));
  const active = () => page.locator("ul[aria-label='Photos du produit'] button[aria-current='true'] img").evaluateAll((l) => l.map((i) => i.getAttribute("src").split("/").pop()));
  try {
    await page.goto(BASE + "/p/felican-premium-uni-laisse-pour-chien/", { waitUntil: "networkidle" });
    const laisse = await vignettes();
    assert(laisse.length === 6 && new Set(laisse).size === 6, `laisse : six vignettes attendues, une par couleur (${laisse.length})`);
    for (const c of ["fuchsia", "beige", "bleu", "rouge", "vert", "noir"]) assert(laisse.filter((f) => f.includes(`-${c}-`)).length === 1, `laisse : une seule vignette ${c} attendue`);
    // Choisir une autre largeur de la même couleur garde la vignette de cette couleur active, et la grande photo reste chargée.
    for (const format of ["Bleu 2CM", "Bleu 2,5cm", "Rouge 3,8cm"]) {
      await page.getByRole("radio", { name: new RegExp("^" + format) }).click();
      const couleur = format.split(" ")[0].toLowerCase();
      await until(async () => { const g = await grande(); return g.ok && g.src.includes(`-${couleur}-`); }, (v) => `laisse « ${format} » : la grande photo doit montrer la laisse ${couleur}, chargée (${v})`);
      const a = await active();
      assert(a.length === 1 && a[0].includes(`-${couleur}-`), `laisse « ${format} » : la vignette ${couleur} doit être active (${a.join(", ")})`);
    }
    await page.goto(BASE + "/p/royal-canin-sterilised-croquettes-et-patee-pour-chat-sterilise/", { waitUntil: "networkidle" });
    const rc = await vignettes();
    assert(rc.length === 2 && new Set(rc).size === 2, `Royal Canin Sterilised : deux vignettes attendues, une par emballage (${rc.length})`);
    for (const format of ["Sterilized 2 kg", "Sterilized 4 kg", "Sterilised 10 kg"]) {
      await page.getByRole("radio", { name: new RegExp("^" + format) }).click();
      await until(async () => (await grande()).ok, `Royal Canin « ${format} » : la grande photo doit rester affichée`);
      const a = await active();
      assert(a.length === 1 && a[0] === rc[0], `Royal Canin « ${format} » : la vignette du sac Sterilised doit être active (${a.join(", ")})`);
    }
    await page.getByRole("radio", { name: /^Sterilized 7\+/ }).click();
    assert((await active())[0] === rc[1], "Royal Canin Sterilised 7+ : sa propre vignette doit être active");
    // Sur tout le catalogue : aucune fiche ne montre deux fois le même fichier, et chaque vignette existe.
    const jumelles = JSON.parse(readFileSync("data/image-twins.json", "utf8")), catalogue = JSON.parse(readFileSync("data/catalog.json", "utf8")).products, presentes = new Set(Object.keys(JSON.parse(readFileSync("data/images.json", "utf8"))));
    for (const p of catalogue) {
      const montrees = p.gallery.filter((f) => presentes.has(f) && !(f in jumelles.twins) && !(f in jumelles.thumbs));
      assert(new Set(montrees).size === montrees.length, `${p.slug} : une vignette est répétée`);
      if (p.gallery.some((f) => presentes.has(f))) assert(montrees.length >= 1, `${p.slug} : plus aucune vignette`);
      for (const f of p.gallery) for (const cible of [jumelles.twins[f], jumelles.thumbs[f]]) if (cible) assert(p.gallery.includes(cible) && presentes.has(cible), `${p.slug} : ${f} renvoie vers une photo absente de la fiche`);
    }
  } finally { await ctx.close(); }
});

await test("Fiche à nombreux formats, sur téléphone : « Choisissez une option » s'affiche à l'écran ; un format sans photo le dit, sur la fiche et dans le panier", async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  try {
    for (const slug of ["julius-k9-harnais-idc-pour-chien", "felican-premium-uni-laisse-pour-chien"]) {
      await page.goto(`${BASE}/p/${slug}/`, { waitUntil: "networkidle" });
      await page.locator("main").getByRole("button", { name: /^(Choisir|Ajouter au panier)/ }).first().click();
      const message = page.locator("#choix-variante [role=alert]").first();
      await message.waitFor();
      // Visible : sous l'en-tête fixe, au-dessus de la barre d'achat fixe (elle commence vers 713 px sur cet écran).
      let place = null;
      await until(async () => { place = await message.boundingBox(); return !!place && place.y >= 100 && place.y + place.height <= 700; }, () => `${slug} : le message doit rester à l'écran (position : ${JSON.stringify(place)})`);
      assert((await message.innerText()).startsWith("Choisissez"), `${slug} : message attendu`);
    }
    // Harnais « Size 3 bleu » : pas de photo à lui. La fiche garde une photo de la gamme et le dit ; le panier aussi.
    await page.goto(`${BASE}/p/julius-k9-harnais-idc-pour-chien/`, { waitUntil: "networkidle" });
    assert((await page.getByText("Photo d'un autre modèle de la gamme").count()) === 0, "aucune mention tant qu'aucun format n'est choisi");
    await page.getByRole("radio", { name: /^Size 3 bleu/ }).click();
    await page.getByText("Photo d'un autre modèle de la gamme").waitFor();
    assert(!(await page.locator("button[aria-label='Agrandir la photo'] img").getAttribute("alt")).includes("bleu"), "le texte alternatif ne doit pas annoncer un harnais bleu sous une photo qui ne l'est pas");
    await page.getByRole("radio", { name: /^Mini noir/ }).click();
    await until(async () => (await page.getByText("Photo d'un autre modèle de la gamme").count()) === 0, "un format qui a sa photo ne porte pas la mention");
    await page.getByRole("radio", { name: /^Size 3 bleu/ }).click();
    await page.locator("main").getByRole("button", { name: /^Ajouter/ }).first().click();
    await page.goto(BASE + "/panier/", { waitUntil: "networkidle" });
    await page.getByText("Photo d'un autre modèle de la gamme").waitFor();
  } finally { await ctx.close(); }
});

/** Fenêtre où la boutique est reliée à une base simulée (le site construit pour ces essais n'en a pas) : tout y est en stock au prix
 *  du catalogue, sauf ce que dit `etats` par format ou par fiche — une disponibilité, un prix, ou « retiré ». La base répond après `attente`. */
async function boutiqueReliee(options, etats, attente = null) {
  const lire = async (f) => (await fetch(`${BASE}/data/${f}.json`)).json(), formats = await lire("variants");
  const ref = Object.fromEntries((await lire("cards")).map((c) => [c.slug, c.id]));
  const etat = (sku) => { const e = etats[sku] ?? etats[ref[formats[sku].s]]; return { prix: typeof e === "number" ? e : formats[sku].p, dispo: typeof e === "string" ? e : "in_stock" }; };
  const ctx = await browser.newContext(options);
  await ctx.route(/\/_next\/static\/chunks\/[^?]+\.js/, async (r) => {
    try {
      const res = await r.fetch();
      await r.fulfill({ response: res, body: (await res.text()).replace(/\{url:[^,{}]*,anonKey:[^,{}]*\}/, '{url:"https://base.simulee",anonKey:"essai"}') });
    } catch (e) { if (!/disposed|closed/.test(e.message)) throw e; } // la page s'est fermée pendant la lecture d'un fichier : rien à rendre
  });
  await ctx.route("https://base.simulee/**", async (r) => {
    await attente;
    const u = new URL(r.request().url()), vendus = (skus) => skus.map((sku) => [sku, etat(sku)]).filter(([, e]) => e.dispo !== "retiré");
    const json = u.pathname.endsWith("/catalog_live") ? Object.fromEntries(vendus(Object.keys(formats)).map(([sku, e]) => [sku, [e.prix, null, e.dispo, ref[formats[sku].s], null]]))
      : u.pathname.endsWith("/product_variants") ? vendus(u.searchParams.get("sku").slice(4, -1).replace(/"/g, "").split(",")).map(([sku, e]) => ({ sku, price_millimes: e.prix, compare_at_price_millimes: null, availability: e.dispo, max_order_qty: null }))
      : null;
    await r.fulfill({ json, headers: { "access-control-allow-origin": "*" } }).catch(() => {});
  });
  return ctx;
}
const PHONE = { viewport: { width: 390, height: 844 } }, LARGE = { viewport: { width: 1366, height: 850 } };

await test("Disponibilités du moment sur la fiche : article épuisé, format retiré, « À partir de » et choix en rupture", async () => {
  const rouges = Object.fromEntries(["13", "15", "17", "20", "23"].map((n) => [`AURA-0202-${n}`, "out_of_stock"]));
  const ctx = await boutiqueReliee(PHONE, { "AURA-0209": "out_of_stock", "AURA-0196": "unavailable", "AURA-0004": "retiré", "AURA-0317-08": "out_of_stock", "AURA-0317-06": "out_of_stock", ...rouges });
  const p = await ctx.newPage(), main = p.locator("main");
  const fiche = async (slug) => { await p.goto(`${BASE}/p/${slug}/`, { waitUntil: "networkidle" }); };
  const achat = main.getByRole("button", { name: "Ajouter au panier", exact: true });
  try {
    // Aucun format commandable : la fiche dit le même mot que la carte, avant tout choix ; ni bouton, ni barre du téléphone.
    for (const [slug, mot] of [["felican-sleeper-coussin-pour-chien-et-chat", "En rupture"], ["felican-donut-panier-moelleux-pour-chien-et-chat", "Indisponible"]]) {
      await fiche(slug);
      await main.locator("p.badge", { hasText: mot }).waitFor();
      assert(await achat.isDisabled(), `${slug} : rien à ajouter, le bouton doit être inactif`);
      await p.evaluate(() => window.scrollTo(0, 2200)); await p.waitForTimeout(300);
      assert((await p.getByRole("region", { name: "Ajout rapide au panier" }).count()) === 0, `${slug} : pas de barre d'achat sur téléphone`);
    }
    await main.getByRole("radio").first().click();
    await main.getByText("Être prévenu de son retour").waitFor();
    // Format retiré de la vente : il ne reviendra pas, on ne propose pas d'alerte.
    await fiche("8in1-delights-twist-sticks-boeuf-batonnets-torsades-a-macher-pour-chien");
    await main.getByText("N'est plus commercialisé").waitFor();
    assert((await main.getByText("Être prévenu de son retour").count()) === 0 && await achat.isDisabled(), "format retiré : ni alerte, ni achat");
    // « À partir de » et « Le moins cher au kilo » parlent de ce qui peut être commandé : ni du 800 g, ni du 8 kg.
    await fiche("royal-canin-mini-adult-croquettes-et-patee-pour-petit-chien");
    await until(async () => /À partir de\s*100,000/.test(await main.innerText()), "« À partir de » doit ignorer le 800 g en rupture");
    assert(/En rupture/.test(await main.getByRole("radio", { name: /^800 g/ }).innerText()), "le 800 g doit dire « En rupture »");
    assert(/Le moins cher au kilo/.test(await main.getByRole("radio", { name: /^4 kg/ }).innerText()), "le moins cher au kilo est le 4 kg, le 8 kg étant en rupture");
    // Couleur et taille : l'état se lit sur chaque bouton, avec un contraste suffisant.
    await fiche("felican-premium-uni-collier-pour-chien");
    await main.getByRole("radio", { name: "Rouge : en rupture" }).click();
    const tailles = main.getByRole("radiogroup", { name: "Taille ou modèle" }).getByRole("radio");
    assert((await tailles.filter({ hasText: "En rupture" }).count()) === (await tailles.count()), "toutes les tailles du rouge sont en rupture");
    const faible = await tailles.first().evaluate((b) => {
      const lum = (c) => c.match(/[\d.]+/g).slice(0, 3).map((v) => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
      const fond = (e) => { while (/, 0\)$|transparent/.test(getComputedStyle(e).backgroundColor)) e = e.parentElement; return getComputedStyle(e).backgroundColor; };
      return [...b.querySelectorAll("span")].map((e) => { const [x, y] = [lum(getComputedStyle(e).color), lum(fond(e))].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); }).filter((c) => c < 4.5).length || Number(getComputedStyle(b).opacity) < 1;
    });
    assert(!faible, "un format en rupture doit rester lisible (contraste de 4,5 au moins)");
  } finally { await ctx.close(); }
});

await test("Rayon et accueil : ce qui ne peut pas être commandé passe en fin de liste, sans bouger ce que le client a commencé à lire", async () => {
  const etats = { "AURA-0196": "out_of_stock", "AURA-0209": "unavailable", "AURA-0317": "out_of_stock", "AURA-0182": "out_of_stock" };
  const noms = (p) => cardNames(p.locator("main article h3")), couchages = ["Felican Donut", "Felican Sleeper"];
  const enFin = (liste) => couchages.every((n) => liste.slice(-2).some((x) => x.startsWith(n)));
  for (const defile of [false, true]) {
    let repondre; const ctx = await boutiqueReliee(LARGE, etats, new Promise((ok) => { repondre = ok; }));
    const p = await ctx.newPage();
    try {
      await p.goto(BASE + (defile ? "/chien/" : "/chien/couchage/")); await p.waitForTimeout(500);
      const construit = await noms(p);
      if (defile) { await p.evaluate(() => window.scrollTo(0, 700)); await p.waitForTimeout(200); }
      repondre();
      await p.locator("main article", { hasText: "En rupture" }).first().waitFor();
      if (!defile) { await until(async () => enFin(await noms(p)), "les articles non commandables doivent finir en bas du rayon"); continue; }
      assert((await noms(p)).join() === construit.join(), "la liste ne doit pas bouger sous les yeux du client");
      // Le rayon suivant, ouvert par un lien, est rangé d'emblée ; au retour, le premier garde l'ordre déjà vu.
      await p.locator('main a[href$="/chien/couchage/"]').first().click();
      await p.waitForURL(/\/chien\/couchage\//); await p.getByRole("heading", { level: 1, name: /Paniers|Couchage/ }).waitFor();
      await until(async () => enFin(await noms(p)), "rayon ouvert par un lien : les articles non commandables doivent être en bas");
      await p.goBack(); await p.waitForURL(/\/chien\/$/);
      await until(async () => (await noms(p)).join() === construit.join(), "au retour, la liste doit garder l'ordre que le client a vu");
    } finally { await ctx.close(); }
  }
  // Accueil : un article en rupture laisse sa place dans la rangée, qui reste complète.
  const ctx = await boutiqueReliee(LARGE, etats);
  try {
    const p = await ctx.newPage(); await p.goto(BASE + "/", { waitUntil: "networkidle" });
    const rangee = p.getByRole("list", { name: "Produits pour chien" }).locator("article");
    await until(async () => (await rangee.filter({ hasText: "Royal Canin Mini Adult – Croquettes" }).count()) === 0, "un article en rupture ne doit pas rester dans la rangée de l'accueil");
    assert((await rangee.count()) === 10, `la rangée doit rester complète (${await rangee.count()} cartes)`);
  } finally { await ctx.close(); }
});

await test("Assistant : un seul format adapté suffit et la carte dit lequel ; le lien vers le rayon ne mène jamais à une page vide", async () => {
  const ctx = await browser.newContext(LARGE), p = await ctx.newPage();
  const resultats = async (q) => { await p.goto(`${BASE}/trouver-son-alimentation/?${q}`, { waitUntil: "networkidle" }); await p.locator("#t-resultats").waitFor(); return cardNames(p.locator("#contenu article h3")); };
  const carte = (nom) => p.locator("#contenu article", { hasText: nom });
  try {
    // Chaton : plusieurs croquettes Minkas lui conviennent, la liste ne montre qu'elles ; une seule pâtée Miglior Gatto, la carte
    // la nomme et n'ajoute qu'elle.
    await resultats("animal=chat&age=chaton&sterilise=non&type=tout&besoin=aucun");
    await carte("Happy Cat Minkas").getByRole("button", { name: /^Choisir un format/ }).click();
    const choix = p.getByRole("dialog", { name: /^Choisir un format/ }).getByRole("button", { name: /^Ajouter au panier/ });
    await choix.first().waitFor();
    for (const t of await choix.allInnerTexts()) assert(/Kitten|Junior/.test(t), `format inadapté à un chaton : ${t}`);
    await p.keyboard.press("Escape");
    assert((await carte("Miglior Gatto Professional").innerText()).replace(/\s/g, " ").includes("Convient : Junior Veau/Foie"), "la carte doit dire quel format convient");
    await carte("Miglior Gatto Professional").getByRole("button", { name: /, Junior Veau\/Foie, au panier$/ }).click();
    await until(() => p.evaluate(() => JSON.parse(localStorage.getItem("aura-cart")).state.lines.map((l) => l.sku).join() === "AURA-0282-01"), "seul le format adapté va au panier");
    // Animal âgé : les formats « senior » d'une fiche pour adulte sont proposés, jamais les autres.
    assert((await resultats("animal=chat&age=senior&sterilise=non&type=tout&besoin=aucun")).length >= 1, "chat senior : un aliment attendu");
    assert(/Convient\s: [^\n]*Senior/.test(await p.locator("#contenu article").first().innerText()), "chat senior : la carte doit nommer le format senior");
    // Aucun aliment prévu : le lien mène au rayon entier, pas à des filtres qui n'y laissent rien.
    for (const q of ["animal=chat&age=senior&sterilise=oui&type=patees&besoin=aucun", "animal=chien&age=senior&taille=mini&type=patees&besoin=aucun"]) {
      assert((await resultats(q)).length === 0, `${q} : aucun aliment attendu`);
      await p.getByRole("link", { name: "Voir tout le rayon", exact: true }).click();
      await p.waitForURL(/\/alimentation\/patees\/$/); await p.locator("main article").first().waitFor();
    }
  } finally { await ctx.close(); }
});

await test("Même rayon, autre lien : le menu rend la liste entière, le retour rend les filtres ; la liste est dans la page construite", async () => {
  assert((await (await fetch(BASE + "/chien/alimentation/")).text()).split("<article").length > 20, "la page construite doit contenir la liste, avant tout script");
  const ctx = await browser.newContext(LARGE), p = await ctx.newPage();
  const compte = async () => num(await p.locator("main p[aria-live=polite]").innerText()), chiot = p.getByRole("button", { name: "Retirer le filtre Chiot" });
  try {
    await p.goto(BASE + "/", { waitUntil: "networkidle" });
    const lien = p.getByRole("link", { name: /^Chiot \d+$/ }), annonce = num(await lien.innerText());
    await lien.click(); await p.waitForURL(/\/chien\/alimentation\/\?life=chiot/);
    await until(async () => (await compte()) === annonce && (await chiot.count()) === 1, `le rayon filtré doit montrer ${annonce} produits`);
    await p.getByRole("navigation", { name: "Rayons" }).getByRole("button", { name: "Chien" }).click();
    await p.locator("#mega-panel").getByRole("link", { name: "Alimentation", exact: true }).click();
    await p.waitForURL(/\/chien\/alimentation\/$/);
    await until(async () => (await compte()) > annonce && (await chiot.count()) === 0, "le menu doit rendre le rayon entier");
    await p.goBack(); await p.waitForURL(/life=chiot/);
    await until(async () => (await compte()) === annonce && (await chiot.count()) === 1, "le retour arrière doit rendre le filtre");
  } finally { await ctx.close(); }
});

await test("Réseau coupé : la page s'affiche, prévient, et retrouve tout au rechargement (boutons, photos, polices)", async () => {
  const ctx = await browser.newContext(LARGE), p = await ctx.newPage(), scripts = /\/_next\/static\/chunks\/[^?]+\.js/, files = /\/(media|brand|_next\/static\/(chunks\/[^?]+\.js|media))/, perdre = (r) => r.abort();
  const invisibles = () => p.locator(".reveal").evaluateAll((l) => l.filter((e) => getComputedStyle(e).opacity !== "1").length);
  const notice = p.getByRole("alert").filter({ hasText: "Connexion instable" });
  try {
    await ctx.route(files, perdre);
    await p.goto(BASE + "/");
    assert((await p.locator(".reveal").count()) > 10, "l'accueil doit avoir des blocs qui apparaissent au défilement");
    await until(async () => (await invisibles()) === 0, "sans script, aucun bloc ne doit rester invisible", 6000);
    assert(!(await notice.count()), "l'annonce ne doit pas apparaître avant dix secondes");
    await notice.waitFor({ timeout: 12000 });
    await ctx.unroute(files, perdre);
    await notice.getByRole("link", { name: "Réessayer" }).click();
    // Moteur de Safari : un fichier annoncé d'avance (« preload ») et perdu une fois n'y est jamais redemandé.
    await until(async () => (await p.evaluate(() => !!window.next)) && !(await notice.count()), "après « Réessayer », les scripts manquent encore", 8000);
    await p.waitForLoadState("networkidle"); await p.waitForTimeout(3300);
    // Des scripts en retard (machine chargée) laissent tout s'afficher, et c'est voulu : la règle se juge sur un chargement à l'heure.
    for (let i = 0; i < 3 && !(await invisibles()); i++) { await p.reload({ waitUntil: "networkidle" }); await p.waitForTimeout(3300); }
    assert((await invisibles()) > 0, "avec les scripts, les blocs gardent leur apparition au défilement");
    assert(await p.locator("header img").first().evaluate((i) => i.naturalWidth > 0), "le logo n'est pas revenu");
    // Même texte, même largeur que dans un onglet neuf : la police du site est bien là, pas celle d'attente.
    const width = (q) => q.locator("main h2").first().evaluate((h) => { const r = document.createRange(); r.selectNodeContents(h); return Math.round(r.getBoundingClientRect().width); });
    const fresh = await ctx.newPage(); await fresh.goto(BASE + "/", { waitUntil: "networkidle" });
    assert((await width(p)) === (await width(fresh)), "les titres ont gardé la police d'attente"); await fresh.close();
    assert(!(await (await ctx.request.get(BASE + "/")).text()).match(/<link rel="preload" as="(script|image)"/), "des scripts ou des images sont encore annoncés d'avance dans la page");
    await ctx.route(scripts, perdre);
    await p.locator('main a[href$="/trouver-son-alimentation/?animal=chat"]').first().click();
    await p.getByRole("heading", { name: "Cette page n'a pas pu s'afficher" }).waitFor();
    await ctx.unroute(scripts, perdre);
    await p.getByRole("button", { name: "Recharger la page" }).click();
    await p.getByRole("heading", { name: "Quel âge a votre chat ?" }).waitFor();
  } finally { await ctx.close(); }
});

await test("Prix au kilo et au litre : chacun son unité, au prix du moment, sur la fiche et sur la carte", async () => {
  // Royal Canin Mini Adult 8 kg à 372 DT : 46,500 DT le kilo, et le 4 kg (45,000) devient le moins cher.
  const ctx = await boutiqueReliee(LARGE, { "AURA-0317-06": 372000 }), p = await ctx.newPage(), main = p.locator("main");
  try {
    await p.goto(BASE + "/p/rocat-classic-litiere-pour-chat-5-10-ou-15/", { waitUntil: "networkidle" });
    assert(/Le moins cher au litre/.test(await main.getByRole("radio", { name: /^20 L/ }).innerText()) && !/au kilo/.test(await main.getByRole("radiogroup").innerText()), "une litière au litre se compare au litre");
    await p.goto(BASE + "/p/mycat-absorbant-naturel-litiere-pour-chat/", { waitUntil: "networkidle" });
    assert(!/Le moins cher/.test(await main.getByRole("radiogroup").innerText()), "5 kg et 14 L ne se comparent pas");
    await p.goto(BASE + "/chat/litieres-et-accessoires/?tri=nom", { waitUntil: "networkidle" });
    assert(/2,800 DT\/kg/.test(await main.locator("article", { hasText: "MyCAT Absorbant Naturel" }).innerText()), "la carte doit annoncer le prix au kilo du sac de 5 kg");
    await p.goto(BASE + "/chien/alimentation/croquettes/", { waitUntil: "networkidle" });
    await until(async () => /dès 45,000 DT\/kg/.test(await main.locator("article", { hasText: "Royal Canin Mini Adult" }).innerText()), "le prix au kilo de la carte doit suivre le prix du moment");
  } finally { await ctx.close(); }
});

await test("Fiche animal : la taille du chien vient de son poids, une stérilisation inconnue reste à demander", async () => {
  const ctx = await browser.newContext(LARGE), p = await ctx.newPage(), fiche = { breed: "", notes: "", birthDate: `${new Date().getFullYear() - 4}-01-10` };
  await p.addInitScript((pets) => localStorage.setItem("aura-demo", JSON.stringify({ accounts: [{ id: "a1", email: "essai@exemple.tn", firstName: "Amira", lastName: "Test", phone: "", verified: true }], session: "a1", pets: { a1: pets } })),
    [{ ...fiche, id: "p1", name: "Rex", species: "chien", weightKg: 4, sterilised: null }, { ...fiche, id: "p2", name: "Luna", species: "chat", weightKg: 4, sterilised: null }]);
  try {
    await p.goto(BASE + "/", { waitUntil: "networkidle" });
    const rex = p.getByRole("region", { name: "Suggestions pour Rex" }), luna = p.getByRole("region", { name: "Suggestions pour Luna" });
    await rex.waitFor();
    assert((await rex.innerText()).includes("chien, adulte, petite taille"), "la taille déduite du poids doit être dite");
    const noms = await cardNames(rex.locator("article h3"));
    assert(noms.length >= 4 && !noms.some((n) => /maxi|medium|moyen|grand|g[ée]ant/i.test(n)), `aliment d'une autre taille proposé à un chien de 4 kg : ${noms.join(" / ")}`);
    assert(!(await luna.innerText()).includes("stérilisé"), "rien ne doit être supposé de la stérilisation");
    await luna.getByRole("link", { name: "Tout voir" }).click();
    await p.getByRole("heading", { name: "Est-il stérilisé ?" }).waitFor();
  } finally { await ctx.close(); }
});

await test("Clavier et lecteur d'écran : l'assistant et le volet des filtres tiennent le focus, le diaporama n'annonce que ce qu'on demande", async () => {
  const ctx = await browser.newContext(PHONE), p = await ctx.newPage(), actif = (sel) => p.evaluate((s) => !!document.activeElement?.closest(s), sel);
  try {
    // Assistant : la réponse touchée disparaît, le focus passe à la question suivante puis aux résultats.
    await p.goto(BASE + "/trouver-son-alimentation/", { waitUntil: "networkidle" });
    assert(await actif("body") && !(await actif("main h2")), "à l'arrivée, rien ne doit voler le focus");
    await p.getByRole("button", { name: "Un chat" }).press("Enter");
    await until(() => actif("#t-question"), "le focus doit passer à la question suivante");
    // Volet des filtres : le focus y entre, y tourne, et revient au bouton qui l'a ouvert.
    await p.goto(BASE + "/chat/alimentation/", { waitUntil: "networkidle" });
    await p.getByRole("button", { name: /^Filtrer/ }).click();
    await until(() => actif('[role=dialog][aria-label="Filtres"]'), "le focus doit entrer dans le volet");
    await p.keyboard.press("Shift+Tab");
    assert(await p.evaluate(() => /^Voir \d+ produit/.test(document.activeElement.textContent)), "Maj+Tab depuis le premier bouton mène au dernier du volet");
    await p.keyboard.press("Tab");
    assert(await p.evaluate(() => document.activeElement.getAttribute("aria-label") === "Fermer les filtres"), "Tab depuis le dernier bouton revient au premier");
    await p.keyboard.press("Escape");
    await until(() => p.evaluate(() => /^Filtrer/.test(document.activeElement.textContent.trim())), "le focus doit revenir au bouton « Filtrer »");
    // Diaporama de la clinique : le défilement automatique ne parle pas, le bouton si.
    await p.goto(BASE + "/clinique/", { waitUntil: "networkidle" });
    const photos = p.getByRole("group", { name: "La clinique en photos" }), dit = photos.locator("[aria-live]"), compteur = photos.getByText(/^\d+ \/ \d+$/);
    await until(async () => (await compteur.innerText()).startsWith("2"), "le diaporama défile seul", 7000);
    assert((await dit.innerText()) === "", "le défilement automatique ne doit rien annoncer");
    await photos.getByRole("button", { name: "Photo suivante" }).click();
    await until(async () => /^Photo \d+ sur \d+\s: ./.test(await dit.innerText()), "la photo demandée doit être annoncée");
  } finally { await ctx.close(); }
});

await test("Saisies et liens abîmés : code postal incomplet expliqué, filtre inconnu ignoré, lien de retour piégé sans effet", async () => {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 850 } });
  const page = await ctx.newPage();
  const erreurs = [];
  page.on("pageerror", (e) => erreurs.push(e.message));
  try {
    // Un lien de rayon dont le filtre de prix ou le tri n'existent pas : la page s'affiche quand même, en français.
    await page.goto(BASE + "/chat/?price=abc&tri=zzz", { waitUntil: "networkidle" });
    assert((await page.locator("main article").count()) > 0 && erreurs.length === 0, `un filtre inconnu ne doit pas casser le rayon (${erreurs[0] ?? "aucune carte"})`);
    assert(!/couldn.t load|Reload/i.test(await page.locator("body").innerText()), "aucun écran d'erreur en anglais");
    // Code postal : 4 chiffres ou rien. La base refuse le reste : le site le dit sous le champ, avant l'envoi.
    await page.goto(BASE + "/p/royal-canin-sterilised-croquettes-et-patee-pour-chat-sterilise/", { waitUntil: "networkidle" });
    await page.getByRole("radio", { name: /^Sterilised 400 g/ }).click();
    await page.locator("main").getByRole("button", { name: "Ajouter au panier" }).first().click();
    await page.goto(BASE + "/commande/", { waitUntil: "networkidle" });
    await page.locator("#f-postalCode").fill("80");
    await page.locator("main form button[type=submit]").last().click();
    await page.getByText("Le code postal compte 4 chiffres").waitFor();
    await page.locator("#f-postalCode").fill("8050");
    await page.locator("main form button[type=submit]").last().click();
    await until(async () => (await page.getByText("Le code postal compte 4 chiffres").count()) === 0, "un code postal de 4 chiffres est accepté");
    // Un prénom ou une adresse ne porte pas d'adresse de site (ces champs sont repris dans les e-mails) : dit avant l'envoi.
    await page.locator("#f-firstName").fill("Colis bloque http://x.tn");
    await page.locator("#f-address").fill("voir www.exemple.tn pour le plan");
    await page.locator("main form button[type=submit]").last().click();
    await page.getByText("Le prénom ne peut pas contenir d'adresse de site internet.").waitFor();
    await page.getByText("L'adresse ne peut pas contenir d'adresse de site internet.").waitFor();
    await page.locator("#f-firstName").fill("Jean-Marc");
    await page.locator("#f-address").fill("12, rue de l'Hôtel, apt. 3");
    await page.locator("main form button[type=submit]").last().click();
    await until(async () => (await page.getByText("ne peut pas contenir d'adresse de site").count()) === 0, "un vrai prénom et une vraie adresse sont acceptés");
    // Lien de connexion piégé : après la création du compte, on reste sur la boutique.
    for (const piege of ["%2F%5Cexample.org%2Fx", "%2F%09%2Fexample.org%2Fx", "%2F%2Fexample.org%2Fx", "https%3A%2F%2Fexample.org%2Fx"]) {
      const c2 = await browser.newContext({ viewport: { width: 1366, height: 850 } });
      const p = await c2.newPage();
      try {
        await p.goto(`${BASE}/connexion/?mode=inscription&retour=${piege}`, { waitUntil: "networkidle" });
        await p.locator("#a-first").fill("Sami"); await p.locator("#a-last").fill("Test"); await p.locator("#a-email").fill(`retour-${Date.now()}@exemple.tn`); await p.locator("#a-pass").fill("motdepasse-solide");
        await p.getByRole("button", { name: "Créer mon compte" }).click();
        await p.getByRole("heading", { name: "Vérifiez votre adresse e-mail" }).waitFor();
        await p.locator("#a-code").fill("123 456");
        await p.getByRole("button", { name: "Confirmer mon adresse" }).click();
        await p.waitForURL((u) => !u.pathname.includes("/connexion"), { timeout: 8000 });
        assert(new URL(p.url()).host === new URL(BASE).host && bare(new URL(p.url()).pathname).startsWith("/compte"), `retour=${piege} : le client doit arriver sur son compte, pas sur ${p.url()}`);
      } finally { await c2.close(); }
    }
    // Garde-fous lus dans le code, faute de pouvoir les jouer en démonstration (ils ne concernent que la vraie base).
    const api = readFileSync("src/lib/backend/supabase.ts", "utf8").split("\n");
    api.forEach((ligne, i) => {
      if (/\.from\("(orders|pets|addresses|notifications|carts|favorites)"\)\.(select|delete|update)\(/.test(ligne) || /\.from\("(orders)"\)$/.test(ligne.trim()))
        assert((ligne + (api[i + 1] ?? "") + (api[i + 2] ?? "")).includes('.eq("user_id"'), `supabase.ts ligne ${i + 1} : une lecture ou une suppression du compte doit être limitée à la personne connectée`);
    });
    assert(!readFileSync("src/app/admin/commandes/page.tsx", "utf8").includes("Note interne"), "le champ envoyé au client ne doit plus s'appeler « Note interne »");
  } finally { await ctx.close(); }
});

await test("Saisie pendant le chargement : gardée et prise en compte ; la recherche part même sans les scripts", async () => {
  const ctx = await browser.newContext(LARGE), scripts = /\/_next\/static\/chunks\/[^?]+\.js/;
  // Remplit la page avant l'arrivée des scripts, puis les laisse passer.
  const early = async (path, fill) => {
    const p = await ctx.newPage(); let open; const gate = new Promise((ok) => (open = ok));
    await p.route(scripts, async (r) => { await gate; await r.continue(); });
    await p.goto(BASE + path, { waitUntil: "commit" }); await fill(p); open(); await p.waitForLoadState("networkidle");
    return p;
  };
  const search = (p) => p.getByPlaceholder("Rechercher un produit…").locator("visible=true").first();
  try {
    let p = await early("/", async (p) => { await search(p).click(); await search(p).fill("croquettes chat"); });
    await p.getByRole("option").first().waitFor();   // les suggestions sont là : la recherche connaît le texte
    assert((await search(p).inputValue()) === "croquettes chat", "recherche : texte effacé"); await p.close();

    p = await early("/suivi-commande/", async (p) => { await p.locator("#t-number").fill("TEST-261231-0001"); await p.locator("#t-phone").fill("20 123 456"); });
    await p.getByRole("button", { name: "Voir ma commande" }).click(); await p.getByText("Aucune commande ne correspond").waitFor();
    assert((await p.locator("#t-number").inputValue()) === "TEST-261231-0001" && (await p.locator("#t-phone").inputValue()) === "20 123 456", "suivi : le numéro tapé n'est pas celui qui est cherché"); await p.close();

    p = await early("/contact/", async (p) => { await p.locator("#c-name").fill("Test Automatique"); await p.locator("#c-contact").fill("20 123 456"); await p.locator("#c-topic").selectOption("commande"); await p.locator("#c-message").fill("Bonjour, où en est ma commande ?"); });
    await p.locator("#c-order").fill("TEST-261231-0001"); await p.getByRole("button", { name: "Envoyer le message" }).click();
    await p.getByRole("heading", { name: "Message envoyé" }).waitFor(); await p.close();

    p = await early("/infolettre/", async (p) => { await p.locator("#nl-email").fill("essai@exemple.tn"); await p.locator("footer input[type=checkbox]").check(); });
    assert((await p.locator("#nl-email").inputValue()) === "essai@exemple.tn" && (await p.locator("footer input[type=checkbox]").isChecked()), "lettre d'information : saisie perdue"); await p.close();

    // Tri d'un rayon choisi trop tôt : appliqué. Rayon rechargé avec ses filtres : c'est l'adresse qui compte, rien n'est perdu.
    p = await early("/chien/", async (p) => { await p.getByLabel("Trier").selectOption("prix-asc"); });
    await until(async () => /tri=prix-asc/.test(p.url()), "le tri choisi pendant le chargement est ignoré"); await p.close();

    p = await ctx.newPage(); await p.route(scripts, (r) => r.abort()); await p.goto(BASE + "/", { waitUntil: "domcontentloaded" });
    await search(p).fill("litière"); await search(p).press("Enter"); await p.waitForURL(/\/recherche\/\?q=liti%C3%A8re$/);
  } finally { await ctx.close(); }
});

await test("Contact : formulaire avec contrôle du moyen de réponse, puis confirmation d'envoi", async () => {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 850 } });
  const page = await ctx.newPage();
  try {
    await page.goto(BASE + "/contact/", { waitUntil: "networkidle" });
    await page.getByRole("heading", { name: "Écrivez-nous" }).waitFor();
    await page.locator("#c-name").fill("Test Automatique");
    await page.locator("#c-contact").fill("12345");
    await page.locator("#c-message").fill("Bonjour, avez-vous ce produit en sac de 2 kg ?");
    assert((await page.locator("#c-order").count()) === 0, "le numéro de commande ne doit être demandé que pour une commande");
    await page.getByRole("button", { name: "Envoyer le message" }).click();
    await page.getByText("Indiquez un numéro tunisien à 8 chiffres ou une adresse e-mail").waitFor({ timeout: 4000 });
    await page.locator("#c-topic").selectOption("commande");
    await page.locator("#c-order").fill("TEST-261203-0001");
    await page.locator("#c-contact").fill("20 123 456");
    await page.getByRole("button", { name: "Envoyer le message" }).click();
    await page.getByRole("heading", { name: "Message envoyé" }).waitFor({ timeout: 4000 });
    assert((await page.locator("main").innerText()).includes("démonstration"), "en démonstration, il faut dire que rien n'est transmis");
    await page.getByRole("button", { name: "Écrire un autre message" }).click();
    assert((await page.locator("#c-name").inputValue()) === "Test Automatique" && (await page.locator("#c-message").inputValue()) === "", "nouveau message : coordonnées gardées, texte vidé");
  } finally { await ctx.close(); }
});

await test("Annulation par le client : possible avant confirmation, avec retour en arrière, puis définitive", async () => {
  const variants = await (await fetch(BASE + "/data/variants.json")).json();
  const sku = Object.entries(variants).find(([, v]) => v.w && v.w <= 1000)[0];
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 850 } });
  const page = await ctx.newPage();
  try {
    await page.goto(BASE + "/", { waitUntil: "networkidle" });
    await page.evaluate((s) => localStorage.setItem("aura-cart", JSON.stringify({ state: { lines: [{ sku: s, qty: 1 }] }, version: 0 })), sku);
    await page.goto(BASE + "/commande/", { waitUntil: "networkidle" });
    await page.locator("#f-firstName").fill("Annule");
    await page.locator("#f-lastName").fill("Automatique");
    await page.locator("#f-phone").fill("20 765 432");
    await page.locator("#f-governorate").selectOption("Nabeul");
    await page.locator("#f-city").fill("Hammamet");
    await page.locator("#f-address").fill("3 rue des Orangers");
    await page.locator("#f-terms").check();
    await page.getByRole("button", { name: "Confirmer ma commande" }).click();
    await page.waitForURL(/\/commande\/confirmation\//);
    await page.getByText("Numéro de commande").waitFor({ timeout: 15000 });
    const number = (await page.locator("main").innerText()).match(/TEST-\d{6}-\d{4}/)?.[0];
    assert(number, "numéro de commande absent");
    await page.goto(BASE + "/suivi-commande/", { waitUntil: "networkidle" });
    await page.locator("#t-number").fill(number);
    await page.locator("#t-phone").fill("20765432");
    await page.getByRole("button", { name: "Voir ma commande" }).click();
    await page.getByRole("heading", { name: `Commande ${number}` }).waitFor();
    await page.getByRole("button", { name: "Annuler cette commande" }).click();
    await page.getByText(`Annuler la commande ${number} ?`).waitFor();
    await page.getByRole("button", { name: "Non, la garder" }).click();
    await page.getByRole("button", { name: "Annuler cette commande" }).click();
    await page.getByRole("button", { name: "Oui, annuler" }).click();
    await page.getByText("Annulée", { exact: true }).first().waitFor({ timeout: 4000 });
    assert((await page.getByRole("button", { name: "Annuler cette commande" }).count()) === 0, "une commande annulée ne propose plus l'annulation");
    // L'annulation est enregistrée : elle se retrouve en rouvrant le suivi.
    await page.reload({ waitUntil: "networkidle" });
    await page.locator("#t-number").fill(number);
    await page.locator("#t-phone").fill("20765432");
    await page.getByRole("button", { name: "Voir ma commande" }).click();
    await page.getByText("Annulée", { exact: true }).first().waitFor({ timeout: 4000 });
    assert((await page.getByRole("button", { name: "Annuler cette commande" }).count()) === 0, "annulation non conservée");
  } finally { await ctx.close(); }
});

await test("Fiche produit : « Partager » copie l'adresse de la fiche ; l'ajout au panier anime la vignette sans bloquer", async () => {
  const cards = await (await fetch(BASE + "/data/cards.json")).json();
  const single = cards.find((c) => c.singleSku && c.image && !c.isVet);
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 850 }, permissions: ["clipboard-read", "clipboard-write"] });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  try {
    await page.goto(BASE + `/p/${single.slug}/`, { waitUntil: "networkidle" });
    await page.evaluate(() => { try { delete Navigator.prototype.share; } catch {} });
    await page.getByRole("button", { name: "Partager ce produit" }).click();
    await page.getByText("Lien copié").waitFor({ timeout: 3000 });
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    assert(copied === page.url().split("#")[0], "lien copié inattendu : " + copied);
    await page.getByRole("button", { name: "Ajouter au panier" }).first().click();
    await until(async () => (await page.evaluate(() => document.querySelectorAll("body > div[aria-hidden='true'][style*='position: fixed']").length)) === 1, "la vignette animée n'apparaît pas", 1500);
    await page.getByText("Ajouté au panier.").waitFor();
    await until(async () => (await page.evaluate(() => document.querySelectorAll("body > div[aria-hidden='true'][style*='position: fixed']").length)) === 0, "la vignette animée doit disparaître", 3000);
    assert(errors.length === 0, errors.join(" | "));
  } finally { await ctx.close(); }
});

await test("Administration : inaccessible sans base ni compte équipe, et jamais indexée", async () => {
  await go("/admin/");
  const text = await page.locator("body").innerText();
  assert(!/Tableau de bord/.test(text), "le tableau de bord ne doit pas s'afficher sans compte équipe");
  const robots = await (await page.request.get(BASE + "/robots.txt")).text();
  assert(/Disallow:\s*\/(admin|$)/m.test(robots), "robots.txt doit interdire /admin/ : " + robots.slice(0, 80));
});

await test("Accueil : « Notre sélection » est composée par besoin, sans produit de niche ni redite", async () => {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 850 } });
  const page = await ctx.newPage();
  try {
    await page.goto(BASE + "/", { waitUntil: "networkidle" });
    const cards = await (await page.request.get(BASE + "/data/cards.json")).json();
    const row = async (id) => {
      const hrefs = await page.locator(`section:has(#${id}) article a[href*="/p/"]`).evaluateAll((l) => [...new Set(l.map((a) => a.getAttribute("href").replace(/^.*\/p\//, "").replace(/\/$/, "")))]);
      return hrefs.map((slug) => cards.find((c) => c.slug === slug)).filter(Boolean);
    };
    const sel = await row("t-sel"), cat = await row("t-chat"), dog = await row("t-chien");
    assert(sel.length === 10 && cat.length === 10 && dog.length === 10, `dix produits par rangée attendus (${sel.length}, ${cat.length}, ${dog.length})`);
    // La sélection couvre les besoins de base, pour les deux animaux.
    const has = (list, path) => list.some((c) => c.category.startsWith(path));
    for (const path of ["chat/alimentation/croquettes", "chien/alimentation/croquettes", "chat/litieres-et-accessoires", "chien/colliers-harnais-et-laisses", "chat/friandises", "chien/friandises", "hygiene-et-soins/"])
      assert(has(sel, path), `« Notre sélection » : il manque le besoin « ${path} »`);
    assert(new Set(sel.map((c) => c.category)).size >= 9, "« Notre sélection » : une fiche par besoin, pas deux fois le même rayon");
    assert(sel.filter((c) => c.species.includes("chat")).length >= 5 && sel.filter((c) => c.species.includes("chien")).length >= 5, "« Notre sélection » : autant pour le chat que pour le chien");
    // Rien de niche : ni aliment de race, ni aliment vétérinaire ou diététique, ni oiseaux, ni cage, ni matériel de dressage.
    const NICHE = /Berger Allemand|Bouledogue|Persan|Labrador|Golden|Rottweiler|diététique|Manchette|motivation|oiseaux|rongeurs|Chatière|Cage métal/i;
    for (const c of [...sel, ...cat, ...dog]) assert(!NICHE.test(c.name) && !c.isVet && c.image, `produit de niche ou sans photo dans une rangée de l'accueil : ${c.name}`);
    assert(cat.every((c) => c.species.includes("chat")) && dog.every((c) => c.species.includes("chien")), "chaque rangée ne montre que des produits de son animal");
    const all = [...sel, ...cat, ...dog].map((c) => c.id);
    assert(new Set(all).size >= all.length - 2, "les trois rangées de l'accueil ne se répètent pas");
    assert((await page.locator("section:has(#t-sel)").innerText()).includes("Les indispensables du quotidien"), "la sélection explique ce qu'elle réunit");
    // Dans les rayons, le tri « Notre sélection » fait passer les aliments pour tous avant les aliments de race.
    await page.goto(BASE + "/chien/alimentation/croquettes/", { waitUntil: "networkidle" });
    const premiers = (await cardNames(page.locator("#contenu article h3"))).slice(0, 4);
    assert(premiers.length === 4 && !premiers.some((n) => NICHE.test(n)), `rayon croquettes chien : les premiers produits doivent convenir à tous (${premiers.join(" / ")})`);
  } finally { await ctx.close(); }
});

await test("Friandises : pas de prix au kilo ; les croquettes le gardent", async () => {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 850 } });
  const page = await ctx.newPage();
  try {
    const AU_KILO = /DT\s*\/\s*(kg|L)\b/;
    const cards = await (await page.request.get(BASE + "/data/cards.json")).json();
    const treats = cards.filter((c) => c.category.includes("friandises"));
    assert(treats.length >= 20 && treats.every((c) => c.unitPriceMin == null), "une friandise porte encore un prix au kilo dans les données");
    for (const url of ["/chien/friandises-et-os-a-macher/", "/chat/friandises/", `/p/${treats[0].slug}/`, `/p/${treats[treats.length - 1].slug}/`]) {
      const r = await page.goto(BASE + url, { waitUntil: "networkidle" });
      assert(served(r), `${url} -> ${r.status()}`);
      const text = await page.locator("main").innerText();
      assert(!AU_KILO.test(text), `${url} : un prix au kilo est encore affiché (« ${(text.match(/.{0,30}DT\s*\/\s*(kg|L)/) ?? [""])[0]} »)`);
    }
    await page.goto(BASE + "/chien/alimentation/croquettes/", { waitUntil: "networkidle" });
    assert(AU_KILO.test(await page.locator("main").innerText()), "les croquettes doivent garder leur prix au kilo");
  } finally { await ctx.close(); }
});

// Lenis se charge une fois la page au repos : la classe « lenis » sur <html> dit qu'il est en place.
const smoothReady = (p) => p.waitForFunction(() => document.documentElement.classList.contains("lenis"), null, { timeout: 10000 });
const scrollTop = (p) => p.evaluate(() => Math.round(scrollY));

await test("Changer de page : la fiche ouverte au milieu d'une liste s'affiche depuis le haut, le retour replace la liste", async () => {
  for (const [name, opts] of [["ordinateur", { viewport: { width: 1366, height: 768 } }], ["téléphone", devices["iPhone 13"]]]) {
    const ctx = await browser.newContext(opts); const p = await ctx.newPage();
    try {
      await p.goto(BASE + "/chien/", { waitUntil: "networkidle" });
      // un produit au milieu de l'écran, loin de l'en-tête et de la barre du bas
      await p.locator('main article a[href*="/p/"]').nth(9).evaluate((l) => l.scrollIntoView({ block: "center", behavior: "instant" }));
      await p.waitForTimeout(200);
      const before = await scrollTop(p);
      assert(before > 500, `${name} : la liste devait être défilée (${before})`);
      await p.locator('main article a[href*="/p/"]').nth(9).click();
      await p.waitForURL(/\/p\//);
      await p.locator("main h1").waitFor();
      await p.waitForTimeout(150);
      const early = await scrollTop(p);
      await p.waitForTimeout(900);
      const late = await scrollTop(p);
      assert(early === 0 && late === 0, `${name} : la fiche s'ouvre à ${early} puis ${late} px du haut (le titre passe sous l'en-tête)`);
      await p.goBack(); await p.waitForURL(/\/chien\//);
      await until(async () => Math.abs((await scrollTop(p)) - before) < 5, (last) => `${name} : au retour, la liste n'est pas replacée à ${before} px (${last})`);
    } finally { await ctx.close(); }
  }
});

await test("Défilement adouci : molette progressive, élan coupé par un clic, page immobile sous le panier, listes internes libres", async () => {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } }); const p = await ctx.newPage();
  try {
    await p.addInitScript(() => localStorage.setItem("aura-cart", JSON.stringify({ state: { lines: ["AURA-0323-01", "AURA-0323-02", "AURA-0323-03", "AURA-0077-01", "AURA-0077-02", "AURA-0077-03", "AURA-0325-01"].map((sku) => ({ sku, qty: 1 })) }, version: 0 })));
    await p.goto(BASE + "/chien/", { waitUntil: "networkidle" }); await smoothReady(p);
    await p.mouse.move(700, 450);
    const path = p.evaluate(() => new Promise((res) => { const seen = new Set(), t0 = performance.now(); (function f(t) { seen.add(Math.round(scrollY)); t - t0 < 1500 ? requestAnimationFrame(f) : res([...seen]); })(t0); }));
    await p.mouse.wheel(0, 600);
    const seen = await path;
    assert(seen.length > 2 && Math.abs(Math.max(...seen) - 600) <= 2, `la molette doit mener à 600 px par étapes : ${seen.join(" ")}`);

    // une touche pressée pendant l'élan compte, elle aussi : 600 + 300 (molette) + une page (87,5 % de l'écran)
    await p.mouse.wheel(0, 300); await p.keyboard.press("PageDown");
    await until(async () => Math.abs((await scrollTop(p)) - 1572) <= 2, (last) => `la touche « page suivante » est ignorée pendant l'élan (${last})`);
    await p.keyboard.press("Home"); await until(async () => (await scrollTop(p)) === 0, "la touche « début » ne ramène pas en haut");
    await p.mouse.wheel(0, 600); await until(async () => Math.abs((await scrollTop(p)) - 600) <= 1, "retour à 600 px"); await p.waitForTimeout(500);

    // panier ouvert : la page dessous ne bouge pas, la liste du panier défile, puis tout repart
    await p.locator("header [data-cart-target]").locator("visible=true").first().click();
    await p.getByRole("dialog", { name: "Votre panier" }).waitFor(); await p.waitForTimeout(500);
    await p.mouse.move(300, 400); await p.mouse.wheel(0, 900); await p.waitForTimeout(500);
    assert(Math.abs((await scrollTop(p)) - 600) <= 2, `la page défile sous le panier (${await scrollTop(p)})`);
    await p.mouse.move(1150, 400); await p.mouse.wheel(0, 250); await p.waitForTimeout(400);
    assert((await p.locator("[data-cart-panel] ul").first().evaluate((l) => l.scrollTop)) > 100, "la liste du panier ne défile pas");
    await p.keyboard.press("Escape"); await p.getByRole("dialog", { name: "Votre panier" }).waitFor({ state: "detached" });
    await p.mouse.move(700, 450); await p.mouse.wheel(0, 300);
    await until(async () => Math.abs((await scrollTop(p)) - 900) <= 2, "la page reste bloquée après la fermeture du panier");

    // élan en cours : la page suivante n'en hérite pas
    await p.mouse.wheel(0, 1500);
    await p.locator('main article a[href*="/p/"]').nth(20).evaluate((l) => l.click());
    await p.waitForURL(/\/p\//); await p.locator("main h1").waitFor(); await p.waitForTimeout(700);
    assert((await scrollTop(p)) === 0, `l'élan de la page précédente emmène la fiche à ${await scrollTop(p)} px`);
  } finally { await ctx.close(); }
});

await test("Défilement adouci : le sommaire d'un guide mène à la bonne partie et la repère, les bandeaux suivent ; rien au doigt ni en « animations réduites »", async () => {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } }); const p = await ctx.newPage();
  try {
    await p.goto(BASE + "/guides/", { waitUntil: "networkidle" });
    const guide = bare(await p.locator('main a[href*="/guides/"]').first().getAttribute("href"));
    await p.goto(BASE + guide, { waitUntil: "networkidle" }); await smoothReady(p);
    const entry = p.locator('nav[aria-labelledby="g-sommaire"] a').nth(2), id = (await entry.getAttribute("href")).slice(1);
    await entry.click();
    const head = await p.locator("header").first().evaluate((h) => h.getBoundingClientRect().bottom);
    await until(async () => { const top = await p.evaluate((x) => document.getElementById(x).getBoundingClientRect().top, id); return top >= head && top < head + 80; }, `la partie « ${id} » n'arrive pas sous l'en-tête`);
    await until(async () => (await entry.getAttribute("aria-current")) === "true", "le sommaire ne repère pas la partie lue");
    await p.goto(BASE + "/", { waitUntil: "networkidle" }); await smoothReady(p);
    const rate = () => p.evaluate(() => document.querySelector(".marquee ul").getAnimations()[0].playbackRate);
    await p.mouse.move(700, 300); await p.mouse.wheel(0, 900);
    await until(async () => (await rate()) > 1, "le bandeau n'accélère pas avec la page", 1500);
    await until(async () => (await rate()) === 1, "le bandeau ne reprend pas son allure");
  } finally { await ctx.close(); }
  for (const [name, opts] of [["téléphone", devices["iPhone 13"]], ["animations réduites", { viewport: { width: 1366, height: 768 }, reducedMotion: "reduce" }]]) {
    const c = await browser.newContext(opts); const q = await c.newPage();
    await q.goto(BASE + "/chien/", { waitUntil: "networkidle" }); await q.waitForTimeout(3000);
    assert(!(await q.evaluate(() => document.documentElement.classList.contains("lenis"))), `${name} : le défilement d'origine doit rester en place`);
    await c.close();
  }
});

await test("Préchargement : une liste ne demande aucune page d'avance ; s'arrêter sur un lien prépare la sienne", async () => {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } }); const p = await ctx.newPage();
  try {
    const asked = []; p.on("request", (r) => { if (/__next[^/]*\.txt/.test(r.url())) asked.push(new URL(r.url()).pathname); });
    await p.goto(BASE + "/chien/", { waitUntil: "networkidle" });
    for (let i = 0; i < 4; i++) { await p.mouse.wheel(0, 700); await p.waitForTimeout(200); }
    await p.waitForTimeout(1500);   // fin de l'élan
    assert(asked.length <= 6, `${asked.length} fichiers préchargés sans intention d'ouvrir une page`);   // quelques cartes passent sous la souris
    const link = p.locator('main article a[href*="/p/"]').nth(3);
    const target = new URL(await link.evaluate((l) => { l.scrollIntoView({ block: "center", behavior: "instant" }); return l.href; })).pathname;
    await p.waitForTimeout(300);
    await link.hover();
    await until(async () => asked.some((u) => u.startsWith(target)), `la page ${target} n'est pas préparée quand la souris s'arrête sur son lien`);
  } finally { await ctx.close(); }
});

await test("Réseau lent : l'appui sur un lien montre tout de suite un filet d'attente, retiré quand la page arrive", async () => {
  const ctx = await browser.newContext(devices["iPhone 13"]); const p = await ctx.newPage();
  try {
    await p.goto(BASE + "/", { waitUntil: "networkidle" });
    const waiting = () => p.evaluate(() => document.documentElement.hasAttribute("data-nav-pending"));
    assert(!(await waiting()), "le filet d'attente est affiché sans raison");
    await p.route(/\.txt(\?|$)/, async (r) => { await new Promise((ok) => setTimeout(ok, 4000)); await r.continue().catch(() => {}); });
    await p.locator('main a[href$="/chien/"]').first().tap();
    await until(waiting, "rien ne montre que l'appui a compté", 1000);
    await until(async () => { const drawn = await p.evaluate(() => new DOMMatrix(getComputedStyle(document.body, "::after").transform).a); return (drawn > 0.1 && drawn < 1) || drawn; }, (last) => `le filet n'avance pas (${last})`, 3500);   // la page met quatre secondes à venir : le filet a le temps d'avancer, même sur une machine lente
    await p.waitForURL(/\/chien\//); await p.locator("main h1").waitFor();
    await until(async () => !(await waiting()), "le filet d'attente reste après l'arrivée de la page");
  } finally { await ctx.close(); }
});

const TOUCH = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
/** Fait défiler la page comme un doigt : par petits pas, une image à la fois. */
const glisse = (p, total) => p.evaluate(async (d) => { const pas = Math.sign(d) * 40; for (let fait = 0; Math.abs(fait) < Math.abs(d); fait += pas) { window.scrollBy({ top: pas, behavior: "instant" }); await new Promise((ok) => requestAnimationFrame(ok)); } await new Promise((ok) => setTimeout(ok, 400)); }, total);
const calques = (p) => p.evaluate(() => [...document.body.children].filter((e) => e.style.position === "fixed" && e.style.zIndex === "29").length);

await test("Accueil, les deux portes : visibles dès l'ouverture sur tous les écrans, chacune mène à son rayon, rien ne reste par-dessus la page", async () => {
  for (const [w, h] of [[390, 844], [360, 740], [1024, 768], [1280, 720], [1366, 768], [1920, 1080]]) {
    const ctx = await browser.newContext(w < 900 ? { ...TOUCH, viewport: { width: w, height: h } } : { viewport: { width: w, height: h } }), p = await ctx.newPage();
    try {
      await p.goto(BASE + "/", { waitUntil: "networkidle" }); await p.waitForTimeout(1200);
      const r = await p.evaluate(() => {
        const menu = document.querySelector("header").getBoundingClientRect().bottom, bas = [...document.querySelectorAll("nav")].filter((n) => getComputedStyle(n).position === "fixed" && n.offsetHeight).map((n) => n.getBoundingClientRect().top)[0] ?? innerHeight;
        return { bas, menu, portes: [...document.querySelectorAll("[data-porte]")].map((d) => { const e = d.querySelector(".porte-nom"), i = d.querySelector("img"), b = e.getBoundingClientRect(); return { nom: e.textContent.trim(), fin: b.bottom, coupe: e.scrollWidth > e.clientWidth + 1, tete: i.getBoundingClientRect().top, photo: i.complete && i.naturalWidth > 0, mene: d.pathname }; }) };
      });
      assert(r.portes.length === 2 && r.portes.every((d) => d.photo), `${w} × ${h} : deux portes, avec leur animal`);
      for (const d of r.portes) {
        assert(d.fin <= r.bas, `${w} × ${h} : « ${d.nom} » est sous l'écran (${Math.round(d.fin)} px pour ${Math.round(r.bas)})`);
        assert(!d.coupe, `${w} × ${h} : « ${d.nom} » est coupé`);
        assert(d.tete >= r.menu - 1, `${w} × ${h} : ${d.nom}, la tête de l'animal passe sous le menu`);
      }
    } finally { await ctx.close(); }
  }
  const ctx = await browser.newContext(TOUCH), p = await ctx.newPage();
  try {
    for (const [animal, titre] of [["chat", "Tout pour votre chat"], ["chien", "Tout pour votre chien"]]) {
      await p.goto(BASE + "/", { waitUntil: "networkidle" });
      await p.locator(`[data-porte="${animal}"]`).tap();
      await p.waitForURL(new RegExp(`/${animal}/$`));
      await p.getByRole("heading", { level: 1, name: titre }).waitFor();
      await until(async () => (await calques(p)) === 0, `${animal} : la couleur de la porte reste sur la page`);
      assert(await p.evaluate(() => scrollY) === 0, `${animal} : la page du rayon doit s'ouvrir en haut`);
      const libre = await p.locator("main article a").first().evaluate((a) => { a.scrollIntoView({ block: "center" }); const b = a.closest("article").getBoundingClientRect(), t = document.elementFromPoint(b.left + b.width / 2, b.top + 40); return !!t && a.closest("article").contains(t); });
      assert(libre, `${animal} : quelque chose couvre les produits après l'ouverture`);
    }
    // Page longue à venir : la couleur se retire d'elle-même, l'accueil reste utilisable, et la page finit par arriver.
    await p.goto(BASE + "/", { waitUntil: "networkidle" });
    await p.route(/\.txt(\?|$)/, async (r) => { await new Promise((ok) => setTimeout(ok, 4000)); await r.continue(); });
    await p.locator('[data-porte="chat"]').tap();
    await until(async () => (await calques(p)) > 0, "la porte ne s'ouvre pas", 1500);
    await until(async () => (await calques(p)) === 0, "page lente : la couleur reste à l'écran", 4500);
    await p.waitForURL(/\/chat\/$/);
  } finally { await ctx.close(); }
  // « Animations réduites » : le lien ouvre la page, sans aucun calque. Nouvel onglet demandé : l'accueil ne bouge pas.
  for (const reducedMotion of ["reduce", "no-preference"]) {
    const ctx2 = await browser.newContext({ viewport: { width: 1366, height: 850 }, reducedMotion }), q = await ctx2.newPage();
    try {
      await q.goto(BASE + "/", { waitUntil: "networkidle" });
      await q.evaluate(() => { window.poses = 0; new MutationObserver((l) => l.forEach((m) => m.addedNodes.forEach((n) => { if (n.style?.zIndex === "29") window.poses++; }))).observe(document.body, { childList: true }); });
      if (reducedMotion === "reduce") { await q.locator('[data-porte="chien"]').click(); await q.waitForURL(/\/chien\/$/); }
      else if (ENGINE === "chromium") { const [onglet] = await Promise.all([ctx2.waitForEvent("page"), q.locator('[data-porte="chien"]').click({ modifiers: ["ControlOrMeta"] })]); await onglet.close(); }
      assert((await q.evaluate(() => window.poses)) === 0, reducedMotion === "reduce" ? "« animations réduites » : la porte ne doit pas s'animer" : "nouvel onglet : la porte ne doit pas s'ouvrir sur l'accueil");
    } finally { await ctx2.close(); }
  }
});

/** Part des points qui changent entre deux photos d'écran, dans une bande horizontale (0 en haut, 1 en bas). */
const changement = (p, a, b, haut, bas) => p.evaluate(async ([x, y, h0, h1]) => {
  const lire = async (s) => { const i = new Image(); i.src = "data:image/png;base64," + s; await i.decode(); const c = new OffscreenCanvas(i.width, i.height).getContext("2d"); c.drawImage(i, 0, 0); return c.getImageData(0, 0, i.width, i.height); };
  const A = await lire(x), B = await lire(y); let n = 0, t = 0;
  for (let k = Math.round(A.height * h0) * A.width * 4; k < Math.round(A.height * h1) * A.width * 4; k += 4, t++) if (Math.abs(A.data[k] - B.data[k]) + Math.abs(A.data[k + 1] - B.data[k + 1]) + Math.abs(A.data[k + 2] - B.data[k + 2]) > 24) n++;
  return (100 * n) / t;
}, [a.toString("base64"), b.toString("base64"), haut, bas]);
await test("Accueil, les deux portes vivantes : en descendant ils rentrent et la porte se ferme, en remontant ils ressortent ; la page ne s'arrête jamais ; seule la tête tourne ; rien en « animations réduites »", async () => {
  const etat = (p) => p.evaluate(() => [...document.querySelectorAll(".portes > .porte")].map((d) => ({ bouge: d.hasAttribute("data-bouge"), taille: +d.style.getPropertyValue("--taille") || 1, battant: Math.abs(parseFloat(d.style.getPropertyValue("--battant")) || 0), porte: getComputedStyle(d.querySelector(".porte-battant")).visibility, vus: [...d.querySelectorAll(".porte-vue > *")].filter((e) => getComputedStyle(e).visibility === "visible").length })));
  const dehors = (l) => l.every((d) => !d.bouge && d.porte === "hidden" && d.vus === 1), dedans = (l) => l.every((d) => d.bouge && d.battant === 0 && Math.abs(d.taille - 0.58) < 0.01 && d.porte === "visible" && d.vus === 1);
  const quand = (p, bon, quoi) => until(async () => { const l = await etat(p); return bon(l) || JSON.stringify(l); }, (l) => `${quoi} (${l})`, 7000), // Trois images dessinées à chaque position : sur une machine lente, la page n'en saute aucune.
    va = (p, y) => p.evaluate((v) => new Promise((fini) => { scrollTo({ top: v, behavior: "instant" }); let n = 3; const image = () => (n-- ? requestAnimationFrame(image) : fini()); image(); }), y);
  for (const [nom, opts] of [["téléphone", { ...TOUCH, viewport: { width: 390, height: 664 } }], ["ordinateur", { viewport: { width: 1366, height: 768 } }]]) {
    const ctx = await browser.newContext(opts), p = await ctx.newPage();
    try {
      await p.goto(BASE + "/", { waitUntil: "networkidle" }); await p.waitForTimeout(2500); await quand(p, dehors, `${nom}, à l'arrivée : ils doivent être dehors, porte ouverte`);
      // La page avance toujours d'autant que le doigt ou la molette : rien ne la retient.
      const haut = () => p.evaluate(() => document.querySelector(".portes").getBoundingClientRect().top), depart = await haut();
      for (const y of [60, 140, 230, 400]) { await va(p, y); await p.waitForTimeout(60); const ecart = depart - (await haut()) - y; assert(Math.abs(ecart) <= 1, `${nom} : à ${y} px, l'accueil est retenu de ${Math.round(-ecart)} px`); }
      await va(p, 140); await quand(p, dehors, `${nom}, en remontant : ils doivent ressortir`); await va(p, 190); await quand(p, dedans, `${nom}, en descendant : ils doivent rentrer et la porte se fermer`);
      assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${nom} : la porte élargit la page`);
      const libres = await p.evaluate(() => [...document.querySelectorAll(".porte-nom")].map((n) => { const r = n.getBoundingClientRect(); return [0.1, 0.5, 0.9].every((k) => { const e = document.elementFromPoint(r.left + r.width * k, r.top + r.height / 2); return e && n.contains(e); }); }));
      assert(libres.every(Boolean), `${nom} : porte fermée, le nom d'un rayon est couvert`);
      await va(p, 130); await quand(p, dehors, `${nom}, en remontant un peu : la porte doit s'ouvrir et ils doivent ressortir`);
      await va(p, 190); await quand(p, dedans, `${nom} : en redescendant, ils doivent rentrer de nouveau`);
      if (nom === "ordinateur") {
        // La bande des promesses défile toujours, même sous la souris.
        const bande = await p.locator(".marquee").first().boundingBox(); await p.mouse.move(600, bande.y + bande.height / 2); await p.waitForTimeout(150);
        const x = () => p.evaluate(() => document.querySelector(".marquee > ul").getBoundingClientRect().left), x0 = await x(); await p.waitForTimeout(500); assert(x0 - (await x()) > 3, "la bande s'arrête sous la souris");
        // Une souris posée sur une porte, ou juste à côté, ne la retient pas : le défilement passe d'abord. La porte qu'on désigne ensuite (la souris bouge dessus) s'ouvre.
        for (const [porte, ou] of [["chat", 0.5], ["chien", 1.06]]) {
          await va(p, 0); const r = await p.locator(`[data-porte="${porte}"]`).boundingBox(), ici = [r.x + r.width * ou, r.y + r.height * 0.5]; await p.mouse.move(...ici); await quand(p, dehors, "ordinateur, en haut : ils doivent être dehors");
          await va(p, 60); await va(p, 150); await quand(p, dedans, `ordinateur, souris posée près de la porte du ${porte} : ils doivent rentrer quand même`);
          if (ou < 1) { await p.mouse.move(ici[0] + 30, ici[1] + 10, { steps: 4 }); await until(async () => !(await etat(p))[0].bouge, "ordinateur : la porte désignée doit s'ouvrir", 4000); }
        }
        // Seule la tête suit la souris : le corps ne change pas d'un point.
        await va(p, 0); await p.mouse.move(700, 100); await quand(p, dehors, "ordinateur, en haut : ils doivent ressortir");
        if (await p.evaluate(() => !!document.createElement("canvas").getContext("webgl"))) {
          const r = await p.locator(".portes").boundingBox(), clip = { x: r.x, y: r.y - r.height * 0.16, width: r.width, height: r.height * 1.16 };
          await p.mouse.move(r.x - 300, r.y + 120, { steps: 3 }); await p.waitForTimeout(1300); const gauche = await p.screenshot({ clip });
          await p.mouse.move(r.x + r.width + 30, r.y + 120, { steps: 3 }); await p.waitForTimeout(1300); const droite = await p.screenshot({ clip });
          const [tetes, corps] = [await changement(p, gauche, droite, 0, 0.3), await changement(p, gauche, droite, 0.52, 0.97)];
          assert(tetes > 8 && corps < 0.05, `la tête doit tourner seule : ${tetes.toFixed(1)} % de changement en haut, ${corps.toFixed(2)} % sur le corps`);
        }
        await va(p, 120); await quand(p, dedans, "ordinateur : ils doivent rentrer avant le clic");
      }
      await p.locator('[data-porte="chien"] .porte-nom').click(); await p.waitForURL(/\/chien\/$/); await until(async () => (await calques(p)) === 0, `${nom} : la couleur de la porte reste sur la page`);
    } finally { await ctx.close(); }
  }
  const ctx = await browser.newContext({ ...LARGE, reducedMotion: "reduce" }), p = await ctx.newPage();
  try {
    await p.goto(BASE + "/", { waitUntil: "networkidle" }); await p.waitForTimeout(800); await va(p, 200); await p.waitForTimeout(600);
    assert(dehors(await etat(p)) && !(await p.locator(".en-relief").count()), "« animations réduites » : porte ouverte, animal immobile");
  } finally { await ctx.close(); }
});

/** Ce qu'un téléphone montre vraiment à l'ouverture, barres du navigateur affichées : iPhone récents, grand iPhone, Android courants, iPhone SE. */
const VISIBLES = [[390, 664], [430, 739], [412, 727], [360, 640], [375, 553]];
await test("Téléphone, barres du navigateur affichées : les portes et leur nom, les premiers produits d'un grand rayon, le prix et le bouton d'une fiche se voient sans défiler", async () => {
  await Promise.all(VISIBLES.map(async ([width, height]) => {
    const ctx = await browser.newContext({ ...TOUCH, viewport: { width, height } }), p = await ctx.newPage();
    // Le bandeau « Version de test » n'existe pas sur le vrai site : une règle de style le cache (retiré de la page, il revient sur un appareil lent).
    await ctx.addInitScript(() => { const s = new CSSStyleSheet(); s.replaceSync("#version-de-test { display: none !important }"); document.adoptedStyleSheets = [s]; });
    // `bas` : haut de la barre du bas.
    const voir = async (url) => {
      await p.goto(BASE + url, { waitUntil: "networkidle" });
      await p.evaluate(() => document.fonts.ready.then(() => true)); await p.waitForTimeout(1000);
      return p.evaluate(() => {
        const fin = (e) => e?.getBoundingClientRect().bottom ?? Infinity, barres = [...document.querySelectorAll("nav, [aria-label='Ajout rapide au panier']")].filter((n) => getComputedStyle(n).position === "fixed" && n.offsetHeight);
        return { bas: Math.min(...barres.map((n) => n.getBoundingClientRect().top)), noms: [...document.querySelectorAll(".porte-nom")].map(fin), produit: document.querySelector("main article")?.getBoundingClientRect().top, h1: fin(document.querySelector("h1")), prix: fin(document.querySelector("h1")?.nextElementSibling), photo: fin(document.querySelector("[data-fly-source]")), acheter: [...document.querySelectorAll("[aria-label='Ajout rapide au panier'] button")].map((b) => b.textContent.trim()).join() };
      });
    };
    const ici = `${width} × ${height}`;
    try {
      for (const url of ["/", "/trouver-son-alimentation/"]) { const r = await voir(url); assert(r.noms.length === 2 && r.noms.every((y) => y <= r.bas), `${ici}, ${url} : le nom des portes finit à ${r.noms.map(Math.round)} px, la barre du bas commence à ${Math.round(r.bas)}`); }
      // Sur l'iPhone SE, le premier écran d'un rayon s'arrête au tri : les produits suivent.
      for (const url of ["/chat/", "/chien/"]) { const r = await voir(url); assert(height < 600 || r.produit + 50 <= r.bas, `${ici}, ${url} : premier produit à ${Math.round(r.produit)} px pour ${Math.round(r.bas)}`); }
      const f = await voir("/p/royal-canin-mini-adult-croquettes-et-patee-pour-petit-chien/");
      assert(f.h1 < f.bas && f.prix < f.bas && f.acheter === "Choisir", `${ici}, fiche : nom, prix et bouton d'achat (${Math.round(f.prix)} px pour ${Math.round(f.bas)}, « ${f.acheter} »)`);
      assert(height < 600 || f.photo <= f.bas, `${ici}, fiche : la photo finit à ${Math.round(f.photo)} px pour ${Math.round(f.bas)}`);
    } finally { await ctx.close(); }
  }));
});

await test("Une journée avec lui : le défilement fait avancer l'heure, les boutons et le clavier mènent au bon moment ; au doigt, la rangée glisse ; sans script, tout est là", async () => {
  const ctx = await browser.newContext(LARGE), p = await ctx.newPage();
  const droit = (i) => p.evaluate((k) => { const l = document.querySelectorAll(".jour-moment")[k], b = l.getBoundingClientRect(), h = [...document.querySelectorAll(".jour-heures > button")].findIndex((x) => x.hasAttribute("aria-current")); return Math.abs(b.left) < 2 && Math.abs(b.right - document.documentElement.clientWidth) < 2 && h === k; }, i);
  try {
    await p.goto(BASE + "/", { waitUntil: "networkidle" }); await p.waitForTimeout(800);
    const [debut, course] = await p.evaluate(() => { const s = document.querySelector(".jour"), c = document.querySelector(".jour-cadre"); return [s.getBoundingClientRect().top + scrollY - parseFloat(getComputedStyle(c).top), s.offsetHeight - c.offsetHeight]; });
    assert(course > 600, "sur ordinateur, la scène doit rester à l'écran pendant le défilement");
    for (const i of [0, 1, 2, 3]) {
      await p.evaluate((y) => window.scrollTo({ top: y, behavior: "instant" }), debut + (course * i) / 3);
      await until(() => droit(i), `moment ${i + 1} : il doit être seul à l'écran, son heure marquée`, 3000);
      const coupe = await p.evaluate((k) => { const c = document.querySelector(".jour-cadre").getBoundingClientRect(); return [...document.querySelectorAll(".jour-moment")[k].querySelectorAll("p, h3, a, img")].filter((e) => { const b = e.getBoundingClientRect(); return b.top < c.top - 1 || b.bottom > c.bottom + 1; }).map((e) => e.textContent || "photo"); }, i);
      assert(!coupe.length, `moment ${i + 1} : coupé par la scène (${coupe.join(", ")})`);
    }
    await until(() => p.locator("#t-jour").evaluate((h) => getComputedStyle(h).color === "rgb(255, 249, 243)"), "la nuit, le texte doit devenir clair");
    await p.getByRole("button", { name: "11 h, la litière" }).click();
    await until(() => droit(1), "le bouton « 11 h » doit amener à la litière", 4000);
    await p.locator(".jour-moment").nth(2).getByRole("link").first().focus();
    await until(() => droit(2), "au clavier, le moment du lien visé doit venir à l'écran", 4000);
  } finally { await ctx.close(); }
  const doigt = await browser.newContext(TOUCH), q = await doigt.newPage();
  try {
    await q.goto(BASE + "/", { waitUntil: "networkidle" });
    await q.locator(".jour-piste").scrollIntoViewIfNeeded(); await q.waitForTimeout(500);
    assert(await q.evaluate(() => { const r = document.querySelector(".jour-piste"); return r.scrollWidth > r.clientWidth * 2 && document.querySelector(".jour").offsetHeight < 900; }), "au doigt : une rangée qui glisse, sans longue scène à traverser");
    await q.getByRole("button", { name: "21 h, le repos" }).tap();
    await until(() => q.evaluate(() => document.querySelectorAll(".jour-heures > button")[3].hasAttribute("aria-current") && document.querySelector(".jour").hasAttribute("data-nuit")), "au doigt : le bouton « 21 h » doit amener à la nuit", 4000);
    await until(async () => { const b = await q.locator(".jour-moment").nth(3).boundingBox(); return (b.x >= 0 && b.x + b.width <= 391) || `${Math.round(b.x)} à ${Math.round(b.x + b.width)} px`; }, (ou) => `au doigt : le dernier moment doit être entier (${ou})`);
  } finally { await doigt.close(); }
  const sans = await browser.newContext({ ...LARGE, javaScriptEnabled: false }), n = await sans.newPage();
  try {
    await n.goto(BASE + "/"); assert((await n.locator(".jour-moment h3").count()) === 4 && await n.locator(".jour-moment").first().isVisible(), "sans script, les quatre moments restent dans la page");
  } finally { await sans.close(); }
});

await test("Téléphone : l'en-tête se retire quand on descend, revient dès qu'on remonte, et reste tant qu'on cherche ; une seule barre en bas sur une fiche", async () => {
  const ctx = await browser.newContext(TOUCH), p = await ctx.newPage(), entete = () => p.evaluate(() => { const b = document.querySelector("header").getBoundingClientRect(); return [Math.round(b.top), Math.round(b.bottom)]; });
  try {
    await p.goto(BASE + "/chien/", { waitUntil: "networkidle" });
    assert(!(await p.getByText("Livraison partout en Tunisie", { exact: true }).first().isVisible()), "hors de l'accueil, la barre d'annonce laisse la place aux produits");
    await glisse(p, 900); assert((await entete())[1] <= 0, `en descendant, l'en-tête doit se retirer (${await entete()})`);
    await glisse(p, -80); assert((await entete())[0] === 0, `en remontant, l'en-tête doit revenir (${await entete()})`);
    await p.getByRole("combobox").locator("visible=true").first().fill("croquettes"); await p.getByRole("option").first().waitFor();
    await glisse(p, 400); assert((await entete())[1] > 0, "pendant une recherche, l'en-tête et ses suggestions doivent rester");
    await p.goto(BASE + "/p/royal-canin-mini-adult-croquettes-et-patee-pour-petit-chien/", { waitUntil: "networkidle" });
    const barres = () => p.evaluate(() => [...document.querySelectorAll("body *")].filter((e) => getComputedStyle(e).position === "fixed" && e.offsetHeight > 30 && e.offsetWidth > 300 && Math.abs(e.getBoundingClientRect().bottom - innerHeight) < 2).length);
    await p.getByRole("region", { name: "Ajout rapide au panier" }).waitFor();
    assert((await barres()) === 1, `fiche produit : ${await barres()} barres en bas de l'écran`);
  } finally { await ctx.close(); }
});

await test("Fiche produit sur téléphone : nom, prix et formats dès l'ouverture ; ce qu'on peut commander d'abord, du plus petit au plus grand ; vignette entière", async () => {
  const slug = "royal-canin-mini-adult-croquettes-et-patee-pour-petit-chien";
  const ctx = await boutiqueReliee({ ...TOUCH }, { "AURA-0317-02": "out_of_stock", "AURA-0317-05": "out_of_stock" }), p = await ctx.newPage();
  const formats = async () => (await p.locator('main [role="radiogroup"] [role="radio"] > span > span:first-child').allInnerTexts()).map((t) => t.trim());
  try {
    await p.goto(`${BASE}/p/${slug}/`, { waitUntil: "networkidle" });
    const bar = p.getByRole("region", { name: "Ajout rapide au panier" }); await bar.waitFor();
    const fin = (await bar.boundingBox()).y, sous = async (l, quoi) => { const b = await l.boundingBox(); assert(b && b.y + Math.min(b.height, 30) <= fin, `${quoi} doit se voir sans défiler`); };
    await sous(p.getByRole("heading", { level: 1 }), "le nom"); await sous(p.locator("main").getByText("À partir de").first(), "le prix"); await sous(p.locator('main [role="radio"]').first(), "le premier format");
    await until(async () => (await formats()).join(" | ") === "800 g | 8+ 2 kg | Sterilised 3 kg | 8 kg | 2 kg | 4 kg", async () => "ordre des formats");
    const cadre = await p.locator('ul[aria-label="Photos du produit"]').evaluate((u) => { const a = u.getBoundingClientRect(), b = u.querySelector('[aria-current="true"]').getBoundingClientRect(); return [b.left - a.left, b.top - a.top, a.bottom - b.bottom]; });
    assert(cadre.every((d) => d >= 2), `le cadre de la vignette choisie est coupé (${cadre.map(Math.round)})`);
    // Le choix rapide suit le même ordre.
    await bar.getByRole("button", { name: "Choisir" }).click();
    const volet = p.getByRole("dialog", { name: /^Choisir un format/ }); await until(async () => (await volet.locator("li button").count()) === 6, "les six formats sont attendus dans la liste");
    const noms = (await volet.locator("li button > span:nth-of-type(1)").allInnerTexts()).map((t) => t.trim());
    assert(noms.slice(0, 4).join(" | ") === "800 g | 8+ 2 kg | Sterilised 3 kg | 8 kg", `choix rapide : ordre ${noms.join(" | ")}`);
  } finally { await ctx.close(); }
  // Le client a déjà choisi quand les disponibilités arrivent : sa liste ne bouge plus sous son doigt.
  let repondre; const lent = await boutiqueReliee({ ...TOUCH }, { "AURA-0317-08": "out_of_stock" }, new Promise((ok) => { repondre = ok; })), q = await lent.newPage();
  try {
    await q.goto(`${BASE}/p/${slug}/`, { waitUntil: "domcontentloaded" });
    await q.waitForFunction(() => Object.keys(document.querySelector('main [role="radio"]') ?? {}).some((k) => k.startsWith("__react")));
    const lus = async () => (await q.locator('main [role="radiogroup"] [role="radio"] > span > span:first-child').allInnerTexts()).join(" | ");
    const avant = await lus(); await q.getByRole("radio", { name: /^4 kg/ }).tap(); repondre();
    await q.getByRole("radio", { name: /^800 g/ }).getByText("En rupture").waitFor();
    assert((await lus()) === avant, "la liste a bougé après le choix du client");
  } finally { await lent.close(); }
});

await test("Rayons : chaque rubrique a sa vitrine ou sa petite porte, son produit en grand, entier, au milieu ; aucun mot coupé en deux ; les produits se voient dès l'ouverture ; dans les cartes, le produit remplit sa photo et rien ne se chevauche", async () => {
  const racines = ["/", "/chat/", "/chien/", "/oiseaux-et-rongeurs/", "/hygiene-et-soins/", "/sante/", "/transport/"];
  await Promise.all([[390, 844], [820, 1180], [1024, 768], [1280, 800], [1440, 900]].map(async ([width, height]) => {
    const ctx = await browser.newContext({ viewport: { width, height } }), p = await ctx.newPage();
    try {
      for (const url of racines) {
        await p.goto(BASE + url, { waitUntil: "networkidle" }); await p.evaluate(() => document.fonts.ready.then(() => true));
        const fautes = await p.evaluate(async () => {
          const l = [], coupes = (e) => { const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT); let t; while ((t = w.nextNode())) for (const m of t.data.matchAll(/[^\s\u00a0’'-]+/g)) { const r = document.createRange(); r.setStart(t, m.index); r.setEnd(t, m.index + m[0].length); if (new Set([...r.getClientRects()].map((c) => Math.round(c.top))).size > 1) l.push(`« ${m[0]} » coupé`); } };
          const cadres = [...document.querySelectorAll(".petite-porte, .vitrine-niche")];
          for (const d of cadres) {
            const i = d.querySelector("img"); i.loading = "eager"; await i.decode().catch(() => l.push("photo absente"));
            const a = d.getBoundingClientRect(), b = i.getBoundingClientRect(), k = Math.min(b.width / i.naturalWidth, b.height / i.naturalHeight), nom = d.parentElement.innerText.split("\n")[0];
            if (Math.abs(a.left + a.width / 2 - b.left - b.width / 2) > 1.5) l.push(`${nom} : photo décentrée de ${Math.round(b.left + b.width / 2 - a.left - a.width / 2)} px`);
            if (b.bottom > a.bottom + 1 || b.left < a.left - 1 || b.right > a.right + 1) l.push(`${nom} : photo coupée par son cadre`);
            const part = Math.max(i.naturalWidth * k / a.width, i.naturalHeight * k / a.height); if (part < 0.72) l.push(`${nom} : produit trop petit (${Math.round(part * 100)} % de son cadre)`);
            coupes(d.parentElement);
          }
          return { l, portes: cadres.length, produit: document.querySelector("main article")?.getBoundingClientRect().top };
        });
        assert(fautes.portes > 0 && !fautes.l.length, `${url} à ${width} px : ${fautes.portes} portes ; ${fautes.l.slice(0, 3).join(", ")}`);
        if ((url === "/chat/" || url === "/chien/") && width !== 1024) assert(fautes.produit < height - 60, `${url} à ${width} px : premier produit à ${Math.round(fautes.produit)} px, sous l'écran`);
      }
    } finally { await ctx.close(); }
  }));
  // Cartes : d'un fabricant à l'autre, le produit prend la même place (la vignette est recadrée) ; cœur, balance et pastilles ne se touchent pas.
  await Promise.all([390, 768, 1024, 1366].map(async (width) => {
    const ctx = await browser.newContext({ viewport: { width, height: 900 } }), p = await ctx.newPage();
    try {
      for (const url of ["/chien/gamelles-et-distributeurs/", "/nutrition-veterinaire/", "/"]) {
        await p.goto(BASE + url, { waitUntil: "networkidle" }); await p.evaluate(() => document.fonts.ready.then(() => true));
        const { petits, chocs, vus } = await p.evaluate(async () => {
          const cartes = [...document.querySelectorAll("main article")].filter((a) => a.querySelector(".bg-frame > img")).slice(0, 12), petits = [], chocs = [], N = 140, toile = Object.assign(document.createElement("canvas"), { width: N, height: N }), c = toile.getContext("2d", { willReadFrequently: true });
          for (const a of cartes) {
            const i = a.querySelector(".bg-frame > img"), nom = a.querySelector("h3").innerText.slice(0, 40); i.loading = "eager"; await i.decode();
            c.fillStyle = "#fff"; c.fillRect(0, 0, N, N); const k = N / Math.max(i.naturalWidth, i.naturalHeight); c.drawImage(i, 0, 0, i.naturalWidth * k, i.naturalHeight * k);
            const d = c.getImageData(0, 0, N, N).data, x = new Set(), y = new Set(); for (let n = 0; n < N * N; n++) if (Math.min(d[n * 4], d[n * 4 + 1], d[n * 4 + 2]) < 236) { x.add(n % N); y.add(Math.floor(n / N)); }
            if (Math.max(x.size, y.size) / N < 0.72) petits.push(`${nom} (${Math.round((Math.max(x.size, y.size) / N) * 100)} %)`);
            const R = [...a.querySelectorAll("button[aria-pressed], .badge")].map((e) => e.getBoundingClientRect()).filter((r) => r.width); R.forEach((r, n) => R.slice(n + 1).forEach((q) => { if (r.right > q.left && r.left < q.right && r.bottom > q.top && r.top < q.bottom) chocs.push(nom); }));
          }
          return { petits, chocs, vus: cartes.length };
        });
        assert(vus > 3 && petits.length <= 1 && !chocs.length, `${url} à ${width} px, ${vus} cartes : produits trop petits ${petits.join(", ") || "aucun"} ; pastilles qui se touchent ${chocs.join(", ") || "aucune"}`);
      }
    } finally { await ctx.close(); }
  }));
  // Menu : l'animal ne passe ni sur le texte, ni sur la flèche.
  const ctx = await browser.newContext(LARGE), p = await ctx.newPage();
  try {
    await p.goto(BASE + "/marques/", { waitUntil: "networkidle" });
    for (const nom of ["Chat", "Chien"]) {
      await p.getByRole("navigation", { name: "Rayons" }).getByRole("button", { name: nom }).click();
      const ecart = await p.locator("#mega-panel a", { hasText: `Tout pour votre ${nom.toLowerCase()}` }).evaluate((a) => a.querySelector("img").getBoundingClientRect().left - Math.max(...[...a.querySelectorAll(":scope > span:not([aria-hidden])")].map((s) => { const r = document.createRange(); r.selectNodeContents(s); return Math.max(...[...r.getClientRects()].map((c) => c.right)); })));
      assert(ecart >= 0, `menu ${nom} : l'animal couvre le texte de ${Math.round(-ecart)} px`);
      await p.keyboard.press("Escape");
    }
  } finally { await ctx.close(); }
});

await test("Images : les réponses de l'assistant, les 38 marques et « Qui sommes-nous » ont leurs photos, et des chiffres tirés du catalogue", async () => {
  const ctx = await browser.newContext(TOUCH), p = await ctx.newPage();
  const chargees = async (zone, n, quoi) => { await p.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 500) { scrollTo(0, y); await new Promise((ok) => setTimeout(ok, 40)); } scrollTo(0, 0); }); await until(async () => { const l = await p.locator(`${zone} img`).evaluateAll((i) => i.filter((x) => x.getBoundingClientRect().width > 0).map((x) => x.complete && x.naturalWidth > 0)); return l.length >= n && l.every(Boolean); }, `${quoi} : ${n} photos attendues, toutes chargées`); };
  try {
    for (const [q, n, quoi] of [["", 2, "assistant, première question"], ["?animal=chat", 4, "assistant, âge du chat"], ["?animal=chien&age=adulte", 4, "assistant, taille du chien"], ["?animal=chien&age=adulte&taille=mini", 5, "assistant, type d'aliment"]]) { await p.goto(`${BASE}/trouver-son-alimentation/${q}`, { waitUntil: "networkidle" }); await chargees('section[aria-labelledby="t-question"]', n, quoi); }
    await p.goto(BASE + "/marques/", { waitUntil: "networkidle" }); await chargees("main ul", 38, "marques");
    const vues = await p.locator("main ul img").evaluateAll((l) => l.map((i) => i.getAttribute("src"))); assert(new Set(vues).size === vues.length && !vues.some((v) => v.includes("photo-a-venir")), "marques : chacune sa photo, sans image d'attente");
    await p.goto(BASE + "/a-propos/", { waitUntil: "networkidle" }); await chargees("main", 4, "« Qui sommes-nous »");
    const fiches = (await (await p.request.get(BASE + "/data/cards.json")).json()).length, chiffres = await p.locator("main dl dd").allInnerTexts();
    assert(chiffres.join(" ") === `${fiches} ${vues.length} 24`, `« Qui sommes-nous » : chiffres ${chiffres.join(", ")} pour ${fiches} fiches et ${vues.length} marques`);
  } finally { await ctx.close(); }
});

await browser.close();
console.log(results.join("\n"));
console.log(`\n${results.length - failures}/${results.length} tests réussis`);
// Hors de test() : chaque tranche a son propre navigateur, donc sa propre liste d'erreurs à contrôler.
console.log(consoleErrors.length ? `Erreurs JavaScript pendant le parcours (${consoleErrors.length}) :\n  ${consoleErrors.slice(0, 6).join("\n  ")}` : "Aucune erreur JavaScript pendant le parcours.");
if (failed.length) console.log(`À rejouer : ${failed.join(" ")}`);   // lu par tests/e2e.sh
process.exit(consoleErrors.length ? 2 : failures ? 1 : 0);
