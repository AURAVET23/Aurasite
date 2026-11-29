// AURA PET SHOP — envoi des e-mails automatiques (fonction Edge Supabase).
//
// La base dépose les messages dans public.email_outbox ; cette fonction les met en forme
// et les envoie. Elle ne reçoit aucun paramètre : l'appeler ne fait que vider la file.
//
// Secrets à définir dans Supabase (Edge Functions > Secrets) — jamais dans le code :
//   MAIL_FROM      expéditeur, ex.  AURA PET SHOP <commandes@votre-domaine.tn>
//   SMTP_HOST      ex. smtp.hostinger.com        SMTP_PORT  465 (SSL ; les ports 25 et 587 sont fermés ici)
//   SMTP_USER      adresse de la boîte           SMTP_PASS  son mot de passe
//   MAIL_REPLY_TO  (facultatif) adresse de réponse
//   — ou, à la place du SMTP —  RESEND_API_KEY
// Sans ces secrets, les messages sont marqués « non envoyé » : rien ne part plus tard par surprise.
import { createClient } from "npm:@supabase/supabase-js@2";
import nodemailer from "npm:nodemailer@6.9.16";
import { render, type Mail } from "./templates.ts";

type Row = { id: string; kind: string; to_email: string; subject: string; payload: Record<string, unknown> };

const env = (k: string) => (Deno.env.get(k) ?? "").trim();

function secretKey(): string {
  try {
    const keys = JSON.parse(env("SUPABASE_SECRET_KEYS") || "{}");
    if (typeof keys.default === "string" && keys.default) return keys.default;
  } catch { /* variable absente ou illisible : clé historique ci-dessous */ }
  return env("SUPABASE_SERVICE_ROLE_KEY");
}
function publicKeys(): string[] {
  const out: string[] = [];
  try { out.push(...Object.values(JSON.parse(env("SUPABASE_PUBLISHABLE_KEYS") || "{}")).filter((v): v is string => typeof v === "string")); } catch { /* idem */ }
  if (env("SUPABASE_ANON_KEY")) out.push(env("SUPABASE_ANON_KEY"));
  return out;
}

// ---------------------------------------------------------------------------
// Transport
// ---------------------------------------------------------------------------
type Sender = (to: string, subject: string, mail: Mail) => Promise<void>;

function makeSender(): Sender | null {
  const from = env("MAIL_FROM"), replyTo = env("MAIL_REPLY_TO") || undefined;
  if (!from) return null;
  if (env("SMTP_HOST") && env("SMTP_USER") && env("SMTP_PASS")) {
    const port = Number(env("SMTP_PORT") || "465");
    const transport = nodemailer.createTransport({
      host: env("SMTP_HOST"), port, secure: port === 465,
      auth: { user: env("SMTP_USER"), pass: env("SMTP_PASS") },
      connectionTimeout: 15000, greetingTimeout: 15000, socketTimeout: 20000,
    });
    return async (to, subject, mail) => { await transport.sendMail({ from, to, replyTo, subject, html: mail.html, text: mail.text }); };
  }
  if (env("RESEND_API_KEY")) {
    return async (to, subject, mail) => {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${env("RESEND_API_KEY")}` },
        body: JSON.stringify({ from, to: [to], reply_to: replyTo, subject, html: mail.html, text: mail.text }),
      });
      if (!res.ok) throw new Error(`Service d'envoi : ${res.status} ${(await res.text()).slice(0, 200)}`);
    };
  }
  return null;
}

// ---------------------------------------------------------------------------
// Traitement de la file
// ---------------------------------------------------------------------------
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  // Seuls les appelants qui présentent la clé publique du projet déclenchent l'envoi (la base, l'administration).
  const key = req.headers.get("apikey") ?? "";
  if (!key || !publicKeys().includes(key)) return json({ error: "Clé du projet absente ou inconnue." }, 401);

  const sb = createClient(env("SUPABASE_URL"), secretKey(), { auth: { persistSession: false, autoRefreshToken: false } });
  const send = makeSender();
  let claimed = 0, sent = 0, failed = 0;

  for (let batch = 0; batch < 3; batch++) {
    const { data, error } = await sb.rpc("email_claim", { p_limit: 20, p_configured: send !== null });
    if (error) { console.error("email_claim :", error.message); return json({ error: "Lecture de la file impossible." }, 500); }
    const rows = (data ?? []) as Row[];
    if (!send || rows.length === 0) break;
    claimed += rows.length;
    for (const row of rows) {
      let failure: string | null = null;
      try { await send(row.to_email, row.subject, render(row.kind, row.payload ?? {})); }
      catch (e) { failure = e instanceof Error ? e.message : String(e); }
      await sb.rpc("email_mark", { p_id: row.id, p_ok: failure === null, p_error: failure });
      if (failure === null) sent++; else failed++;
    }
    if (rows.length < 20) break;
  }
  return json({ configured: send !== null, claimed, sent, failed });
});
