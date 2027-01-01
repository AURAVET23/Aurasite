// Tout ce qui a l'air cliquable l'est-il vraiment ?  node tests/cliquable.mjs
//   1. chaque lien, bouton et champ visible reçoit bien le clic en son centre (rien ne le recouvre) ;
//   2. aucun élément décoratif ne se fait passer pour un bouton (pastille avec un verbe d'action hors lien/bouton).
// Prérequis : `npm run build` (sans clés Supabase) puis `python3 tests/serve.py 4173`.
import { createRequire } from "node:module";
const { chromium, devices } = createRequire(import.meta.url)("playwright");
const BASE = (process.env.BASE || "http://localhost:4173").replace(/\/$/, "");
const cards = await (await fetch(BASE + "/data/cards.json")).json();
const multi = cards.find((c) => !c.singleSku && !c.isVet && c.image), single = cards.find((c) => c.singleSku && c.image), vet = cards.find((c) => c.isVet && !c.singleSku);
const PAGES = ["/", "/chat/", "/chat/alimentation/croquettes/", "/chien/", "/nutrition-veterinaire/", "/promotions/", "/marques/", "/guides/", "/guides/trouver-la-bonne-taille-de-collier-et-de-harnais/", "/recherche/?q=royal", `/p/${multi.slug}/`, `/p/${single.slug}/`, `/p/${vet.slug}/`,
  "/panier/?reprendre=" + single.singleSku + ":1", "/commande/", "/connexion/", "/connexion/?mode=inscription", "/favoris/", "/comparer/", "/suivi-commande/", "/trouver-son-alimentation/", "/trouver-son-alimentation/?animal=chat&age=adulte&sterilise=oui&type=croquettes&besoin=aucun",
  "/infolettre/", "/contact/", "/livraison/", "/faq/", "/a-propos/"];
const DEVICES = [["ordinateur", { viewport: { width: 1366, height: 850 } }], ["iPhone 13", devices["iPhone 13"]], ["iPad", devices["iPad (gen 7)"]], ["Android", devices["Pixel 7"]],
  ["petit téléphone 360 px", { viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }], ["ordinateur 1024 px", { viewport: { width: 1024, height: 768 } }]];
const browser = await chromium.launch();
const problems = [];
let checked = 0;
/** Les parties sont indépendantes : quatre avancent en même temps (WORKERS=1 pour une seule à la fois). */
async function together(jobs, size = Number(process.env.WORKERS || 4)) {
  const queue = [...jobs];
  await Promise.all(Array.from({ length: size }, async () => { while (queue.length) await queue.shift()(); }));
}
async function inspect([name, opts]) {
  const ctx = await browser.newContext({ ...opts, reducedMotion: "reduce" });   // tout est affiché d'emblée, donc tout est contrôlé
  const page = await ctx.newPage();
  for (const path of PAGES) for (let essai = 1; essai <= 2; essai++) {   // deux essais : une page qui cesse de se dessiner deux fois de suite est un vrai défaut
    const res = await page.goto(BASE + path, { waitUntil: "networkidle" });
    if (!res || res.status() >= 400) { problems.push(`${name} ${path} : page en erreur ${res?.status()}`); break; }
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
        if (!await Promise.race([new Promise((r) => requestAnimationFrame(() => r(true))), new Promise((r) => setTimeout(() => r(false), 8000))])) return { figee: true, n: 0, out: [] };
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
      // champs écrits en moins de 16 px sur écran tactile : iOS agrandit toute la page au toucher
      if (matchMedia("(pointer: coarse)").matches)
        for (const el of document.querySelectorAll("input:not([type=checkbox]):not([type=radio]):not([type=hidden]), select, textarea")) {
          const size = parseFloat(getComputedStyle(el).fontSize);
          if (vis(el) && size < 16) out.push(`le champ « ${label(el)} » est écrit en ${size} px : iOS agrandit la page au toucher`);
        }
      // cartes produit : le prix ne passe jamais sous le bouton « Choisir » ou « + »
      for (const card of document.querySelectorAll("article")) {
        const price = card.querySelector(".font-display.tabular-nums"), btn = card.querySelector(".btn-pick, button[aria-label^='Ajouter'][aria-label$='au panier']");
        if (!price || !btn || !vis(price) || !vis(btn)) continue;
        const a = price.getBoundingClientRect(), b = btn.getBoundingClientRect();
        if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) { out.push(`le prix « ${price.innerText.replace(/\s+/g, " ")} » est recouvert par le bouton de la carte « ${(card.querySelector("h3")?.innerText || "").slice(0, 40)} »`); break; }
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
    if (found.figee) { if (essai === 2) problems.push(`${name} ${path} : la page ne se dessine plus (deux fois de suite)`); continue; }
    checked += found.n;
    for (const p of [...new Set(found.out)].slice(0, 12)) problems.push(`${name} ${path} : ${p}`);
    for (const p of found.fake.slice(0, 6)) problems.push(`${name} ${path} : ${p}`);
    break;
  }
  await ctx.close();
}
// 3. Boutons sans effet : un appui doit changer quelque chose (la page, l'adresse, le panier, la position de défilement).
//    Un bouton de chaque sorte par page (les cartes produit répètent les mêmes), page rechargée entre deux appuis.
// Par groupes indépendants : un groupe garde sa fenêtre, car un article mis au panier sert aux pages suivantes.
const KEY = [
  ["/", "/chat/alimentation/croquettes/"],
  [`/p/${multi.slug}/`, `/p/${single.slug}/`, `/p/${vet.slug}/`, "/panier/?reprendre=" + single.singleSku + ":2", "/commande/", "/comparer/", "/favoris/"],
  ["/connexion/", "/trouver-son-alimentation/", "/suivi-commande/", "/infolettre/", "/faq/"],
];
let pressed = 0;
async function press([name, opts], paths) {
  const ctx = await browser.newContext(opts);
  const page = await ctx.newPage();
  page.on("dialog", (d) => d.dismiss().catch(() => {}));
  // Deux produits à comparer : la barre du comparateur est contrôlée aussi, jusqu'à l'appui sur « Vider ».
  await page.goto(BASE + paths[0]);
  await page.evaluate((compare) => localStorage.setItem("aura-prefs", JSON.stringify({ state: { favorites: [], recent: [], compare }, version: 0 })), [multi.id, single.id]);
  for (const path of paths) {
    await page.goto(BASE + path, { waitUntil: "networkidle" });
    await page.waitForTimeout(300);
    const kinds = await page.evaluate(() => {
      const seen = new Set(), out = [];
      [...document.querySelectorAll("button")].forEach((el, i) => {
        const r = el.getBoundingClientRect(), s = getComputedStyle(el);
        if (r.width < 4 || r.height < 4 || s.visibility === "hidden" || s.display === "none" || el.disabled || el.closest("[aria-hidden=true]")) return;
        for (let p = el.parentElement; p; p = p.parentElement) { const ps = getComputedStyle(p); if (ps.display === "none" || ps.visibility === "hidden") return; }
        const key = el.className + "|" + (el.getAttribute("aria-label") || el.innerText || "").trim().split(/\s+/).slice(0, 1).join(" ");
        if (seen.has(key)) return;
        seen.add(key); out.push(i);
      });
      return out;
    });
    for (const i of kinds) {
      await page.goto(BASE + path, { waitUntil: "load" });
      await page.waitForTimeout(350);   // le temps que la page s'anime (hydratation), sans attendre le silence complet du réseau
      const res = await page.evaluate(async (i) => {
        const el = document.querySelectorAll("button")[i];
        if (!el || el.disabled) return null;
        const label = (el.getAttribute("aria-label") || el.innerText || el.id || "bouton").replace(/\s+/g, " ").trim().slice(0, 60);
        if (/déconnecter|supprimer mon compte/i.test(label)) return null;
        // déjà actif (onglet sélectionné, photo affichée) : un nouvel appui n'a rien à changer
        if (["aria-pressed", "aria-selected", "aria-checked"].some((a) => el.getAttribute(a) === "true") || (el.getAttribute("aria-current") || "false") !== "false") return null;
        el.scrollIntoView({ block: "center", behavior: "instant" });
        await new Promise((r) => setTimeout(r, 60));
        let mutations = 0;
        const mo = new MutationObserver((l) => { mutations += l.length; });
        mo.observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true });
        const before = { url: location.href, y: scrollY, ls: JSON.stringify(localStorage), focus: document.activeElement };
        let scrolled = false;
        const onScroll = () => { scrolled = true; };
        document.addEventListener("scroll", onScroll, true);   // défilement d'une rangée de produits, d'un volet…
        // envoi d'un formulaire incomplet contrôlé par le navigateur : la bulle d'aide native ne modifie pas la page
        const nativeValidation = (el.type === "submit" || !el.hasAttribute("type")) && el.form && !el.form.noValidate && !el.form.checkValidity();
        el.click();
        await new Promise((r) => setTimeout(r, 500));
        mo.disconnect();
        document.removeEventListener("scroll", onScroll, true);
        const changed = mutations > 0 || scrolled || location.href !== before.url || Math.abs(scrollY - before.y) > 2 || JSON.stringify(localStorage) !== before.ls || document.activeElement !== before.focus;
        return { label, changed: changed || nativeValidation };
      }, i).catch(() => ({ label: "navigation", changed: true }));   // la page a changé pendant l'attente : effet visible
      if (!res) continue;
      pressed++;
      if (!res.changed) problems.push(`${name} ${path} : le bouton « ${res.label} » ne produit aucun effet`);
    }
  }
  await ctx.close();
}
const PRESSED_ON = [DEVICES[0], DEVICES[1]];
await together([...PRESSED_ON.flatMap((d) => KEY.map((paths) => () => press(d, paths))), ...DEVICES.map((d) => () => inspect(d))]);
await browser.close();
console.log(`${checked} liens, boutons et champs contrôlés sur ${PAGES.length} pages et ${DEVICES.length} appareils ; ${pressed} sortes de boutons pressées sur ${KEY.flat().length} pages`);
if (problems.length) { console.log(problems.join("\n")); console.log(`${problems.length} défaut(s)`); process.exit(1); }
console.log("Aucun élément recouvert, aucun faux bouton.");
