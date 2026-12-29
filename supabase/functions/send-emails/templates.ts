// AURA PET SHOP — modèles des e-mails (suivi de commande, scénarios clients, campagnes).
// Fichier sans dépendance externe : il sert à la fonction d'envoi et aux essais locaux (tests/emails.mjs).
import { type Block, type Data, type Mail, box, button, dt, layout, lines, link, list, n, p, products, promo, s, small, tel, textLink } from "./layout.ts";

export type { Mail };

/** E-mails d'offres : accord préalable, lien de désabonnement, service d'envoi distinct de Cloudflare. */
export const MARKETING = new Set(["welcome", "cart_reminder", "reorder_reminder", "price_drop", "winback", "pet_birthday", "campaign"]);

function orderTable(d: Data): Block {
  const rows = list(d.lines);
  const cell = `padding:10px 0;border-bottom:1px solid #F9E4DA;font-size:14px;line-height:1.45;color:#0F2A4D`;
  const esc = (v: unknown) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const body = rows.map((l) => `<tr><td style="${cell}"><strong>${esc(l.name)}</strong>${s(l.label) ? `<br><span style="color:#5B6B82">${esc(l.label)}</span>` : ""}<br><span style="color:#5B6B82">${esc(l.qty)} × ${dt(l.unit)}</span></td><td align="right" style="${cell};white-space:nowrap;vertical-align:top">${dt(l.total)}</td></tr>`).join("");
  const pickup = d.delivery_method === "pickup";
  const totals: [string, string][] = [["Sous-total", dt(d.subtotal)]];
  if ((n(d.discount) ?? 0) > 0) totals.push([s(d.promo_code) ? `Réduction (${s(d.promo_code)})` : "Réduction", `− ${dt(d.discount)}`]);
  totals.push([pickup ? "Retrait" : "Livraison", pickup ? "Gratuit" : n(d.shipping) === null ? "À confirmer par téléphone" : n(d.shipping) === 0 ? "Offerte" : dt(d.shipping)]);
  const totalLabel = !pickup && n(d.shipping) === null ? "Total hors livraison" : pickup ? "Total à payer au retrait" : "Total à payer à la livraison";
  const tot = totals.map(([k, v]) => `<tr><td style="padding:6px 0;font-size:14px;color:#5B6B82">${esc(k)}</td><td align="right" style="padding:6px 0;font-size:14px;color:#0F2A4D;white-space:nowrap">${esc(v)}</td></tr>`).join("");
  return {
    html: `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 18px">${body}${tot}<tr><td style="padding:10px 0 0;font-size:16px;font-weight:700;color:#0F2A4D">${esc(totalLabel)}</td><td align="right" style="padding:10px 0 0;font-size:18px;font-weight:800;color:#0F2A4D;white-space:nowrap">${dt(d.total)}</td></tr></table>`,
    text: [...rows.map((l) => `- ${l.name}${s(l.label) ? ` (${s(l.label)})` : ""} : ${l.qty} × ${dt(l.unit)} = ${dt(l.total)}`), ...totals.map(([k, v]) => `${k} : ${v}`), `${totalLabel} : ${dt(d.total)}`].join("\n"),
  };
}
function whereBlock(d: Data): Block {
  if (d.delivery_method === "pickup") return box([["Retrait", s(d.pickup_location) || "Clinique vétérinaire AURA, Hammamet"], ["Paiement", "sur place, au retrait"]]);
  const place = [s(d.address), [s(d.city), s(d.governorate)].filter(Boolean).join(", ")].filter(Boolean).join(" — ");
  return box([["Livraison", place], ["Paiement", "à la livraison"]]);
}

const ORDER_FOOTER = "AURA PET SHOP — animalerie en ligne pour chats et chiens. Vous recevez ce message parce que vous avez passé une commande sur notre site.";
const OFFER_FOOTER = "AURA PET SHOP — vous recevez cet e-mail parce que vous avez accepté de recevoir nos conseils et nos offres.";

/** Adresse de désabonnement d'un e-mail d'offres ("" si elle ne peut pas être construite). */
export const unsubscribeUrl = (d: Data) => (s(d.site_url) && s(d.unsubscribe_token) ? `${s(d.site_url)}/desabonnement/?t=${s(d.unsubscribe_token)}` : "");

function offer(title: string, d: Data, blocks: Block[], preheader?: string): Mail {
  const url = unsubscribeUrl(d);
  // Sans lien de désabonnement, un e-mail d'offres ne doit pas partir.
  if (!url) throw new Error("Adresse du site non réglée : lien de désabonnement impossible, e-mail non envoyé.");
  return layout(title, blocks, OFFER_FOOTER, { preheader, unsubscribeUrl: url });
}
const names = (v: unknown) => { const a = (Array.isArray(v) ? v : []).map((x) => s(x)).filter(Boolean); return a.length > 1 ? `${a.slice(0, -1).join(", ")} et ${a[a.length - 1]}` : a[0] ?? ""; };

export function render(kind: string, d: Data): Mail {
  const hello = p(s(d.first_name) ? `Bonjour ${s(d.first_name)},` : "Bonjour,");
  const num = s(d.number), pickup = d.delivery_method === "pickup", track = link(d, d.track_path);
  const follow = track ? [button("Suivre ma commande", track)] : [];
  const note = s(d.note) ? [box([["Message de l'équipe", s(d.note)]])] : [];
  const shop = link(d, "/");
  switch (kind) {
    // ───── Suivi de commande ─────
    case "order_received":
      return layout(`Commande ${num} bien reçue`, [hello,
        p(`Merci pour votre commande. Nous vous appelons au ${tel(d.phone)} pour la confirmer avant de la préparer.`),
        orderTable(d), whereBlock(d), ...follow,
        small("Une erreur dans la commande ? Dites-le-nous lors de l'appel de confirmation : rien n'est préparé avant.")], ORDER_FOOTER);
    case "order_confirmed":
      return layout(`Commande ${num} confirmée`, [hello,
        p(pickup ? "Votre commande est confirmée. Nous la préparons et vous prévenons dès qu'elle est prête à être retirée." : "Votre commande est confirmée. Nous la préparons et vous prévenons dès qu'elle part."),
        ...note, orderTable(d), whereBlock(d), ...follow], ORDER_FOOTER);
    case "order_awaiting_supplier":
      return layout(`Commande ${num} : un article arrive bientôt`, [hello,
        p("Un article de votre commande est en cours de réapprovisionnement. Nous vous prévenons dès que la commande est complète."),
        ...note, ...follow], ORDER_FOOTER);
    case "order_ready":
      return layout(`Commande ${num} prête à être retirée`, [hello,
        p(`Votre commande vous attend : ${s(d.pickup_location) || "Clinique vétérinaire AURA, Hammamet"}. Le paiement se fait sur place.`),
        ...note, box([["Numéro de commande", num], ["Total à payer au retrait", dt(d.total)]]), ...follow], ORDER_FOOTER);
    case "order_shipped": {
      const rows: [string, string][] = [["Numéro de commande", num]];
      if (s(d.carrier)) rows.push(["Transporteur", s(d.carrier)]);
      if (s(d.tracking_number)) rows.push(["Numéro de suivi", s(d.tracking_number)]);
      rows.push(["Total à payer à la livraison", dt(d.total)]);
      return layout(`Commande ${num} en route`, [hello,
        p("Votre commande a été remise au transporteur. Le livreur vous contacte avant son passage."),
        ...note, box(rows), whereBlock(d), ...follow], ORDER_FOOTER);
    }
    case "order_delivered":
      return layout(pickup ? `Commande ${num} retirée` : `Commande ${num} livrée`, [hello,
        p("Merci pour votre confiance. Nous espérons que votre compagnon est content."),
        ...(d.is_account && s(d.site_url) ? [p("Votre avis aide les autres maîtres à choisir : vous pouvez noter les produits reçus depuis « Mes commandes »."), button("Donner mon avis", `${s(d.site_url)}/compte/commandes/`)] : []),
        ...note], ORDER_FOOTER);
    case "order_cancelled":
      return layout(`Commande ${num} annulée`, [hello,
        p("Votre commande a été annulée. Vous n'avez rien à payer."),
        ...note, ...(shop ? [button("Retourner sur la boutique", shop)] : [])], ORDER_FOOTER);
    case "staff_new_order": {
      const who = `${s(d.first_name)} ${s(d.last_name)}`.trim();
      const rows: [string, string][] = [["Client", who], ["Téléphone", tel(d.phone)]];
      if (s(d.email)) rows.push(["E-mail", s(d.email)]);
      if (s(d.notes)) rows.push(["Note du client", s(d.notes)]);
      return layout(`Nouvelle commande ${num}`, [
        p("Une commande vient d'arriver. Appelez le client pour la confirmer."),
        box(rows), orderTable(d), whereBlock(d),
        ...(s(d.site_url) ? [button("Ouvrir dans l'administration", `${s(d.site_url)}/admin/commandes/`)] : [])],
        "Message automatique destiné à l'équipe AURA PET SHOP.");
    }
    case "staff_notice": {
      // Information pour l'équipe : message de contact reçu, commande annulée par son client.
      const rows = (Array.isArray(d.rows) ? d.rows : []).filter((r): r is unknown[] => Array.isArray(r) && r.length === 2 && !!s(r[1]) && s(r[1]) !== "—")
        .map((r) => [s(r[0]), s(r[1])] as [string, string]);
      const url = s(d.site_url) && s(d.admin_path).startsWith("/") ? `${s(d.site_url)}${s(d.admin_path)}` : "";
      return layout(s(d.title) || "Information", [
        ...(s(d.intro) ? [p(s(d.intro))] : []),
        ...(rows.length ? [box(rows)] : []),
        ...(s(d.message) ? s(d.message).split(/\n{2,}/).map((x) => p(x)) : []),
        ...(url ? [button("Ouvrir dans l'administration", url)] : [])],
        "Message automatique destiné à l'équipe AURA PET SHOP.");
    }
    case "back_in_stock": {
      const name = [s(d.product_name), s(d.variant_label)].filter(Boolean).join(" – ");
      // « En stock » ne se dit que du stock AURA : la base fournit le bon titre (sinon « De nouveau disponible »).
      return layout(s(d.title) || "De retour en stock", [
        p("Bonjour,"), p(`Bonne nouvelle : ${name} est de nouveau disponible.`),
        ...(n(d.price) !== null ? [box([["Prix", dt(d.price)]])] : []),
        ...(link(d, d.product_path) ? [button("Voir le produit", link(d, d.product_path))] : []),
        small("Les quantités sont limitées : la disponibilité est confirmée au moment de la commande.")],
        "AURA PET SHOP — vous recevez ce message parce que vous avez demandé à être prévenu du retour de ce produit. C'est le seul message envoyé pour cette demande.");
    }
    case "test":
      return layout("L'envoi des e-mails fonctionne", [
        p("Si vous lisez ce message, les e-mails automatiques d'AURA PET SHOP sont bien configurés."),
        small("Les clients recevront un e-mail à chaque étape de leur commande : reçue, confirmée, expédiée ou prête à retirer, livrée.")],
        "Message d'essai envoyé depuis l'administration AURA PET SHOP.");

    // ───── Suites d'une action du client ─────
    case "newsletter_confirm": {
      const url = link(d, d.confirm_path);
      if (!url) throw new Error("Adresse du site non réglée : lien de confirmation impossible.");
      return layout("Confirmez votre inscription", [
        p("Bonjour,"),
        p("Vous avez demandé à recevoir les conseils et les offres d'AURA PET SHOP. Un clic suffit pour confirmer cette adresse."),
        button("Confirmer mon inscription", url),
        small("Vous n'êtes pas à l'origine de cette demande ? Ignorez ce message : sans confirmation, vous ne recevrez rien.")],
        "AURA PET SHOP — message envoyé une seule fois, suite à une inscription sur notre site.");
    }
    case "review_request": {
      const items = (Array.isArray(d.products) ? d.products : []).map((x) => s(x)).filter(Boolean).slice(0, 6);
      const url = link(d, "/compte/commandes/");
      return layout("Comment s'est passée votre commande ?", [hello,
        p(`Votre commande ${num} est arrivée il y a quelques jours. Votre avis aide les autres maîtres à choisir, et nous aide à mieux sélectionner nos produits.`),
        ...(items.length ? [{ html: `<ul style="margin:0 0 16px;padding-left:20px;font-size:15px;line-height:1.6;color:#0F2A4D">${items.map((i) => `<li>${i.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")}</li>`).join("")}</ul>`, text: items.map((i) => `- ${i}`).join("\n") }] : []),
        ...(url ? [button("Donner mon avis", url)] : []),
        small("Une note et quelques mots suffisent. Votre avis est publié avec votre prénom et l'initiale de votre nom.")],
        "AURA PET SHOP — message envoyé une seule fois, à la suite de votre commande.");
    }

    // ───── Conseils et offres (accord préalable, désabonnement en un clic) ─────
    case "welcome":
      return offer("Bienvenue chez AURA PET SHOP", d, [hello,
        p("Merci de votre confiance. Voici ce que vous recevrez de notre part : des conseils pour bien choisir, un rappel quand il est temps de recommander, et les offres du moment. Un e-mail de temps en temps, jamais plus."),
        ...promo(d),
        box([["Paiement", "à la livraison, en espèces"], ["Livraison", "partout en Tunisie"], ["Retrait", "gratuit à la clinique vétérinaire AURA"]]),
        ...(shop ? [button("Découvrir la boutique", shop),
          textLink("Vous hésitez entre plusieurs croquettes ?", "Trouver la bonne alimentation en quelques questions", link(d, "/trouver-son-alimentation/"))] : [])],
        "Conseils, rappels de réassort et offres : voici ce que vous recevrez.");
    case "cart_reminder": {
      const url = link(d, d.restore_path);
      return offer("Votre panier vous attend", d, [hello,
        p("Vous avez mis ces articles de côté sans terminer la commande. Ils vous attendent : un clic suffit pour retrouver votre panier."),
        lines(d, { totals: true }),
        ...(url ? [button("Reprendre mon panier", url)] : []),
        small("Les prix et la disponibilité sont ceux d'aujourd'hui. Vous payez à la livraison ou au retrait, sans compte bancaire en ligne.")],
        "Vos articles sont toujours disponibles.");
    }
    case "reorder_reminder": {
      const url = link(d, d.restore_path);
      return offer("Bientôt la fin du sac ?", d, [hello,
        p(`Votre commande ${num} est arrivée il y a quelques semaines. Si la réserve baisse, voici les mêmes articles, prêts à être recommandés.`),
        lines(d),
        ...(url ? [button("Recommander en un clic", url)] : []),
        small("Vous pourrez modifier les quantités avant de valider. Les prix sont ceux d'aujourd'hui.")],
        "Les mêmes articles, prêts à être recommandés.");
    }
    case "price_drop": {
      const name = [s(d.product_name), s(d.variant_label)].filter(Boolean).join(" – ");
      const url = link(d, d.product_path);
      return offer("Prix en baisse sur un de vos favoris", d, [hello,
        p(`${name} vient de baisser.`),
        box([["Nouveau prix", dt(d.price)], ["Ancien prix", dt(d.old_price)]]),
        ...(url ? [button("Voir le produit", url)] : []),
        small("Le prix peut évoluer : il est confirmé au moment de la commande.")],
        `${name} : ${dt(d.price)} au lieu de ${dt(d.old_price)}.`);
    }
    case "winback": {
      const pets = names(d.pets), cards = products(d);
      return offer("Des nouvelles d'AURA PET SHOP", d, [hello,
        p(pets ? `Cela fait un moment. Comment ${Array.isArray(d.pets) && d.pets.length > 1 ? "vont" : "va"} ${pets} ?` : "Cela fait un moment que nous ne vous avons pas vu."),
        ...(cards.html ? [p("Voici les promotions du moment :"), cards] : [p("Croquettes, litières, friandises, accessoires : la boutique reste ouverte, avec paiement à la livraison et retrait gratuit à la clinique vétérinaire AURA.")]),
        ...(shop ? [button(cards.html ? "Voir toutes les promotions" : "Revenir sur la boutique", cards.html ? link(d, "/promotions/") : shop)] : [])],
        "Des nouvelles de la boutique.");
    }
    case "pet_birthday": {
      const pet = s(d.pet_name), age = n(d.age), dog = d.species === "chien";
      const url = link(d, dog ? "/chien/friandises-et-os-a-macher/" : "/chat/friandises/");
      return offer(`Joyeux anniversaire ${pet} !`, d, [hello,
        p(age !== null && age > 0 ? `${pet} fête ses ${age} an${age > 1 ? "s" : ""} aujourd'hui. Toute l'équipe lui souhaite un bel anniversaire.` : `C'est l'anniversaire de ${pet}. Toute l'équipe lui souhaite une belle journée.`),
        ...promo(d),
        ...(url ? [button(dog ? "Voir les friandises pour chien" : "Voir les friandises pour chat", url)] : [])],
        `Une pensée pour ${pet}.`);
    }
    case "campaign": {
      const paragraphs = s(d.intro).split(/\n+/).map((t) => t.trim()).filter(Boolean).map(p);
      const cta = link(d, d.cta_path);
      return offer(s(d.title) || "AURA PET SHOP", d, [hello, ...paragraphs, products(d),
        ...(cta ? [button(s(d.cta_label) || "Voir sur la boutique", cta)] : [])],
        s(d.preheader) || undefined);
    }
    default:
      throw new Error(`Modèle inconnu : ${kind}`);
  }
}
