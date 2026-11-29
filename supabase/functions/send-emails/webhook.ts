// Vérification de la signature des appels de Supabase Auth (norme « Standard Webhooks »).
// Fichier sans dépendance : WebCrypto, disponible dans la fonction Edge comme dans Node.

const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const unb64 = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

/** Signature attendue pour un message : HMAC-SHA256 de « id.horodatage.corps ». */
export async function sign(secret: string, id: string, timestamp: string, body: string): Promise<string> {
  const raw = secret.replace(/^v1,/, "").replace(/^whsec_/, "");
  const key = await crypto.subtle.importKey("raw", unb64(raw), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${id}.${timestamp}.${body}`));
  return b64(new Uint8Array(mac));
}

function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** true si l'appel vient bien de Supabase Auth : signature valable et horodatage récent (5 minutes). */
export async function verify(secret: string, headers: Headers, body: string, now = Date.now()): Promise<boolean> {
  const id = headers.get("webhook-id"), timestamp = headers.get("webhook-timestamp"), given = headers.get("webhook-signature");
  if (!secret || !id || !timestamp || !given) return false;
  const seconds = Number(timestamp);
  if (!Number.isFinite(seconds) || Math.abs(now / 1000 - seconds) > 300) return false;
  let expected: string;
  try { expected = await sign(secret, id, timestamp, body); } catch { return false; }
  return given.split(" ").some((part) => { const [version, value] = part.split(","); return version === "v1" && !!value && sameText(value, expected); });
}
