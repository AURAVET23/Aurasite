// Recherche des nouveaux articles dans le catalogue du fournisseur — logique pure, testée par tests/stock-fournisseur.mjs.
//
// On parcourt sa liste « du plus récent au plus ancien », par tranches de quelques pages. Pour chaque article que la
// boutique ne connaît pas, on lit sa fiche : nom, code-barres, photo, prix public, prix d'achat, quantité.
// Rien n'est ajouté à la boutique ici : la base range ces articles dans une liste que le propriétaire trie.
// Le prix d'achat reste dans une table privée ; il n'est jamais publié.
import { CookieJar, type Fetcher, csrfToken, readQuantity } from "./core.ts";

export type Claim = { base: string; page: number; pages: number; known: number[] };
export type Candidate = { pid: string; name: string; ean: string | null; price: number | null; cost: number | null; qty: number | null; image: string | null };
export type ScanOptions = { delayMs?: number; budgetMs?: number; timeoutMs?: number; maxDetails?: number; now?: () => number; sleep?: (ms: number) => Promise<void> };

const decode = (s: string) => s.replace(/&amp;/g, "&").replace(/&#0?39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").trim();

/** Numéros des fiches présentes dans une page de liste, dans l'ordre, sans doublon. */
export function listingIds(html: string): number[] {
  const out: number[] = [];
  for (const m of html.matchAll(/\/product\/(\d{1,9})(?![\d/])/g)) { const n = Number(m[1]); if (!out.includes(n)) out.push(n); }
  return out;
}

/** « 76.800 TND », « 96  TND », « 1,250.500 TND » -> millimes ; null si illisible ou nul. */
export function millimes(text: string | null | undefined): number | null {
  const m = /(\d[\d,]*(?:\.\d{1,3})?)/.exec(String(text ?? ""));
  if (!m) return null;
  const v = Math.round(Number(m[1].replace(/,/g, "")) * 1000);
  return Number.isFinite(v) && v > 0 && v < 1_000_000_000 ? v : null;
}

const meta = (html: string, key: string) => {
  const m = new RegExp(`<meta\\s+(?:property|name)="${key}"\\s+content="([^"]*)"`, "i").exec(html);
  return m ? decode(m[1]) : null;
};

/** Lit la fiche d'un article : identité dans la page, prix public et quantité dans la réponse du site. */
export function readCandidate(pid: number, pageHtml: string, answerStatus: number, answerBody: string): Candidate | null {
  const name = meta(pageHtml, "og:title");
  if (!name) return null;
  const ean = /EAN:<\/div>\s*<\/div>\s*<div[^>]*>\s*<div[^>]*>\s*(\d{8,14})\s*</i.exec(pageHtml)?.[1] ?? null;
  const image = meta(pageHtml, "og:image");
  let price: number | null = null, qty: number | null = null;
  const read = readQuantity(answerStatus, answerBody);
  if ("qty" in read) {
    qty = read.qty;
    try { price = millimes((JSON.parse(answerBody) as { price?: string }).price); } catch { /* prix laissé vide */ }
  }
  return { pid: String(pid), name: name.slice(0, 200), ean, price, cost: millimes(meta(pageHtml, "product:price:amount")), qty, image: image && /^https:\/\//.test(image) && /file=\S/.test(image) ? image.slice(0, 500) : null };
}

/** Parcourt une tranche du catalogue. Ne lève jamais d'erreur ; dit où reprendre et si le parcours est fini. */
export async function scanCatalog(claim: Claim, fetcher: Fetcher, opt: ScanOptions = {}): Promise<{ items: Candidate[]; nextPage: number; done: boolean; note: string | null }> {
  const delayMs = opt.delayMs ?? 600, budgetMs = opt.budgetMs ?? 100_000, timeoutMs = opt.timeoutMs ?? 12_000, maxDetails = opt.maxDetails ?? 25;
  const now = opt.now ?? Date.now, sleep = opt.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const started = now(), known = new Set(claim.known), items: Candidate[] = [];
  const jar = new CookieJar();
  let token: string | null = null, page = claim.page, first = true;
  const pause = async () => { if (!first) await sleep(delayMs); first = false; };
  const get = async (url: string) => {
    await pause();
    const res = await fetcher(url, { headers: { Accept: "text/html", Cookie: jar.header() }, signal: AbortSignal.timeout(timeoutMs) });
    jar.store(res.headers);
    return { status: res.status, body: await res.text() };
  };

  try {
    for (; page < claim.page + claim.pages; page++) {
      if (now() - started > budgetMs) return { items, nextPage: page, done: false, note: "temps écoulé : suite au prochain passage" };
      const list = await get(`${claim.base}/search?sort_by=newest&page=${page}`);
      if (list.status !== 200) return { items, nextPage: page, done: false, note: `liste : réponse ${list.status}` };
      const ids = listingIds(list.body);
      if (ids.length === 0) return { items, nextPage: 1, done: true, note: null };   // après la dernière page
      for (const id of ids) {
        if (known.has(id)) continue;
        if (items.length >= maxDetails || now() - started > budgetMs) return { items, nextPage: page, done: false, note: null };   // la page sera reprise
        const fiche = await get(`${claim.base}/product/${id}`);
        if (fiche.status !== 200) continue;
        token = csrfToken(fiche.body) ?? token;
        let status = 0, body = "";
        if (token) {
          await pause();
          const res = await fetcher(`${claim.base}/product/variant-price`, {
            method: "POST", redirect: "manual", signal: AbortSignal.timeout(timeoutMs),
            headers: { "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8", Accept: "application/json", "X-Requested-With": "XMLHttpRequest", "X-CSRF-TOKEN": token, Cookie: jar.header() },
            body: new URLSearchParams({ _token: token, id: String(id), quantity: "1" }).toString(),
          });
          jar.store(res.headers); status = res.status; body = await res.text();
        }
        const c = readCandidate(id, fiche.body, status, body);
        if (c) { items.push(c); known.add(id); }
      }
    }
    return { items, nextPage: page, done: false, note: null };
  } catch (e) {
    const why = e instanceof Error ? (e.name === "TimeoutError" || e.name === "AbortError" ? "délai dépassé" : e.message) : String(e);
    return { items, nextPage: page, done: false, note: `site injoignable (${why.slice(0, 100)})` };
  }
}
