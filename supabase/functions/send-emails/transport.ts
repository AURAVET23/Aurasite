// Envoi par les services qui s'appellent en HTTP (Cloudflare, Resend). Fichier sans dépendance externe.
// Le SMTP, qui a besoin d'une bibliothèque, est branché dans index.ts.
import type { Mail } from "./layout.ts";

export type Sender = (to: string, subject: string, mail: Mail, headers?: Record<string, string>) => Promise<void>;
type Fetch = typeof fetch;

/** « AURA PET SHOP <commandes@domaine.tn> » -> { name, address } */
export function parseFrom(from: string): { name: string; address: string } {
  const m = /^\s*(.*?)\s*<\s*([^<>\s]+@[^<>\s]+)\s*>\s*$/.exec(from);
  return m ? { name: m[1].replace(/^"|"$/g, ""), address: m[2] } : { name: "", address: from.trim() };
}

/** Cloudflare Email Service : réservé aux e-mails déclenchés par une action du client (jamais d'offres). */
export function cloudflareSender(accountId: string, apiToken: string, from: string, replyTo?: string, fetcher: Fetch = fetch): Sender {
  const sender = parseFrom(from);
  return async (to, subject, mail) => {
    const res = await fetcher(`https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/email/sending/send`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiToken}` },
      body: JSON.stringify({ to, from: sender.name ? { address: sender.address, name: sender.name } : { address: sender.address }, subject, html: mail.html, text: mail.text, ...(replyTo ? { reply_to: replyTo } : {}) }),
    });
    let data: { success?: boolean; errors?: { code?: number | string; message?: string }[]; result?: { delivered?: string[]; queued?: string[]; permanent_bounces?: string[] } } = {};
    try { data = await res.json(); } catch { /* corps vide ou illisible : on juge sur le code HTTP */ }
    if (!res.ok || data.success === false) {
      const reason = (data.errors ?? []).map((e) => [e.code, e.message].filter(Boolean).join(" ")).filter(Boolean).join(" ; ");
      throw new Error(`Cloudflare : ${res.status}${reason ? ` ${reason}` : ""}`.slice(0, 300));
    }
    if ((data.result?.permanent_bounces ?? []).map((a) => a.toLowerCase()).includes(to.toLowerCase())) throw new Error("Cloudflare : adresse refusée (inexistante ou bloquée).");
  };
}

export function resendSender(apiKey: string, from: string, replyTo?: string, fetcher: Fetch = fetch): Sender {
  return async (to, subject, mail, headers) => {
    const res = await fetcher("https://api.resend.com/emails", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({ from, to: [to], reply_to: replyTo, subject, html: mail.html, text: mail.text, ...(headers && Object.keys(headers).length ? { headers } : {}) }),
    });
    if (!res.ok) throw new Error(`Service d'envoi : ${res.status} ${(await res.text()).slice(0, 200)}`);
  };
}

/** Répartition des services : Cloudflare ne porte que le suivi ; les offres passent par SMTP ou Resend. */
export function chooseSenders(available: { cloudflare?: Sender | null; smtp?: Sender | null; resend?: Sender | null }): { transactional: Sender | null; marketing: Sender | null } {
  return {
    transactional: available.cloudflare ?? available.smtp ?? available.resend ?? null,
    marketing: available.smtp ?? available.resend ?? null,
  };
}
