// Contrôle d'un site déjà en ligne (adresse d'essai ou adresse publique), SANS rien écrire dans la base :
// aucune commande, aucun compte, aucun message. On vérifie ce que l'hébergement peut casser : adresses, fichiers,
// page 404, en-têtes, redirections, puis l'affichage et les gestes sans conséquence (menu, recherche, panier).
//   BASE=https://test.aura-petshop.com node tests/essai-en-ligne.mjs [dossier de captures]
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = (process.env.BASE || "").replace(/\/$/, ""), shots = process.argv[2];
if (!/^https:\/\//.test(BASE)) { console.error("BASE=https://… attendu"); process.exit(2); }
const INDEXABLE = process.env.INDEXABLE === "1";
let ok = 0, ko = 0;
const test = async (name, fn) => { try { await fn(); ok++; console.log("  ok   " + name); } catch (e) { ko++; console.log("  FAIL " + name + "\n       " + String(e.message ?? e).split("\n").slice(0, 3).join(" ").slice(0, 600)); } };
const assert = (c, m) => { if (!c) throw new Error(m); };
const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
const browser = await chromium.launch(proxy ? { proxy: { server: proxy } } : {});
const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 } });
const api = ctx.request;
const head = async (path, opt = {}) => { const r = await api.get(BASE + path, { maxRedirects: 0, failOnStatusCode: false, timeout: 30000, ...opt }); return r; };

let urls = [];
await test("plan du site : lisible, à la bonne adresse", async () => {
  const xml = await (await head("/sitemap.xml")).text();
  urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  assert(urls.length > 600, `${urls.length} adresses seulement`);
  assert(urls.every((u) => u.startsWith(BASE + "/")), "adresse d'un autre site dans le plan : " + urls.find((u) => !u.startsWith(BASE + "/")));
});
await test("toutes les pages du plan répondent (aucune page manquante sur le serveur)", async () => {
  assert(urls.length, "plan du site non lu : aucune page contrôlée");
  // Au rythme d'une visite, pas d'une attaque : au-delà, la protection de l'hébergeur bloque le contrôle (429, puis plus de réponse).
  const bad = []; const queue = [...urls];
  await Promise.all(Array.from({ length: 2 }, async () => { for (let u; (u = queue.shift());) { const r = await api.get(u, { maxRedirects: 0, failOnStatusCode: false, timeout: 30000 }); if (r.status() !== 200) bad.push(`${r.status()} ${u.slice(BASE.length)}`); await new Promise((ok) => setTimeout(ok, 200)); } }));
  assert(!bad.length, `${bad.length} page(s) en défaut : ${bad.slice(0, 8).join(" ; ")}`);
});
await test("pages hors plan (panier, commande, compte, connexion, suivi, administration) : présentes", async () => {
  for (const p of ["/panier/", "/commande/", "/compte/", "/connexion/", "/suivi-commande/", "/favoris/", "/recherche/", "/comparer/", "/admin/", "/admin/commandes/"]) { const r = await head(p); assert(r.status() === 200, `${r.status()} ${p}`); }
});
await test("adresse sans barre finale : renvoyée vers la bonne page ; adresse inconnue : vraie page 404 du site", async () => {
  const r = await api.get(BASE + "/livraison", { failOnStatusCode: false }); assert(r.status() === 200 && r.url().endsWith("/livraison/"), `${r.status()} ${r.url()}`);
  const n = await head("/cette-page-n-existe-pas/"); assert(n.status() === 404, "statut " + n.status());
  assert(/AURA PET SHOP/.test(await n.text()), "la page 404 n'est pas celle du site");
});
await test("sécurité : dossier technique non servi, en-têtes de protection, HTTPS imposé", async () => {
  for (const p of ["/.git/config", "/.git/HEAD", "/.htaccess"]) { const r = await head(p); assert([403, 404].includes(r.status()), `${p} répond ${r.status()}`); }
  const h = (await head("/")).headers();
  assert(h["x-content-type-options"] === "nosniff" && /SAMEORIGIN/i.test(h["x-frame-options"] ?? ""), "en-têtes de protection absents");
  assert(/max-age=\d+/.test(h["strict-transport-security"] ?? ""), "HSTS absent");
});
await test(INDEXABLE ? "moteurs de recherche : site ouvert" : "moteurs de recherche : site fermé (robots.txt, balise et en-tête)", async () => {
  const robots = await (await head("/robots.txt")).text(), home = await head("/"), html = await home.text();
  if (INDEXABLE) { assert(!/Disallow: \/\s*$/m.test(robots) && !/noindex/.test(html), "le site est encore fermé"); return; }
  assert(/Disallow: \/\s*$/m.test(robots), "robots.txt n'interdit pas tout"); assert(/<meta name="robots" content="noindex/.test(html), "balise noindex absente");
  assert(/noindex/.test(home.headers()["x-robots-tag"] ?? ""), "en-tête X-Robots-Tag absent");
});
await test("fichiers : images, données et polices servis, avec mise en cache", async () => {
  const cards = await (await head("/data/variants.json")).json(); const first = Object.values(cards).find((v) => v.i);
  for (const p of [`/media/p/s/${first.i.replace(/\.[^.]+$/, "")}.webp`, "/data/search.json", "/icon.png", "/manifest.webmanifest"]) { const r = await head(p); assert(r.status() === 200, `${r.status()} ${p}`); }
  const img = await head(`/media/p/${first.i.replace(/\.[^.]+$/, "")}.webp`); assert(/image\/webp/.test(img.headers()["content-type"]) && /max-age=\d{5,}/.test(img.headers()["cache-control"] ?? ""), "image : type ou cache inattendu " + JSON.stringify([img.headers()["content-type"], img.headers()["cache-control"]]));
});

const watch = (page, seen) => { page.on("pageerror", (e) => seen.push("JavaScript : " + e.message)); page.on("response", (r) => { const u = r.url(); if (r.status() >= 400 && (u.startsWith(BASE) || /supabase\.co/.test(u))) seen.push(`${r.status()} ${u.replace(BASE, "").slice(0, 90)}`); }); page.on("requestfailed", (r) => { if (r.url().startsWith(BASE) && !/ERR_ABORTED/.test(r.failure()?.errorText ?? "")) seen.push(`échec ${r.url().replace(BASE, "").slice(0, 80)}`); }); };
const products = urls.filter((u) => u.includes("/p/")).map((u) => u.slice(BASE.length));
const PAGES = ["/", "/chien/", "/chat/alimentation/croquettes/", "/nutrition-veterinaire/", "/marques/", "/marques/royal-canin/", "/promotions/", "/guides/", "/trouver-son-alimentation/", "/livraison/", "/retrait-hammamet/", "/faq/", "/contact/", "/a-propos/", "/clinique/", "/cgv/", "/mentions-legales/", "/confidentialite/", "/retours/", "/suivi-commande/", "/connexion/", "/panier/", "/infolettre/",
  ...[3, 77, 190, 311, 420, products.length - 3].map((i) => products[i])];
for (const [kind, viewport] of [["ordinateur", { width: 1366, height: 900 }], ["téléphone", { width: 390, height: 844 }]]) {
  await test(`${kind} : ${PAGES.length} pages s'affichent sans erreur, sans image cassée, sans débordement`, async () => {
    const page = await (await browser.newContext({ viewport })).newPage(); const seen = []; watch(page, seen); const bad = [];
    for (const p of PAGES) {
      seen.length = 0;
      await page.goto(BASE + p, { waitUntil: "networkidle", timeout: 45000 });
      const r = await page.evaluate(() => ({ h1: document.querySelectorAll("h1").length, wide: document.documentElement.scrollWidth - window.innerWidth, broken: [...document.images].filter((i) => i.complete && i.naturalWidth === 0 && i.loading !== "lazy").map((i) => i.currentSrc.slice(-50)) }));
      if (r.h1 !== 1) bad.push(`${p} : ${r.h1} titre(s) principal(aux)`); if (r.wide > 1) bad.push(`${p} : déborde de ${r.wide} px`); if (r.broken.length) bad.push(`${p} : image cassée ${r.broken[0]}`); if (seen.length) bad.push(`${p} : ${seen.slice(0, 2).join(" | ")}`);
      if (shots && ["/", products[190], "/chien/", "/panier/"].includes(p)) await page.screenshot({ path: `${shots}/${kind === "téléphone" ? "tel" : "ordi"}${p.replace(/\W+/g, "-").slice(0, 40)}.png` });
    }
    await page.context().close(); assert(!bad.length, bad.slice(0, 6).join(" ; "));
  });
}
await test("gestes sans conséquence : prix et disponibilité lus dans la base, recherche, ajout au panier, formulaire de commande", async () => {
  const page = await ctx.newPage(); const seen = []; watch(page, seen);
  await page.goto(BASE + "/p/8in1-flavourites-friandises-croquantes-pour-chien/", { waitUntil: "networkidle" });
  await page.getByText(/^\s*(En stock|Disponible|En rupture)\s*$/).first().waitFor({ timeout: 15000 });
  await page.goto(BASE + "/", { waitUntil: "networkidle" });
  await page.getByPlaceholder("Rechercher un produit…").first().fill("croquete chat"); await page.getByRole("option").first().waitFor({ timeout: 10000 });
  await page.goto(BASE + products[190], { waitUntil: "networkidle" });
  const add = page.getByRole("button", { name: /Ajouter au panier/ }).first();
  await page.getByRole("radio").first().click().catch(() => {});
  if (await add.isEnabled()) { await add.click(); await page.goto(BASE + "/panier/", { waitUntil: "networkidle" }); await page.locator("main li").first().waitFor({ timeout: 10000 });
    await page.goto(BASE + "/commande/", { waitUntil: "networkidle" }); await page.getByRole("button", { name: "Confirmer ma commande" }).waitFor({ timeout: 10000 }); await page.locator("aside").first().getByText("Total").first().waitFor({ timeout: 15000 }); }
  await page.goto(BASE + "/admin/", { waitUntil: "networkidle" }); await page.getByRole("heading", { name: "Espace réservé à l'équipe" }).waitFor({ timeout: 15000 });
  await page.goto(BASE + "/compte/", { waitUntil: "networkidle" }); await page.waitForURL(/\/connexion\//, { timeout: 15000 });
  assert(!seen.length, seen.slice(0, 4).join(" | "));
});
await browser.close();
console.log(`\n${ok}/${ok + ko} contrôles du site en ligne réussis (${BASE})`);
if (ko) process.exit(1);
