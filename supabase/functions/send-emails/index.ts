// AURA PET SHOP — fonction Edge des e-mails. Trois usages, reconnus à la forme de l'appel :
//
//   1. File d'attente  (appel de la base, en-tête « apikey » = clé publique du projet)
//      -> met en forme et envoie les e-mails déposés dans public.email_outbox.
//   2. E-mails de connexion  (appel signé de Supabase Auth, « Send Email Hook »)
//      -> confirmation d'adresse, nouveau mot de passe, changement d'adresse : envoi immédiat.
//   3. Désabonnement en un clic  (?desabonner=<jeton>, lien présent dans chaque e-mail d'offres)
//
// Secrets à définir dans Supabase (Edge Functions > Secrets) — jamais dans le code :
//   MAIL_FROM               expéditeur, ex.  AURA PET SHOP <commandes@votre-domaine.tn>
//   MAIL_REPLY_TO           (facultatif) adresse de réponse
//   CLOUDFLARE_ACCOUNT_ID   + CLOUDFLARE_API_TOKEN : e-mails de suivi et de connexion par Cloudflare
//   SMTP_HOST, SMTP_PORT (465), SMTP_USER, SMTP_PASS : boîte de la boutique — sert aux e-mails d'offres,
//                           et au suivi si Cloudflare n'est pas configuré (ports 25 et 587 fermés ici)
//   RESEND_API_KEY          (facultatif) à la place du SMTP
//   SEND_EMAIL_HOOK_SECRET  secret généré par Supabase (Authentication > Hooks > Send Email)
//
// Cloudflare n'accepte que les e-mails déclenchés par une action du client : les e-mails d'offres
// ne passent jamais par lui. Sans service configuré pour une famille, ses messages sont marqués
// « non envoyé » : rien ne part plus tard par surprise.
import { createClient } from "npm:@supabase/supabase-js@2";
import nodemailer from "npm:nodemailer@6.9.16";
import { MARKETING, render } from "./templates.ts";
import { type AuthEmail, authEmails } from "./auth-templates.ts";
import { verify } from "./webhook.ts";
import { type Sender, chooseSenders, cloudflareSender, resendSender } from "./transport.ts";

type Row = { id: string; kind: string; category: string; to_email: string; subject: string; payload: Record<string, unknown> };

const env = (k: string) => (Deno.env.get(k) ?? "").trim();
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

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
const admin = () => createClient(env("SUPABASE_URL"), secretKey(), { auth: { persistSession: false, autoRefreshToken: false } });

function senders(): { transactional: Sender | null; marketing: Sender | null } {
  const from = env("MAIL_FROM"), replyTo = env("MAIL_REPLY_TO") || undefined;
  if (!from) return { transactional: null, marketing: null };
  const cloudflare = env("CLOUDFLARE_ACCOUNT_ID") && env("CLOUDFLARE_API_TOKEN") ? cloudflareSender(env("CLOUDFLARE_ACCOUNT_ID"), env("CLOUDFLARE_API_TOKEN"), from, replyTo) : null;
  let smtp: Sender | null = null;
  if (env("SMTP_HOST") && env("SMTP_USER") && env("SMTP_PASS")) {
    const port = Number(env("SMTP_PORT") || "465");
    const transport = nodemailer.createTransport({
      host: env("SMTP_HOST"), port, secure: port === 465,
      auth: { user: env("SMTP_USER"), pass: env("SMTP_PASS") },
      connectionTimeout: 15000, greetingTimeout: 15000, socketTimeout: 20000,
    });
    smtp = async (to, subject, mail, headers) => { await transport.sendMail({ from, to, replyTo, subject, html: mail.html, text: mail.text, headers }); };
  }
  const resend = env("RESEND_API_KEY") ? resendSender(env("RESEND_API_KEY"), from, replyTo) : null;
  return chooseSenders({ cloudflare, smtp, resend });
}
const reason = (e: unknown) => (e instanceof Error ? e.message : String(e));

// ---------------------------------------------------------------------------
// 3. Désabonnement en un clic
// ---------------------------------------------------------------------------
async function unsubscribe(req: Request, token: string): Promise<Response> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(token)) return json({ error: "Lien invalide." }, 400);
  const sb = admin();
  if (req.method !== "POST") {
    // Clic dans l'e-mail : la page du site explique et propose de se réabonner.
    const { data } = await sb.from("settings").select("value").eq("key", "site.url").maybeSingle();
    const site = typeof data?.value === "string" ? data.value.replace(/\/$/, "") : "";
    if (site) return Response.redirect(`${site}/desabonnement/?t=${token}`, 302);
  }
  // Bouton « Se désabonner » de la messagerie (appel POST), ou site pas encore en ligne.
  const { error } = await sb.rpc("unsubscribe_email", { p_token: token });
  if (error) return json({ error: "Ce lien de désabonnement n'est plus valable." }, 400);
  return new Response("Vous ne recevrez plus les e-mails d'offres d'AURA PET SHOP.", { status: 200, headers: { "Content-Type": "text/plain; charset=utf-8" } });
}

// ---------------------------------------------------------------------------
// 2. E-mails de connexion (Supabase Auth)
// ---------------------------------------------------------------------------
const hookError = (status: number, message: string) => json({ error: { http_code: status, message } }, status);

async function authHook(req: Request): Promise<Response> {
  const body = await req.text();
  if (!(await verify(env("SEND_EMAIL_HOOK_SECRET"), req.headers, body))) return hookError(401, "Signature invalide.");
  let payload: { user?: Record<string, string>; email_data?: Record<string, string> };
  try { payload = JSON.parse(body); } catch { return hookError(400, "Demande illisible."); }
  const emails: AuthEmail[] = authEmails(env("SUPABASE_URL"), payload.user ?? {}, payload.email_data ?? {}).filter((e) => e.to);
  if (!emails.length) return json({});
  const sb = admin();
  const log = (e: AuthEmail, ok: boolean, error: string | null) => sb.rpc("email_log", { p_kind: e.kind, p_to: e.to, p_subject: e.subject, p_ok: ok, p_error: error });
  const { transactional } = senders();
  if (!transactional) {
    for (const e of emails) await log(e, false, "Envoi non configuré (identifiants de messagerie absents).");
    return hookError(500, "L'envoi d'e-mails n'est pas encore configuré.");
  }
  for (const e of emails) {
    try { await transactional(e.to, e.subject, e.mail); await log(e, true, null); }
    catch (err) { await log(e, false, reason(err)); console.error("auth email :", reason(err)); return hookError(500, "L'e-mail n'a pas pu être envoyé."); }
  }
  return json({});
}

// ---------------------------------------------------------------------------
// 1. File d'attente
// ---------------------------------------------------------------------------
async function queue(req: Request): Promise<Response> {
  // Seuls les appelants qui présentent la clé publique du projet déclenchent l'envoi (la base, l'administration).
  const key = req.headers.get("apikey") ?? "";
  if (!key || !publicKeys().includes(key)) return json({ error: "Clé du projet absente ou inconnue." }, 401);

  const sb = admin();
  const { transactional, marketing } = senders();
  const self = `${env("SUPABASE_URL").replace(/\/$/, "")}/functions/v1/send-emails`;
  let claimed = 0, sent = 0, failed = 0;

  for (let batch = 0; batch < 3; batch++) {
    const { data, error } = await sb.rpc("email_claim", { p_limit: 20, p_transactional: transactional !== null, p_marketing: marketing !== null });
    if (error) { console.error("email_claim :", error.message); return json({ error: "Lecture de la file impossible." }, 500); }
    const rows = (data ?? []) as Row[];
    if (rows.length === 0) break;
    claimed += rows.length;
    for (const row of rows) {
      let failure: string | null = null;
      try {
        const offer = row.category === "marketing" || MARKETING.has(row.kind);
        const send = offer ? marketing : transactional;
        if (!send) throw new Error("Service d'envoi non configuré pour cette famille d'e-mails.");
        const token = typeof row.payload?.unsubscribe_token === "string" ? row.payload.unsubscribe_token : "";
        const headers = offer && token ? { "List-Unsubscribe": `<${self}?desabonner=${token}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } : undefined;
        await send(row.to_email, row.subject, render(row.kind, row.payload ?? {}), headers);
      } catch (e) { failure = reason(e); }
      await sb.rpc("email_mark", { p_id: row.id, p_ok: failure === null, p_error: failure });
      if (failure === null) sent++; else failed++;
    }
    if (rows.length < 20) break;
  }
  return json({ transactional: transactional !== null, marketing: marketing !== null, claimed, sent, failed });
}

Deno.serve((req) => {
  const token = new URL(req.url).searchParams.get("desabonner");
  if (token !== null) return unsubscribe(req, token);
  if (req.headers.has("webhook-signature")) return authHook(req);
  return queue(req);
});
