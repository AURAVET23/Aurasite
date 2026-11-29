// Essai des modèles d'e-mails (sans rien envoyer) : node --experimental-strip-types tests/emails.mjs [dossier d'aperçus]
// Vérifie le contenu de chaque modèle et, si un dossier est donné, y écrit un aperçu HTML par e-mail.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { render } from "../supabase/functions/send-emails/templates.ts";

const out = process.argv[2];
const order = {
  number: "AP-261129-0042", first_name: "Amira", last_name: "Trabelsi", phone: "+21620123456", email: "amira@exemple.tn",
  delivery_method: "delivery", payment_method: "cod", governorate: "Nabeul", city: "Hammamet", address: "12 rue des Jasmins",
  notes: "Sonner deux fois", subtotal: 1254500, discount: 10000, shipping: 9000, total: 1253500, promo_code: "BIENVENUE",
  tracking_number: "TN123456", carrier: "Transporteur", is_account: true, pickup_location: "AURA Clinique Vétérinaire Hammamet",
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
  order_received_retrait_sans_site: [{ ...pickup, site_url: null }, ["Gratuit", "Total à payer au retrait", "AURA Clinique Vétérinaire Hammamet", "sur place, au retrait"]],
  order_confirmed: [order, ["Commande AP-261129-0042 confirmée", "Message de l'équipe", "Livraison prévue demain matin"]],
  order_awaiting_supplier: [order, ["un article arrive bientôt", "réapprovisionnement"]],
  order_ready: [pickup, ["prête à être retirée", "AURA Clinique Vétérinaire Hammamet", "1 254,500 DT"]],
  order_shipped: [order, ["en route", "Transporteur", "TN123456", "Total à payer à la livraison"]],
  order_delivered: [order, ["Commande AP-261129-0042 livrée", "Donner mon avis", "https://www.exemple.tn/compte/commandes/"]],
  order_delivered_retrait_invite: [{ ...pickup, is_account: false }, ["Commande AP-261129-0042 retirée"]],
  order_cancelled: [{ ...order, note: "À votre demande" }, ["annulée", "Vous n'avez rien à payer.", "À votre demande"]],
  staff_new_order: [order, ["Nouvelle commande AP-261129-0042", "Amira Trabelsi", "20 123 456", "amira@exemple.tn", "Sonner deux fois", "https://www.exemple.tn/admin/commandes/"]],
  back_in_stock: [{ product_name: "Croquettes Adulte", variant_label: "Sac 2 kg", price: 45500, product_path: "/p/croquettes-adulte/", site_url: "https://www.exemple.tn" }, ["De retour en stock", "Croquettes Adulte – Sac 2 kg", "45,500 DT", "https://www.exemple.tn/p/croquettes-adulte/"]],
  test: [{}, ["L'envoi des e-mails fonctionne"]],
};
const absent = { order_received_retrait_sans_site: ["Suivre ma commande", "Réduction"], order_delivered_retrait_invite: ["Donner mon avis"], order_ready: ["Transporteur"] };

let failures = 0;
if (out) mkdirSync(out, { recursive: true });
for (const [name, [data, expected]] of Object.entries(cases)) {
  const kind = name.replace(/_(frais_a_confirmer|retrait_sans_site|retrait_invite)$/, "");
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
console.log(`\n${Object.keys(cases).length + 1 - failures}/${Object.keys(cases).length + 1} modèles d'e-mail vérifiés`);
process.exit(failures ? 1 : 0);
