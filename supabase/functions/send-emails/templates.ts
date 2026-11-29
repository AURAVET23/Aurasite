// AURA PET SHOP — modèles des e-mails automatiques (texte et mise en forme).
// Fichier sans dépendance : il sert à la fonction d'envoi et aux essais locaux (tests/emails.mjs).

export type Mail = { html: string; text: string };

const NAVY = "#0F2A4D", CORAL = "#E8705F", CREAM = "#FFF9F3", PEACH = "#F9E4DA", MUTED = "#5B6B82";
const esc = (v: unknown) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const s = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : "");
const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
/** 18000 millimes -> « 18,000 DT » (même écriture que sur le site). */
const dt = (millimes: unknown) => {
  const v = n(millimes) ?? 0, whole = Math.trunc(v / 1000), frac = String(Math.abs(v) % 1000).padStart(3, "0");
  return `${String(whole).replace(/\B(?=(\d{3})+(?!\d))/g, " ")},${frac} DT`;
};

/** +21620123456 -> « 20 123 456 » (numéro tunisien, comme on le dicte). */
const tel = (v: unknown) => {
  const m = /^\+216(\d{2})(\d{3})(\d{3})$/.exec(s(v));
  return m ? `${m[1]} ${m[2]} ${m[3]}` : s(v);
};

type Block = { html: string; text: string };
const p = (text: string): Block => ({ html: `<p style="margin:0 0 14px;font-size:16px;line-height:1.55;color:${NAVY}">${esc(text)}</p>`, text });
const small = (text: string): Block => ({ html: `<p style="margin:0 0 14px;font-size:14px;line-height:1.5;color:${MUTED}">${esc(text)}</p>`, text });
const button = (label: string, url: string): Block => ({
  html: `<p style="margin:22px 0"><a href="${esc(url)}" style="display:inline-block;background:${CORAL};color:${NAVY};font-weight:700;font-size:16px;text-decoration:none;padding:13px 26px;border-radius:999px">${esc(label)}</a></p>`,
  text: `${label} : ${url}`,
});
const box = (rows: [string, string][]): Block => ({
  html: `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 18px;background:${CREAM};border-radius:14px"><tr><td style="padding:14px 18px">${rows.map(([k, v]) => `<p style="margin:0 0 6px;font-size:14px;line-height:1.5;color:${NAVY}"><span style="color:${MUTED}">${esc(k)} : </span><strong>${esc(v)}</strong></p>`).join("")}</td></tr></table>`,
  text: rows.map(([k, v]) => `${k} : ${v}`).join("\n"),
});

function orderTable(d: Record<string, unknown>): Block {
  const lines = Array.isArray(d.lines) ? (d.lines as Record<string, unknown>[]) : [];
  const cell = `padding:10px 0;border-bottom:1px solid ${PEACH};font-size:14px;line-height:1.45;color:${NAVY}`;
  const rows = lines.map((l) => `<tr><td style="${cell}"><strong>${esc(l.name)}</strong>${s(l.label) ? `<br><span style="color:${MUTED}">${esc(l.label)}</span>` : ""}<br><span style="color:${MUTED}">${esc(l.qty)} × ${dt(l.unit)}</span></td><td align="right" style="${cell};white-space:nowrap;vertical-align:top">${dt(l.total)}</td></tr>`).join("");
  const pickup = d.delivery_method === "pickup";
  const totals: [string, string][] = [["Sous-total", dt(d.subtotal)]];
  if ((n(d.discount) ?? 0) > 0) totals.push([s(d.promo_code) ? `Réduction (${s(d.promo_code)})` : "Réduction", `− ${dt(d.discount)}`]);
  totals.push([pickup ? "Retrait" : "Livraison", pickup ? "Gratuit" : n(d.shipping) === null ? "À confirmer par téléphone" : n(d.shipping) === 0 ? "Offerte" : dt(d.shipping)]);
  const totalLabel = !pickup && n(d.shipping) === null ? "Total hors livraison" : pickup ? "Total à payer au retrait" : "Total à payer à la livraison";
  const tot = totals.map(([k, v]) => `<tr><td style="padding:6px 0;font-size:14px;color:${MUTED}">${esc(k)}</td><td align="right" style="padding:6px 0;font-size:14px;color:${NAVY};white-space:nowrap">${esc(v)}</td></tr>`).join("");
  return {
    html: `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 18px">${rows}${tot}<tr><td style="padding:10px 0 0;font-size:16px;font-weight:700;color:${NAVY}">${esc(totalLabel)}</td><td align="right" style="padding:10px 0 0;font-size:18px;font-weight:800;color:${NAVY};white-space:nowrap">${dt(d.total)}</td></tr></table>`,
    text: [...lines.map((l) => `- ${l.name}${s(l.label) ? ` (${s(l.label)})` : ""} : ${l.qty} × ${dt(l.unit)} = ${dt(l.total)}`), ...totals.map(([k, v]) => `${k} : ${v}`), `${totalLabel} : ${dt(d.total)}`].join("\n"),
  };
}
function whereBlock(d: Record<string, unknown>): Block {
  if (d.delivery_method === "pickup") return box([["Retrait", s(d.pickup_location) || "Hammamet"], ["Paiement", "sur place, au retrait"]]);
  const place = [s(d.address), [s(d.city), s(d.governorate)].filter(Boolean).join(", ")].filter(Boolean).join(" — ");
  return box([["Livraison", place], ["Paiement", "à la livraison"]]);
}
const trackUrl = (d: Record<string, unknown>) => (s(d.site_url) && s(d.track_path) ? s(d.site_url) + s(d.track_path) : "");

function layout(title: string, blocks: Block[], footer: string): Mail {
  const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title></head>
<body style="margin:0;padding:0;background:${CREAM};font-family:Arial,Helvetica,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${CREAM}"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px">
<tr><td style="padding:6px 8px 18px;font-size:20px;font-weight:800;letter-spacing:.02em;color:${NAVY}">AURA <span style="color:${CORAL}">PET SHOP</span></td></tr>
<tr><td style="background:#ffffff;border-radius:22px;padding:28px 26px">
<h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;color:${NAVY}">${esc(title)}</h1>
${blocks.map((b) => b.html).join("\n")}
</td></tr>
<tr><td style="padding:18px 8px;font-size:12px;line-height:1.5;color:${MUTED}">${esc(footer)}</td></tr>
</table></td></tr></table></body></html>`;
  const text = [title, "", ...blocks.map((b) => b.text), "", footer].join("\n");
  return { html, text };
}

const ORDER_FOOTER = "AURA PET SHOP — animalerie en ligne pour chats et chiens. Vous recevez ce message parce que vous avez passé une commande sur notre site.";

export function render(kind: string, d: Record<string, unknown>): Mail {
  const hello = p(s(d.first_name) ? `Bonjour ${s(d.first_name)},` : "Bonjour,");
  const num = s(d.number), pickup = d.delivery_method === "pickup", url = trackUrl(d);
  const follow = url ? [button("Suivre ma commande", url)] : [];
  const note = s(d.note) ? [box([["Message de l'équipe", s(d.note)]])] : [];
  switch (kind) {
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
        p(`Votre commande vous attend : ${s(d.pickup_location) || "Hammamet"}. Le paiement se fait sur place.`),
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
        ...note, ...(s(d.site_url) ? [button("Retourner sur la boutique", `${s(d.site_url)}/`)] : [])], ORDER_FOOTER);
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
    case "back_in_stock": {
      const name = [s(d.product_name), s(d.variant_label)].filter(Boolean).join(" – ");
      return layout("De retour en stock", [
        p("Bonjour,"), p(`Bonne nouvelle : ${name} est de nouveau disponible.`),
        ...(n(d.price) !== null ? [box([["Prix", dt(d.price)]])] : []),
        ...(s(d.site_url) && s(d.product_path) ? [button("Voir le produit", s(d.site_url) + s(d.product_path))] : []),
        small("Les quantités sont limitées : la disponibilité est confirmée au moment de la commande.")],
        "AURA PET SHOP — vous recevez ce message parce que vous avez demandé à être prévenu du retour de ce produit. C'est le seul message envoyé pour cette demande.");
    }
    case "test":
      return layout("L'envoi des e-mails fonctionne", [
        p("Si vous lisez ce message, les e-mails automatiques d'AURA PET SHOP sont bien configurés."),
        small("Les clients recevront un e-mail à chaque étape de leur commande : reçue, confirmée, expédiée ou prête à retirer, livrée.")],
        "Message d'essai envoyé depuis l'administration AURA PET SHOP.");
    default:
      throw new Error(`Modèle inconnu : ${kind}`);
  }
}
