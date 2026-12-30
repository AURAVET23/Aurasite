// Fausse plateforme Supabase, en local : la vraie base de données du projet (migrations + catalogue), servie par
// PostgREST comme sur Supabase, et une connexion par e-mail simplifiée. Sert à essayer la boutique ET l'administration
// avec les vraies règles d'accès, sans toucher à la base en ligne.
//   AURA_PG_KEEP=1 AURA_PG_DB=aura_repetition bash supabase/tests/run_local.sh
//   POSTGREST=/chemin/postgrest node tests/local-backend.mjs
// Comptes : client@, equipe@ (administrateur), gestion@ (gestionnaire) et employe@essai.test (employé), mot de passe « essai-local-2026 » (n'existent qu'ici).
import { createHmac, randomUUID } from "node:crypto";
import { createServer, request } from "node:http";
import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

const DB = process.env.AURA_PG_DB ?? "aura_repetition", PG = process.env.AURA_PG_PORT ?? "54329", PORT = Number(process.env.PORT ?? 54321), REST = PORT + 1;
const SECRET = "cle-locale-sans-valeur-pour-les-essais-seulement", PASSWORD = "essai-local-2026";
const psql = (sql) => execFileSync("psql", ["-X", "-q", "-At", "-v", "ON_ERROR_STOP=1", "-h", "127.0.0.1", "-p", PG, "-U", "postgres", "-d", DB], { input: sql, encoding: "utf8" }).trim();

const users = [
  { id: "00000000-0000-4000-8000-00000000aa01", email: "client@essai.test", meta: { first_name: "Test", last_name: "Automatique", phone: "+21620123456" } },
  { id: "00000000-0000-4000-8000-00000000aa02", email: "equipe@essai.test", meta: { first_name: "Equipe", last_name: "Essai" } },
  { id: "00000000-0000-4000-8000-00000000aa03", email: "gestion@essai.test", meta: { first_name: "Gestion", last_name: "Essai" } },
  { id: "00000000-0000-4000-8000-00000000aa04", email: "employe@essai.test", meta: { first_name: "Employe", last_name: "Essai" } },
].map((u) => ({ ...u, password: PASSWORD }));
const lit = (v) => `'${String(v).replace(/'/g, "''")}'`;
for (const u of users) psql(`insert into auth.users (id, email, raw_user_meta_data) values (${lit(u.id)}, ${lit(u.email)}, ${lit(JSON.stringify(u.meta))}::jsonb) on conflict (id) do nothing;`);
psql(`insert into public.staff (user_id, role) values (${lit(users[1].id)}, 'admin'), (${lit(users[2].id)}, 'manager'), (${lit(users[3].id)}, 'support') on conflict do nothing;`);

psql(`update public.profiles set phone = '+21620123456' where id = ${lit(users[0].id)};`);
const conf = join(mkdtempSync(join(tmpdir(), "pgrst-")), "c.conf");
writeFileSync(conf, `db-uri = "postgres://postgres@127.0.0.1:${PG}/${DB}"\ndb-schemas = "public"\ndb-anon-role = "anon"\njwt-secret = "${SECRET}"\nserver-host = "127.0.0.1"\nserver-port = ${REST}\ndb-max-rows = 1000\nlog-level = "error"\n`);
const rest = spawn(process.env.POSTGREST ?? "postgrest", [conf], { stdio: "inherit" });
rest.on("exit", (c) => { console.error("PostgREST arrêté", c); process.exit(1); });
for (const s of ["SIGINT", "SIGTERM"]) process.on(s, () => { rest.removeAllListeners("exit"); rest.kill(); process.exit(0); });

// La fonction d'envoi des e-mails, sans messagerie configurée : elle prend les messages et les marque « non envoyé ».
setInterval(() => { try { psql("select count(*) from public.email_claim(50, false, false);"); } catch (e) { console.error(e.message); } }, 1500);

const b64 = (o) => Buffer.from(typeof o === "string" ? o : JSON.stringify(o)).toString("base64url");
const sign = (u) => { const now = Math.floor(Date.now() / 1000); const h = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: u.id, email: u.email, role: "authenticated", aud: "authenticated", iat: now, exp: now + 7200, session_id: randomUUID() })}`; return `${h}.${createHmac("sha256", SECRET).update(h).digest("base64url")}`; };
const pub = (u) => ({ id: u.id, aud: "authenticated", role: "authenticated", email: u.email, email_confirmed_at: "2026-01-01T00:00:00Z", confirmed_at: "2026-01-01T00:00:00Z", app_metadata: { provider: "email" }, user_metadata: u.meta, identities: [{ id: u.id }], created_at: "2026-01-01T00:00:00Z", updated_at: "2026-01-01T00:00:00Z" });
const session = (u) => ({ access_token: sign(u), token_type: "bearer", expires_in: 7200, expires_at: Math.floor(Date.now() / 1000) + 7200, refresh_token: `r-${u.id}`, user: pub(u) });
const who = (req) => { try { const p = JSON.parse(Buffer.from((req.headers.authorization ?? "").split(".")[1], "base64url").toString()); return users.find((u) => u.id === p.sub); } catch { return undefined; } };
const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*, authorization, apikey, content-type, prefer, range, x-client-info, accept-profile, content-profile, x-supabase-api-version", "access-control-allow-methods": "GET,POST,PUT,PATCH,DELETE,HEAD,OPTIONS", "access-control-expose-headers": "content-range, x-supabase-api-version" };
const send = (res, status, body) => { res.writeHead(status, { ...cors, "content-type": "application/json" }); res.end(body == null ? "" : JSON.stringify(body)); };

createServer(async (req, res) => {
  if (req.method === "OPTIONS") { res.writeHead(204, cors); return res.end(); }
  const chunks = []; for await (const c of req) chunks.push(c); const raw = Buffer.concat(chunks);
  const url = new URL(req.url, "http://x");
  if (url.pathname.startsWith("/rest/v1")) {
    const headers = { ...req.headers, host: "127.0.0.1", "content-length": raw.length };
    if ((headers.authorization ?? "").split(".").length !== 3) delete headers.authorization;   // clé publique : visiteur
    const up = request({ host: "127.0.0.1", port: REST, path: req.url.slice("/rest/v1".length) || "/", method: req.method, headers }, (r) => {
      const h = Object.fromEntries(Object.entries(r.headers).filter(([k]) => !k.startsWith("access-control")));
      res.writeHead(r.statusCode, { ...h, ...cors }); r.pipe(res);
    });
    up.on("error", (e) => send(res, 502, { message: e.message })); return up.end(raw);
  }
  const body = raw.length ? JSON.parse(raw.toString() || "{}") : {};
  if (url.pathname === "/auth/v1/token") {
    const u = url.searchParams.get("grant_type") === "password" ? users.find((x) => x.email === body.email && x.password === body.password) : users.find((x) => `r-${x.id}` === body.refresh_token);
    return u ? send(res, 200, session(u)) : send(res, 400, { code: 400, error_code: "invalid_credentials", msg: "Invalid login credentials" });
  }
  if (url.pathname === "/auth/v1/user") {
    const u = who(req); if (!u) return send(res, 401, { msg: "no session" });
    if (req.method === "PUT") { if (body.password) u.password = body.password; Object.assign(u.meta, body.data ?? {}); }
    return send(res, 200, pub(u));
  }
  if (url.pathname === "/auth/v1/logout") return send(res, 204, null);
  return send(res, 404, { msg: `non simulé : ${url.pathname}` });
}).listen(PORT, "127.0.0.1", () => console.log(`plateforme locale prête : http://127.0.0.1:${PORT} (base ${DB})`));
