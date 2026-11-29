// AURA PET SHOP — briques communes à tous les e-mails (mise en page, formats).
// Fichier sans dépendance : utilisé par la fonction d'envoi et par les essais locaux.

export type Mail = { html: string; text: string };
export type Block = { html: string; text: string };
export type Data = Record<string, unknown>;

export const NAVY = "#0F2A4D", CORAL = "#E8705F", CREAM = "#FFF9F3", PEACH = "#F9E4DA", MUTED = "#5B6B82";

export const esc = (v: unknown) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export const s = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : "");
export const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
export const list = (v: unknown): Data[] => (Array.isArray(v) ? (v.filter((x) => x && typeof x === "object") as Data[]) : []);

/** 18000 millimes -> « 18,000 DT » (même écriture que sur le site). */
export const dt = (millimes: unknown) => {
  const v = n(millimes) ?? 0, whole = Math.trunc(v / 1000), frac = String(Math.abs(v) % 1000).padStart(3, "0");
  return `${String(whole).replace(/\B(?=(\d{3})+(?!\d))/g, " ")},${frac} DT`;
};
/** +21620123456 -> « 20 123 456 » (numéro tunisien, comme on le dicte). */
export const tel = (v: unknown) => {
  const m = /^\+216(\d{2})(\d{3})(\d{3})$/.exec(s(v));
  return m ? `${m[1]} ${m[2]} ${m[3]}` : s(v);
};
/** Adresse complète d'une page du site, ou "" si l'adresse du site n'est pas réglée. */
export const link = (d: Data, path: unknown) => (s(d.site_url) && s(path).startsWith("/") ? s(d.site_url) + s(path) : "");

export const p = (text: string): Block => ({ html: `<p style="margin:0 0 14px;font-size:16px;line-height:1.55;color:${NAVY}">${esc(text)}</p>`, text });
export const small = (text: string): Block => ({ html: `<p style="margin:0 0 14px;font-size:14px;line-height:1.5;color:${MUTED}">${esc(text)}</p>`, text });
export const button = (label: string, url: string): Block => ({
  html: `<p style="margin:22px 0"><a href="${esc(url)}" style="display:inline-block;background:${CORAL};color:${NAVY};font-weight:700;font-size:16px;text-decoration:none;padding:13px 26px;border-radius:999px">${esc(label)}</a></p>`,
  text: `${label} : ${url}`,
});
/** Lien secondaire, sous le bouton principal : une phrase, puis le lien souligné. */
export const textLink = (lead: string, label: string, url: string): Block => ({
  html: `<p style="margin:0 0 14px;font-size:15px;line-height:1.55;color:${NAVY}">${esc(lead)} <a href="${esc(url)}" style="color:${NAVY};font-weight:700;text-decoration:underline">${esc(label)}</a></p>`,
  text: `${lead} ${label} : ${url}`,
});
export const box = (rows: [string, string][]): Block => ({
  html: `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 18px;background:${CREAM};border-radius:14px"><tr><td style="padding:14px 18px">${rows.map(([k, v]) => `<p style="margin:0 0 6px;font-size:14px;line-height:1.5;color:${NAVY}"><span style="color:${MUTED}">${esc(k)} : </span><strong>${esc(v)}</strong></p>`).join("")}</td></tr></table>`,
  text: rows.map(([k, v]) => `${k} : ${v}`).join("\n"),
});
/** Code à saisir (vérification d'adresse) : gros chiffres espacés, faciles à recopier. */
export const code = (value: string): Block => ({
  html: `<p style="margin:6px 0 18px;padding:16px 0;background:${CREAM};border-radius:14px;text-align:center;font-family:'Courier New',Courier,monospace;font-size:32px;font-weight:700;letter-spacing:8px;color:${NAVY}">${esc(value)}</p>`,
  text: `Code : ${value}`,
});

/** Lignes d'un panier ou d'une commande, avec vignette quand l'adresse du site est connue. */
export function lines(d: Data, opts: { totals?: boolean } = {}): Block {
  const rows = list(d.lines);
  const cell = `padding:10px 0;border-bottom:1px solid ${PEACH};font-size:14px;line-height:1.45;color:${NAVY};vertical-align:top`;
  const html = rows.map((l) => {
    const img = link(d, l.image);
    const pic = img ? `<td width="64" style="${cell};padding-right:12px"><img src="${esc(img)}" width="56" height="56" alt="" style="display:block;border-radius:10px;background:#ffffff"></td>` : "";
    return `<tr>${pic}<td style="${cell}"><strong>${esc(l.name)}</strong>${s(l.label) ? `<br><span style="color:${MUTED}">${esc(l.label)}</span>` : ""}<br><span style="color:${MUTED}">${esc(l.qty)} × ${dt(l.unit)}</span></td><td align="right" style="${cell};white-space:nowrap">${dt(l.total)}</td></tr>`;
  }).join("");
  const sum = rows.reduce((a, l) => a + (n(l.total) ?? 0), 0);
  const total = opts.totals ? `<tr><td${rows.some((l) => link(d, l.image)) ? ' colspan="2"' : ""} style="padding:10px 0 0;font-size:15px;font-weight:700;color:${NAVY}">Total des articles</td><td align="right" style="padding:10px 0 0;font-size:16px;font-weight:800;color:${NAVY};white-space:nowrap">${dt(sum)}</td></tr>` : "";
  return {
    html: `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 18px">${html}${total}</table>`,
    text: [...rows.map((l) => `- ${l.name}${s(l.label) ? ` (${s(l.label)})` : ""} : ${l.qty} × ${dt(l.unit)} = ${dt(l.total)}`), ...(opts.totals ? [`Total des articles : ${dt(sum)}`] : [])].join("\n"),
  };
}

/** Fiches produit d'un e-mail d'offres : photo, nom, prix du jour, prix barré s'il y a une vraie promotion. */
export function products(d: Data): Block {
  const cards = list(d.products);
  if (!cards.length) return { html: "", text: "" };
  const cell = `padding:12px 0;border-bottom:1px solid ${PEACH};vertical-align:middle`;
  const html = cards.map((c) => {
    const url = link(d, c.path), img = link(d, c.image);
    const price = `${c.from ? '<span style="font-size:12px;color:' + MUTED + '">À partir de </span>' : ""}<strong style="font-size:16px;color:${NAVY}">${dt(c.price)}</strong>${n(c.compare_at) !== null ? ` <span style="font-size:13px;color:${MUTED};text-decoration:line-through">${dt(c.compare_at)}</span>` : ""}`;
    const name = `<span style="font-size:12px;color:${MUTED}">${esc(c.brand)}</span><br><strong style="font-size:15px;line-height:1.4;color:${NAVY}">${esc(c.name)}</strong><br>${price}`;
    return `<tr>${img ? `<td width="88" style="${cell};padding-right:14px"><img src="${esc(img)}" width="80" height="80" alt="" style="display:block;border-radius:12px;background:#ffffff"></td>` : ""}<td style="${cell}">${url ? `<a href="${esc(url)}" style="text-decoration:none">${name}</a>` : name}</td></tr>`;
  }).join("");
  return {
    html: `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 18px">${html}</table>`,
    text: cards.map((c) => `- ${c.name} : ${c.from ? "à partir de " : ""}${dt(c.price)}${n(c.compare_at) !== null ? ` (au lieu de ${dt(c.compare_at)})` : ""}${link(d, c.path) ? ` — ${link(d, c.path)}` : ""}`).join("\n"),
  };
}

/** Code promo réel (désigné dans les réglages et encore valable) : jamais affiché s'il est absent. */
export function promo(d: Data): Block[] {
  const pr = d.promo && typeof d.promo === "object" ? (d.promo as Data) : null;
  if (!pr || !s(pr.code)) return [];
  const cond = n(pr.min_order) !== null ? ` dès ${dt(pr.min_order)} d'achat` : "";
  return [{
    html: `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 18px;background:${PEACH};border-radius:14px"><tr><td style="padding:16px 18px;text-align:center"><p style="margin:0 0 6px;font-size:14px;color:${NAVY}">${esc(s(pr.label))}${esc(cond)} avec le code</p><p style="margin:0;font-family:'Courier New',Courier,monospace;font-size:22px;font-weight:700;letter-spacing:3px;color:${NAVY}">${esc(s(pr.code))}</p></td></tr></table>`,
    text: `${s(pr.label)}${cond} avec le code ${s(pr.code)}`,
  }];
}

export function layout(title: string, blocks: Block[], footer: string, opts: { preheader?: string; unsubscribeUrl?: string } = {}): Mail {
  const body = blocks.filter((b) => b.html || b.text);
  const pre = opts.preheader ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${CREAM}">${esc(opts.preheader)}</div>` : "";
  const unsub = opts.unsubscribeUrl ? ` <a href="${esc(opts.unsubscribeUrl)}" style="color:${MUTED};text-decoration:underline">Se désabonner</a>` : "";
  const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title></head>
<body style="margin:0;padding:0;background:${CREAM};font-family:Arial,Helvetica,sans-serif">${pre}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${CREAM}"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px">
<tr><td style="padding:6px 8px 18px;font-size:20px;font-weight:800;letter-spacing:.02em;color:${NAVY}">AURA <span style="color:${CORAL}">PET SHOP</span></td></tr>
<tr><td style="background:#ffffff;border-radius:22px;padding:28px 26px">
<h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;color:${NAVY}">${esc(title)}</h1>
${body.map((b) => b.html).join("\n")}
</td></tr>
<tr><td style="padding:18px 8px;font-size:12px;line-height:1.5;color:${MUTED}">${esc(footer)}${unsub}</td></tr>
</table></td></tr></table></body></html>`;
  const text = [title, "", ...body.map((b) => b.text), "", footer, ...(opts.unsubscribeUrl ? [`Se désabonner : ${opts.unsubscribeUrl}`] : [])].join("\n");
  return { html, text };
}
