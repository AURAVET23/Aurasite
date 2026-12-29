// Essai des modèles d'e-mails (sans rien envoyer) : node --experimental-strip-types tests/emails.mjs [dossier d'aperçus]
// Vérifie le contenu de chaque modèle et, si un dossier est donné, y écrit un aperçu HTML par e-mail.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { MARKETING, render } from "../supabase/functions/send-emails/templates.ts";
import { authEmails } from "../supabase/functions/send-emails/auth-templates.ts";
import { sign, verify } from "../supabase/functions/send-emails/webhook.ts";
import { chooseSenders, cloudflareSender, parseFrom, resendSender } from "../supabase/functions/send-emails/transport.ts";

const out = process.argv[2];
const order = {
  number: "AP-261129-0042", first_name: "Amira", last_name: "Trabelsi", phone: "+21620123456", email: "amira@exemple.tn",
  delivery_method: "delivery", payment_method: "cod", governorate: "Nabeul", city: "Hammamet", address: "12 rue des Jasmins",
  notes: "Sonner deux fois", subtotal: 1254500, discount: 10000, shipping: 9000, total: 1253500, promo_code: "BIENVENUE",
  tracking_number: "TN123456", carrier: "Transporteur", is_account: true, pickup_location: "Clinique vétérinaire AURA, avenue Assad Ibn El Fourat",
  site_url: "https://www.exemple.tn", track_path: "/suivi-commande/?n=AP-261129-0042&t=00000000-0000-4000-8000-000000000000",
  lines: [
    { name: "Croquettes <Adulte> & sensibles", label: "Sac 10 kg", qty: 2, unit: 600000, total: 1200000 },
    { name: "Friandises croquantes", label: null, qty: 3, unit: 18167, total: 54501 },
  ],
  note: "Livraison prévue demain matin",
};
const pickup = { ...order, delivery_method: "pickup", shipping: 0, discount: 0, promo_code: null, total: 1254500, governorate: null, city: null, address: null, note: null };
const cases = {
  order_received: [order, ["Commande AP-261129-0042 bien reçue", "Bonjour Amira,", "20 123 456", "1 200,000 DT", "54,501 DT", "Réduction (BIENVENUE)", "− 10,000 DT", "9,000 DT", "Total à payer à la livraison", "1 253,500 DT", "12 rue des Jasmins — Hammamet, Nabeul", "Suivre ma commande", "&lt;Adulte&gt; &amp; sensibles"]],
  order_received_frais_a_confirmer: [{ ...order, shipping: null, discount: 0, promo_code: null, total: 1254500 }, ["À confirmer par téléphone", "Total hors livraison", "1 254,500 DT"]],
  order_received_retrait_sans_site: [{ ...pickup, site_url: null }, ["Gratuit", "Total à payer au retrait", "Clinique vétérinaire AURA", "sur place, au retrait"]],
  order_confirmed: [order, ["Commande AP-261129-0042 confirmée", "Message de l'équipe", "Livraison prévue demain matin"]],
  order_awaiting_supplier: [order, ["un article arrive bientôt", "réapprovisionnement"]],
  order_ready: [pickup, ["prête à être retirée", "Clinique vétérinaire AURA", "1 254,500 DT"]],
  order_shipped: [order, ["en route", "Transporteur", "TN123456", "Total à payer à la livraison"]],
  order_delivered: [order, ["Commande AP-261129-0042 livrée", "Donner mon avis", "https://www.exemple.tn/compte/commandes/"]],
  order_delivered_retrait_invite: [{ ...pickup, is_account: false }, ["Commande AP-261129-0042 retirée"]],
  order_cancelled: [{ ...order, note: "À votre demande" }, ["annulée", "Vous n'avez rien à payer.", "À votre demande"]],
  staff_new_order: [order, ["Nouvelle commande AP-261129-0042", "Amira Trabelsi", "20 123 456", "amira@exemple.tn", "Sonner deux fois", "https://www.exemple.tn/admin/commandes/"]],
  staff_notice: [{ title: "Nouveau message reçu", intro: "Un client a écrit depuis la page « Nous contacter ».", rows: [["Nom", "Rym Gharbi"], ["Réponse", "+21620111222"], ["Sujet", "Un produit"], ["Commande", "—"]], message: "Avez-vous ce produit en 2 kg ?\n\n<b>Merci</b>", site_url: "https://www.exemple.tn", admin_path: "/admin/messages/" },
    ["Nouveau message reçu", "Rym Gharbi", "+21620111222", "Avez-vous ce produit en 2 kg ?", "&lt;b&gt;Merci&lt;/b&gt;", "https://www.exemple.tn/admin/messages/"]],
  back_in_stock: [{ product_name: "Croquettes Adulte", variant_label: "Sac 2 kg", price: 45500, product_path: "/p/croquettes-adulte/", site_url: "https://www.exemple.tn" }, ["De retour en stock", "Croquettes Adulte – Sac 2 kg", "45,500 DT", "https://www.exemple.tn/p/croquettes-adulte/"]],
  back_in_stock_sur_commande: [{ title: "De nouveau disponible", product_name: "Croquettes Adulte", variant_label: "Sac 2 kg", price: 45500, product_path: "/p/croquettes-adulte/", site_url: "https://www.exemple.tn" }, ["De nouveau disponible", "Croquettes Adulte – Sac 2 kg", "45,500 DT", "https://www.exemple.tn/p/croquettes-adulte/"]],
  test: [{}, ["L'envoi des e-mails fonctionne"]],
};
const absent = { back_in_stock_sur_commande: ["De retour en stock", "en stock"], order_received_retrait_sans_site: ["Suivre ma commande", "Réduction"], order_delivered_retrait_invite: ["Donner mon avis"], order_ready: ["Transporteur"] };

let failures = 0;
if (out) mkdirSync(out, { recursive: true });
for (const [name, [data, expected]] of Object.entries(cases)) {
  const kind = name.replace(/_(frais_a_confirmer|retrait_sans_site|retrait_invite|sur_commande)$/, "");
  const problems = [];
  let mail;
  try { mail = render(kind, data); } catch (e) { problems.push(`erreur : ${e.message}`); }
  if (mail) {
    for (const t of expected) if (!mail.html.includes(t)) problems.push(`absent du HTML : « ${t} »`);
    for (const t of absent[name] ?? []) if (mail.html.includes(t)) problems.push(`ne devrait pas apparaître : « ${t} »`);
    for (const bad of ["undefined", "null", "NaN", "[object"]) if (mail.html.includes(bad) || mail.text.includes(bad)) problems.push(`valeur brute « ${bad} »`);
    if (/<script|javascript:/i.test(mail.html)) problems.push("script dans le HTML");
    if (!mail.text.trim() || /<\/?(p|table|td|tr|a|span|strong|br|h1)\b/i.test(mail.text)) problems.push("version texte vide ou contenant des balises");
    if (/co[uû]t|fournisseur|marge/i.test(mail.html)) problems.push("vocabulaire interne (coût, fournisseur, marge)");
    if (out) writeFileSync(join(out, `${name}.html`), mail.html);
  }
  if (problems.length) failures++;
  console.log(`  ${problems.length ? "FAIL" : "ok  "} ${name}${problems.map((x) => `\n       ${x}`).join("")}`);
}
try { render("inconnu", {}); failures++; console.log("  FAIL modèle inconnu accepté"); } catch { console.log("  ok   modèle inconnu refusé"); }
let total = Object.keys(cases).length + 1;
const check = async (name, fn) => { total++; try { const r = await fn(); if (r !== true) throw new Error(typeof r === "string" ? r : "résultat inattendu"); console.log(`  ok   ${name}`); } catch (e) { failures++; console.log(`  FAIL ${name}\n       ${e.message}`); } };
const has = (mail, ...texts) => { const miss = texts.filter((t) => !mail.html.includes(t)); return miss.length ? `absent : « ${miss.join(" », « ")} »` : true; };
const clean = (mail) => { for (const bad of ["undefined", "null", "NaN", "[object"]) if (mail.html.includes(bad) || mail.text.includes(bad)) return `valeur brute « ${bad} »`; if (!mail.text.trim()) return "version texte vide"; return true; };
const both = (...r) => r.find((x) => x !== true) ?? true;
const save = (name, mail) => { if (out) writeFileSync(join(out, `${name}.html`), mail.html); return mail; };

// ───── Scénarios clients ─────
const SITE = "https://www.exemple.tn", TOKEN = "11111111-2222-4333-8444-555555555555";
const offer = { site_url: SITE, unsubscribe_token: TOKEN, first_name: "Olfa" };
const cartLines = [{ sku: "AURA-0228-05", name: "Royal Canin Sterilised", label: "Sterilized 2 kg", qty: 2, unit: 105000, total: 210000, path: "/p/royal-canin-sterilised/", image: "/media/p/s/royal-canin.webp" }];
const UNSUB = `${SITE}/desabonnement/?t=${TOKEN}`;

await check("infolettre : lien de confirmation, pas de lien de désabonnement (ce n'est pas une offre)", () => { const m = save("newsletter_confirm", render("newsletter_confirm", { site_url: SITE, confirm_path: "/infolettre/?confirmer=abc" })); return both(has(m, "Confirmer mon inscription", `${SITE}/infolettre/?confirmer=abc`), !m.html.includes("Se désabonner") || "lien de désabonnement inattendu", clean(m)); });
await check("infolettre : sans adresse du site, l'e-mail ne part pas", () => { try { render("newsletter_confirm", { confirm_path: "/infolettre/?confirmer=abc" }); return "accepté sans lien"; } catch { return true; } });
await check("demande d'avis : produits de la commande, lien vers « Mes commandes »", () => { const m = save("review_request", render("review_request", { first_name: "Olfa", number: "AP-261129-0042", site_url: SITE, products: ["Croquettes <Adulte>", "Friandises"] })); return both(has(m, "AP-261129-0042", "Croquettes &lt;Adulte&gt;", "Donner mon avis", `${SITE}/compte/commandes/`), clean(m)); });
await check("bienvenue : sans code promo, aucune réduction annoncée", () => { const m = save("welcome", render("welcome", { ...offer, promo: null })); return both(has(m, "Bienvenue chez AURA PET SHOP", "Bonjour Olfa,", UNSUB, "Se désabonner", "/trouver-son-alimentation/", "Trouver la bonne alimentation en quelques questions"), !/réduction|code/i.test(m.html) || "réduction annoncée sans code", clean(m)); });
await check("bienvenue : code promo réel affiché avec sa condition", () => { const m = save("welcome_promo", render("welcome", { ...offer, promo: { code: "BIENVENUE10", label: "10 % de réduction", min_order: 50000 } })); return both(has(m, "BIENVENUE10", "10 % de réduction dès 50,000 DT d&#39;achat".replace("&#39;", "'")), clean(m)); });
await check("panier laissé de côté : articles, total, bouton de reprise", () => { const m = save("cart_reminder", render("cart_reminder", { ...offer, lines: cartLines, restore_path: "/panier/?reprendre=AURA-0228-05:2" })); return both(has(m, "Votre panier vous attend", "Sterilized 2 kg", "2 × 105,000 DT", "210,000 DT", "Reprendre mon panier", `${SITE}/panier/?reprendre=AURA-0228-05:2`, `${SITE}/media/p/s/royal-canin.webp`, UNSUB), clean(m)); });
await check("réassort : mêmes articles, recommande en un clic", () => { const m = save("reorder_reminder", render("reorder_reminder", { ...offer, number: "AP-261129-0042", lines: cartLines, restore_path: "/panier/?reprendre=AURA-0228-05:2" })); return both(has(m, "Bientôt la fin du sac ?", "AP-261129-0042", "Recommander en un clic", UNSUB), clean(m)); });
await check("baisse de prix : ancien et nouveau prix", () => { const m = save("price_drop", render("price_drop", { ...offer, product_name: "Croquettes Adulte", variant_label: "Sac 2 kg", old_price: 50000, price: 42500, product_path: "/p/croquettes-adulte/" })); return both(has(m, "Croquettes Adulte – Sac 2 kg", "42,500 DT", "50,000 DT", `${SITE}/p/croquettes-adulte/`, UNSUB), clean(m)); });
await check("retour : animaux cités, promotions réelles avec prix barré", () => { const m = save("winback", render("winback", { ...offer, pets: ["Mimi", "Rex"], products: [{ name: "Croquettes Adulte", brand: "Josera", path: "/p/croquettes-adulte/", price: 42500, compare_at: 50000, from: true, image: "/media/p/s/c.webp" }] })); return both(has(m, "Comment vont Mimi et Rex ?", "Josera", "42,500 DT", "50,000 DT", "line-through", "Voir toutes les promotions", `${SITE}/promotions/`, UNSUB), clean(m)); });
await check("retour : sans promotion, aucune promotion inventée", () => { const m = save("winback_sans_promo", render("winback", { ...offer, pets: ["Mimi"], products: [] })); return both(has(m, "Comment va Mimi ?", "Revenir sur la boutique"), !/promotion/i.test(m.html) || "promotion annoncée sans produit", clean(m)); });
await check("anniversaire : âge, rayon adapté à l'espèce", () => { const m = save("pet_birthday", render("pet_birthday", { ...offer, pet_name: "Rex", species: "chien", age: 3, promo: null })); return both(has(m, "Joyeux anniversaire Rex !", "fête ses 3 ans", `${SITE}/chien/friandises-et-os-a-macher/`, UNSUB), clean(m)); });
await check("campagne : texte, produits, bouton, aperçu de boîte de réception", () => { const m = save("campaign", render("campaign", { ...offer, title: "Les promotions de la semaine", preheader: "Jusqu'à dimanche", intro: "Voici nos offres.\n\nÀ très vite.", cta_label: "Voir les promotions", cta_path: "/promotions/", products: [{ name: "Croquettes Adulte", brand: "Josera", path: "/p/croquettes-adulte/", price: 42500, compare_at: 50000, from: false, image: null }] })); return both(has(m, "Les promotions de la semaine", "Jusqu&#39;à dimanche".replace("&#39;", "'"), "Voici nos offres.", "À très vite.", "Voir les promotions", `${SITE}/promotions/`, UNSUB), clean(m)); });
await check("e-mails d'offres : aucun ne part sans lien de désabonnement", () => { for (const kind of MARKETING) { try { render(kind, { first_name: "Olfa", unsubscribe_token: TOKEN, lines: cartLines, products: [], pets: [] }); return `${kind} accepté sans adresse du site`; } catch { /* attendu */ } } return MARKETING.size === 7 || `7 modèles d'offres attendus, ${MARKETING.size} trouvés`; });
await check("e-mails de suivi : jamais de lien de désabonnement (ils ne sont pas des offres)", () => { for (const k of ["order_received", "order_shipped", "back_in_stock", "test"]) if (render(k, { ...order, product_name: "x" }).html.includes("Se désabonner")) return k; return true; });

// ───── E-mails de connexion ─────
const SB = "https://projet.supabase.co";
await check("inscription : lien de confirmation et code à saisir", () => { const [e, ...rest] = authEmails(SB, { email: "amira@exemple.tn" }, { token: "305805", token_hash: "abc123", redirect_to: "https://www.exemple.tn/compte/", email_action_type: "signup" }); save("auth_signup", e.mail); return both(rest.length === 0 || "un seul e-mail attendu", e.to === "amira@exemple.tn" && e.kind === "auth_signup" || "destinataire ou type inattendu", has(e.mail, "Confirmer mon adresse", "305805", `${SB}/auth/v1/verify?token=abc123&amp;type=signup&amp;redirect_to=https%3A%2F%2Fwww.exemple.tn%2Fcompte%2F`), clean(e.mail)); });
await check("mot de passe oublié : lien, pas de code", () => { const [e] = authEmails(SB, { email: "amira@exemple.tn" }, { token: "305805", token_hash: "h", redirect_to: "https://www.exemple.tn/connexion/?mode=nouveau-mot-de-passe", email_action_type: "recovery" }); save("auth_recovery", e.mail); return both(e.kind === "auth_recovery" || "type", has(e.mail, "Choisir un nouveau mot de passe", "type=recovery"), !e.mail.html.includes("305805") || "code affiché", clean(e.mail)); });
await check("changement d'adresse sécurisé : deux e-mails, chaque lien à la bonne adresse", () => { const list = authEmails(SB, { email: "ancienne@exemple.tn", new_email: "nouvelle@exemple.tn" }, { token: "111111", token_hash: "HASH_POUR_NOUVELLE", token_new: "222222", token_hash_new: "HASH_POUR_ANCIENNE", redirect_to: "https://www.exemple.tn/", email_action_type: "email_change" }); const neu = list.find((e) => e.to === "nouvelle@exemple.tn"), old = list.find((e) => e.to === "ancienne@exemple.tn"); if (list.length !== 2 || !neu || !old) return "deux e-mails attendus"; return both(has(neu.mail, "HASH_POUR_NOUVELLE", "222222"), has(old.mail, "HASH_POUR_ANCIENNE", "111111", "nouvelle@exemple.tn"), !neu.mail.html.includes("HASH_POUR_ANCIENNE") || "lien croisé"); });
await check("code de confirmation d'une action sensible : code seul", () => { const [e] = authEmails(SB, { email: "amira@exemple.tn" }, { token: "654321", token_hash: "h", email_action_type: "reauthentication" }); return both(has(e.mail, "654321"), !e.mail.html.includes("/auth/v1/verify") || "lien inattendu"); });

// ───── Signature des appels de Supabase Auth (vecteur produit par la bibliothèque de référence standardwebhooks) ─────
const V = { secret: "v1,whsec_YXVyYS1wZXQtc2hvcC10ZXN0LXNlY3JldC0wMTIzNDU2Nzg5", id: "msg_2b8f6c1e", ts: "1796032800", body: '{"user":{"email":"amira@exemple.tn"},"email_data":{"token":"305805","email_action_type":"signup"}}', signature: "v1,RxGj4QDfVvWpnQ0G5caR2r7jnFylrpbuOVSbd1rwy/E=" };
const H = (o) => new Headers(o), at = Number(V.ts) * 1000;
await check("signature : identique à la bibliothèque de référence", async () => `v1,${await sign(V.secret, V.id, V.ts, V.body)}` === V.signature);
await check("signature : appel authentique accepté", () => verify(V.secret, H({ "webhook-id": V.id, "webhook-timestamp": V.ts, "webhook-signature": `v1,autre ${V.signature}` }), V.body, at + 60000));
await check("signature : corps modifié, mauvais secret, appel trop ancien ou sans en-têtes refusés", async () => {
  const h = { "webhook-id": V.id, "webhook-timestamp": V.ts, "webhook-signature": V.signature };
  if (await verify(V.secret, H(h), V.body.replace("amira", "pirate"), at)) return "corps modifié accepté";
  if (await verify("v1,whsec_" + Buffer.from("autre secret").toString("base64"), H(h), V.body, at)) return "mauvais secret accepté";
  if (await verify(V.secret, H(h), V.body, at + 6 * 60000)) return "appel de plus de 5 minutes accepté";
  if (await verify(V.secret, H({ "webhook-id": V.id }), V.body, at)) return "appel sans signature accepté";
  if (await verify("", H(h), V.body, at)) return "secret vide accepté";
  return true;
});

// ───── Services d'envoi (appels simulés : rien n'est envoyé) ─────
const fake = (status, data) => { const calls = []; const f = async (url, init) => { calls.push({ url, init, body: JSON.parse(init.body) }); return new Response(JSON.stringify(data), { status }); }; f.calls = calls; return f; };
const MAIL = { html: "<p>Bonjour</p>", text: "Bonjour" };
await check("expéditeur : nom et adresse séparés", () => { const a = parseFrom("AURA PET SHOP <commandes@exemple.tn>"), b = parseFrom("commandes@exemple.tn"); return a.name === "AURA PET SHOP" && a.address === "commandes@exemple.tn" && b.name === "" && b.address === "commandes@exemple.tn"; });
await check("Cloudflare : adresse de l'API, jeton, corps au format attendu", async () => { const f = fake(200, { success: true, result: { delivered: ["client@exemple.tn"], queued: [], permanent_bounces: [] } }); await cloudflareSender("compte123", "jeton", "AURA PET SHOP <commandes@exemple.tn>", "contact@exemple.tn", f)("client@exemple.tn", "Sujet", MAIL); const c = f.calls[0]; return c.url === "https://api.cloudflare.com/client/v4/accounts/compte123/email/sending/send" && c.init.method === "POST" && c.init.headers.Authorization === "Bearer jeton" && c.body.to === "client@exemple.tn" && c.body.from.address === "commandes@exemple.tn" && c.body.from.name === "AURA PET SHOP" && c.body.subject === "Sujet" && c.body.html === MAIL.html && c.body.text === MAIL.text && c.body.reply_to === "contact@exemple.tn" || JSON.stringify(c.body); });
await check("Cloudflare : refus de l'API et adresse inexistante signalés comme échecs", async () => {
  try { await cloudflareSender("c", "t", "a@exemple.tn", undefined, fake(403, { success: false, errors: [{ code: 10000, message: "Authentication error" }] }))("x@exemple.tn", "S", MAIL); return "refus ignoré"; } catch (e) { if (!/403/.test(e.message) || !/Authentication error/.test(e.message)) return e.message; }
  try { await cloudflareSender("c", "t", "a@exemple.tn", undefined, fake(200, { success: true, result: { delivered: [], permanent_bounces: ["X@exemple.tn"] } }))("x@exemple.tn", "S", MAIL); return "adresse refusée ignorée"; } catch (e) { if (!/adresse refusée/.test(e.message)) return e.message; }
  return true;
});
await check("Resend : en-têtes de désabonnement transmis", async () => { const f = fake(200, { id: "1" }); await resendSender("cle", "a@exemple.tn", undefined, f)("x@exemple.tn", "S", MAIL, { "List-Unsubscribe": "<https://exemple.tn/u>" }); const c = f.calls[0]; return c.url === "https://api.resend.com/emails" && c.body.to[0] === "x@exemple.tn" && c.body.headers["List-Unsubscribe"] === "<https://exemple.tn/u>"; });
await check("répartition : Cloudflare ne porte jamais les e-mails d'offres", () => { const cf = async () => {}, smtp = async () => {}; const a = chooseSenders({ cloudflare: cf }), b = chooseSenders({ cloudflare: cf, smtp }), c = chooseSenders({ smtp }), d = chooseSenders({}); return a.transactional === cf && a.marketing === null && b.transactional === cf && b.marketing === smtp && c.transactional === smtp && c.marketing === smtp && d.transactional === null && d.marketing === null; });

console.log(`\n${total - failures}/${total} vérifications des e-mails réussies`);
process.exit(failures ? 1 : 0);
