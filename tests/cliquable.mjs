// Tout ce qui a l'air cliquable l'est-il vraiment ?  node tests/cliquable.mjs
//   1. chaque lien, bouton et champ visible reçoit bien le clic en son centre (rien ne le recouvre) ;
//   2. aucun élément décoratif ne se fait passer pour un bouton (pastille avec un verbe d'action hors lien/bouton).
// Prérequis : `npm run build` (sans clés Supabase) puis `python3 tests/serve.py 4173`.
import { createRequire } from "node:module";
const { chromium, devices } = createRequire(import.meta.url)("playwright");
const BASE = (process.env.BASE || "http://localhost:4173").replace(/\/$/, "");
const cards = await (await fetch(BASE + "/data/cards.json")).json();
const multi = cards.find((c) => !c.singleSku && !c.isVet && c.image), single = cards.find((c) => c.singleSku && c.image), vet = cards.find((c) => c.isVet && !c.singleSku);
const PAGES = ["/", "/chat/", "/chat/alimentation/croquettes/", "/chien/", "/nutrition-veterinaire/", "/promotions/", "/marques/", "/guides/", "/recherche/?q=royal", `/p/${multi.slug}/`, `/p/${single.slug}/`, `/p/${vet.slug}/`,
  "/panier/?reprendre=" + single.singleSku + ":1", "/commande/", "/connexion/", "/connexion/?mode=inscription", "/favoris/", "/comparer/", "/suivi-commande/", "/trouver-son-alimentation/", "/trouver-son-alimentation/?animal=chat&age=adulte&sterilise=oui&type=croquettes",
  "/infolettre/", "/contact/", "/livraison/", "/faq/", "/a-propos/"];
const DEVICES = [["ordinateur", { viewport: { width: 1366, height: 850 } }], ["iPhone 13", devices["iPhone 13"]], ["iPad", devices["iPad (gen 7)"]], ["Android", devices["Pixel 7"]]];
const browser = await chromium.launch();
const problems = [];
let checked = 0;
for (const [name, opts] of DEVICES) {
  const ctx = await browser.newContext(opts);
  const page = await ctx.newPage();
  for (const path of PAGES) {
    const res = await page.goto(BASE + path, { waitUntil: "networkidle" });
    if (!res || res.status() >= 400) { problems.push(`${name} ${path} : page en erreur ${res?.status()}`); continue; }
    await page.waitForTimeout(250);
    const found = await page.evaluate(async () => {
      const out = [], vis = (el) => { const r = el.getBoundingClientRect(), s = getComputedStyle(el); return r.width > 4 && r.height > 4 && s.visibility !== "hidden" && s.display !== "none" && s.pointerEvents !== "none" && Number(s.opacity) > 0.05; };
      const label = (el) => (el.getAttribute("aria-label") || el.innerText || el.getAttribute("name") || el.id || el.tagName).replace(/\s+/g, " ").trim().slice(0, 60);
      let n = 0;
      for (const el of document.querySelectorAll("a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button], [role=radio], [role=tab]")) {
        if (!vis(el) || el.disabled || el.closest("[aria-hidden=true]") || el.classList.contains("sr-only")) continue;
        // un élément parent masqué (menu replié, volet fermé) n'est pas à tester
        let hidden = false; for (let p = el.parentElement; p; p = p.parentElement) { const s = getComputedStyle(p); if (s.display === "none" || s.visibility === "hidden" || Number(s.opacity) < 0.05) { hidden = true; break; } }
        if (hidden) continue;
        el.scrollIntoView({ block: "center", inline: "center", behavior: "instant" });
        await new Promise((r) => requestAnimationFrame(() => r()));
        const r = el.getBoundingClientRect();
        if (r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) continue; // hors écran même après défilement (lien d'évitement…)
        const x = Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2)), y = Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2));
        const hit = document.elementFromPoint(x, y);
        n++;
        // un champ recouvert par son libellé (case à cocher stylée) reste utilisable : le libellé transmet le clic
        const viaLabel = hit && hit.closest("label") && (hit.closest("label").control === el || hit.closest("label").contains(el));
        if (hit && (el.contains(hit) || hit.contains(el) || viaLabel)) continue;
        const cover = hit ? (hit.closest("a,button") ? "le lien ou bouton « " + label(hit.closest("a,button")) + " »" : hit.tagName.toLowerCase() + "." + String(hit.className).split(" ").slice(0, 3).join(".")) : "rien";
        out.push(`« ${label(el)} » (${el.tagName.toLowerCase()}) est recouvert par ${cover}`);
      }
      // faux boutons : pastille arrondie avec un verbe d'action, hors de tout lien ou bouton
      const fake = [];
      for (const el of document.querySelectorAll("span, div, p")) {
        if (el.children.length > 1 || el.closest("a, button, label, summary, [role=button], [role=dialog] h2")) continue;
        const t = (el.innerText || "").trim();
        if (!/^(Choisir|Ajouter|Voir|Acheter|Commander|Découvrir|Continuer|Valider|Modifier|Supprimer|Retirer|Appliquer|Envoyer|Fermer)\b/.test(t) || t.length > 40) continue;
        const s = getComputedStyle(el), r = el.getBoundingClientRect();
        if (r.width < 8 || s.display === "none" || s.visibility === "hidden") continue;
        if (parseFloat(s.borderTopLeftRadius) >= 8 || s.cursor === "pointer" || s.textDecorationLine.includes("underline")) fake.push(`« ${t} » ressemble à un bouton mais n'en est pas un (${el.tagName.toLowerCase()}.${String(el.className).split(" ").slice(0, 3).join(".")})`);
      }
      return { out, fake: [...new Set(fake)], n };
    });
    checked += found.n;
    for (const p of [...new Set(found.out)].slice(0, 12)) problems.push(`${name} ${path} : ${p}`);
    for (const p of found.fake.slice(0, 6)) problems.push(`${name} ${path} : ${p}`);
  }
  await ctx.close();
}
await browser.close();
console.log(`${checked} liens, boutons et champs contrôlés sur ${PAGES.length} pages et ${DEVICES.length} appareils`);
if (problems.length) { console.log(problems.join("\n")); console.log(`${problems.length} défaut(s)`); process.exit(1); }
console.log("Aucun élément recouvert, aucun faux bouton.");
