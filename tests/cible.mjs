// Cible des essais qui écrivent dans une base (e2e-admin, e2e-supabase). Le site ET sa base doivent être sur cette machine
// (tests/local-backend.mjs) ; pour la base en ligne, il faut le demander : ESSAI_EN_LIGNE=oui.
// Aucune adresse n'est écrite ici : la base et sa clé publique sont lues sur la première requête du site essayé, qui est bloquée.
import { createRequire } from "node:module";
const { chromium, request } = createRequire(import.meta.url)("playwright");

const stop = (message) => { console.error(message); process.exit(2); };
function allow(what, address) {
  const { hostname, origin } = new URL(address);
  if (["localhost", "127.0.0.1", "[::1]"].includes(hostname) || process.env.ESSAI_EN_LIGNE === "oui") return;
  stop(`Arrêt avant tout envoi : ${what} est en ligne (${origin}).\nCet essai crée des commandes et modifie la base. Lancez-le sur une base locale (tests/repetition.sh), ou acceptez-le avec ESSAI_EN_LIGNE=oui.`);
}

/** Ouvre le navigateur et rend l'adresse de la base du site, sa clé publique et `api`, un accès direct qui survit au navigateur. */
export async function cible(site) {
  allow("le site", site);
  const server = process.env.HTTPS_PROXY || process.env.https_proxy;
  const proxy = server ? { server, bypass: "localhost,127.0.0.1" } : undefined;
  const browser = await chromium.launch({ proxy, handleSIGINT: false, handleSIGTERM: false });   // l'essai remet la base en état avant de s'arrêter
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true }), page = await ctx.newPage();
  const first = new Promise((resolve) => ctx.route(/\/(rest|auth)\/v1\//, (route) => { resolve(route.request()); return route.abort(); }));
  await page.goto(site + "/");
  const sent = await Promise.race([first, page.waitForTimeout(15000)]);
  if (!sent) stop(`Le site ${site} n'est relié à aucune base : construisez-le avec NEXT_PUBLIC_SUPABASE_URL.`);
  const url = new URL(sent.url()).origin, key = sent.headers().apikey;
  allow("la base", url);
  await ctx.close();
  return { browser, url, key, api: await request.newContext({ ignoreHTTPSErrors: true, proxy }) };
}
