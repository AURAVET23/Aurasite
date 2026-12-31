// Lecture du stock sur le site de commande du fournisseur — logique pure, testée par tests/stock-fournisseur.mjs.
//
// Le site (boutique en ligne classique) donne, pour une fiche, la quantité qu'il peut livrer : c'est le nombre
// qui bloque le bouton « + » de son panier. On la lit comme le fait sa propre page, sans compte et sans panier.
//
// Prudence : une réponse en erreur, vide ou incohérente n'est JAMAIS lue comme « zéro en stock ».
// Aucune adresse de fournisseur n'est écrite ici : elles viennent de la base (table privée).

export type Item = { id: string; url: string };
export type Result = { id: string; qty?: number; error?: string; skipped?: boolean };
export type Fetcher = (url: string, init?: RequestInit) => Promise<Response>;
export type Options = { delayMs?: number; budgetMs?: number; timeoutMs?: number; now?: () => number; sleep?: (ms: number) => Promise<void> };

/** Adresse d'une fiche -> adresse qui donne sa quantité (même site, même dossier) et numéro de la fiche. */
export function endpointOf(url: string): { endpoint: string; productId: string } | null {
  const m = /^(https:\/\/[^/?#]+(?:\/[^?#]+)?)\/product\/(\d+)$/.exec(url);
  return m ? { endpoint: `${m[1]}/product/variant-price`, productId: m[2] } : null;
}

/** Lit la réponse du site. Une requête mal comprise répond « 0 partout, prix 0 » : elle est refusée, pas lue comme une rupture. */
export function readQuantity(status: number, body: string): { qty: number } | { error: string } {
  if (status !== 200) return { error: `réponse ${status}` };
  let data: unknown;
  try { data = JSON.parse(body); } catch { return { error: "réponse illisible" }; }
  if (!data || typeof data !== "object" || Array.isArray(data)) return { error: "réponse illisible" };
  const d = data as Record<string, unknown>;
  const qty = d.quantity;
  if (typeof qty !== "number" || !Number.isInteger(qty) || qty < 0 || qty > 9_999_999) return { error: "quantité absente" };
  if (!/[1-9]/.test(String(d.price ?? ""))) return { error: "réponse vide (prix absent)" };
  const inStock = Number(d.in_stock);
  if ((qty > 0 && inStock !== 1) || (qty === 0 && inStock !== 0)) return { error: "réponse incohérente" };
  return { qty };
}

/** Jeton de formulaire présent dans la page d'une fiche. */
export function csrfToken(html: string): string | null {
  return /<meta\s+name="csrf-token"\s+content="([^"]+)"/i.exec(html)?.[1] ?? null;
}

/** Cookies de session : on garde la dernière valeur de chaque nom. */
export class CookieJar {
  private values = new Map<string, string>();
  store(headers: Headers): void {
    const list = typeof headers.getSetCookie === "function" ? headers.getSetCookie() : [];
    for (const line of list) {
      const pair = line.split(";")[0], i = pair.indexOf("=");
      if (i > 0) this.values.set(pair.slice(0, i).trim(), pair.slice(i + 1).trim());
    }
  }
  header(): string { return [...this.values].map(([k, v]) => `${k}=${v}`).join("; "); }
}

type Session = { token: string; jar: CookieJar };
/** Raison lisible. Une erreur réseau cite souvent l'adresse demandée : elle est retirée, ce texte s'affiche et s'enregistre. */
export const reason = (e: unknown): string =>
  (e instanceof Error ? (e.name === "TimeoutError" || e.name === "AbortError" ? "délai dépassé" : e.message) : String(e))
    .replace(/https?:\/\/\S+/gi, "…").replace(/\b(?:[a-z0-9-]+\.)+[a-z]{2,}(?::\d+)?\b/gi, "…").slice(0, 120);

/** La fiche n'existe plus : c'est le problème de cet article, pas une panne du site. */
class PageGone extends Error {}
/** Au-delà, le site est tenu pour injoignable pendant ce passage : on n'insiste pas. */
const OPEN_TRIES = 3;

async function openSession(fetcher: Fetcher, pageUrl: string, timeoutMs: number): Promise<Session> {
  const jar = new CookieJar();
  const res = await fetcher(pageUrl, { headers: { Accept: "text/html" }, signal: AbortSignal.timeout(timeoutMs) });
  jar.store(res.headers);
  const token = csrfToken(await res.text());
  if (res.status === 404 || res.status === 410) throw new PageGone(`fiche introuvable (réponse ${res.status})`);
  if (res.status !== 200 || !token) throw new Error(`fiche d'ouverture : réponse ${res.status}${token ? "" : ", jeton absent"}`);
  return { token, jar };
}

async function ask(fetcher: Fetcher, endpoint: string, productId: string, s: Session, timeoutMs: number): Promise<{ status: number; body: string }> {
  const res = await fetcher(endpoint, {
    method: "POST", redirect: "manual", signal: AbortSignal.timeout(timeoutMs),
    headers: {
      "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8", Accept: "application/json",
      "X-Requested-With": "XMLHttpRequest", "X-CSRF-TOKEN": s.token, Cookie: s.jar.header(),
    },
    body: new URLSearchParams({ _token: s.token, id: productId, quantity: "1" }).toString(),
  });
  s.jar.store(res.headers);
  return { status: res.status, body: await res.text() };
}

/** Relève un lot. Ne lève jamais d'erreur : chaque article a son résultat (quantité, erreur, ou « non traité »), dans l'ordre du lot. */
export async function readBatch(items: Item[], fetcher: Fetcher, opt: Options = {}): Promise<{ results: Result[]; note: string | null }> {
  const delayMs = opt.delayMs ?? 600, budgetMs = opt.budgetMs ?? 100_000, timeoutMs = opt.timeoutMs ?? 12_000;
  const now = opt.now ?? Date.now, sleep = opt.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const started = now();
  // « Non traité » tant qu'on ne sait rien d'un article : il est reporté, jamais compté comme un échec ni comme une rupture.
  const results: Result[] = items.map((i) => ({ id: i.id, skipped: true }));
  const sessions = new Map<string, Session>();
  const failed = new Map<string, { at: number; why: string; gone: boolean }[]>(); // ouvertures manquées, par site
  const notes = new Set<string>();
  let calls = 0;
  const pause = async () => { if (calls++) await sleep(delayMs); };

  for (const [at, item] of items.entries()) {
    const target = endpointOf(item.url);
    if (!target) { results[at] = { id: item.id, error: "adresse de fiche non reconnue" }; continue; }
    if (now() - started > budgetMs) { notes.add("temps écoulé : fin du lot reportée"); break; }

    const misses = failed.get(target.endpoint) ?? [];
    let session = sessions.get(target.endpoint);
    if (!session) {
      if (misses.length >= OPEN_TRIES) continue;
      // La session s'ouvre avec la fiche d'un article. Si elle échoue, on essaie avec la suivante :
      // une seule fiche abîmée ne doit pas bloquer tout le lot, passage après passage.
      try {
        await pause();
        session = await openSession(fetcher, item.url, timeoutMs);
        sessions.set(target.endpoint, session);
      } catch (e) {
        const why = reason(e), gone = e instanceof PageGone;
        misses.push({ at, why, gone });
        failed.set(target.endpoint, misses);
        if (gone) results[at] = { id: item.id, error: why };
        continue;
      }
      // Le site répond : les fiches qui viennent d'échouer sont en cause, elles seules.
      for (const m of misses) results[m.at] = { id: items[m.at].id, error: m.why };
    }

    try {
      await pause();
      let answer = await ask(fetcher, target.endpoint, target.productId, session, timeoutMs);
      if (answer.status === 419) { // session expirée : on en rouvre une, une seule fois
        session = await openSession(fetcher, item.url, timeoutMs);
        sessions.set(target.endpoint, session);
        answer = await ask(fetcher, target.endpoint, target.productId, session, timeoutMs);
      }
      const read = readQuantity(answer.status, answer.body);
      results[at] = "qty" in read ? { id: item.id, qty: read.qty } : { id: item.id, error: read.error };
    } catch (e) {
      results[at] = { id: item.id, error: reason(e) };
    }
  }
  for (const [endpoint, misses] of failed) {
    if (sessions.has(endpoint)) continue;
    const last = misses[misses.length - 1].why;
    notes.add(misses.every((m) => m.gone) ? last : `site injoignable (${last})`);
  }
  return { results, note: notes.size ? [...notes].join(" ; ").slice(0, 300) : null };
}
