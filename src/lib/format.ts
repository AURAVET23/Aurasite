/** Formate des millimes en dinars tunisiens : 119995 -> "119,995 DT". */
export function formatPrice(millimes: number): string {
  const d = Math.floor(millimes / 1000);
  const m = Math.abs(millimes % 1000);
  const int = d.toLocaleString("fr-FR").replace(/ | /g, " ");
  return `${int},${String(m).padStart(3, "0")} DT`;
}

export function splitPrice(millimes: number): { int: string; dec: string } {
  const d = Math.floor(millimes / 1000);
  const m = Math.abs(millimes % 1000);
  return { int: d.toLocaleString("fr-FR").replace(/ | /g, " "), dec: String(m).padStart(3, "0") };
}

export function formatWeight(grams: number): string {
  if (grams >= 1000) return `${(grams / 1000).toLocaleString("fr-FR", { maximumFractionDigits: 2 })} kg`;
  return `${grams} g`;
}

/** Normalise un téléphone tunisien : renvoie 8 chiffres ou null. */
export function normalizeTnPhone(input: string): string | null {
  const digits = input.replace(/[^\d+]/g, "").replace(/^(\+216|00216|216)(?=\d{8}$)/, "");
  return /^[2-9]\d{7}$/.test(digits) ? digits : null;
}

/** « 22333444 » ou « +21622333444 » -> « 22 333 444 » ; tout autre texte est rendu tel quel. */
export function formatTnPhone(input: string): string {
  const n = normalizeTnPhone(input);
  return n ? `${n.slice(0, 2)} ${n.slice(2, 5)} ${n.slice(5)}` : input;
}

export function plural(n: number, one: string, many: string): string {
  return `${n} ${n > 1 ? many : one}`;
}

/** Espaces insécables devant la ponctuation double, dans les guillemets, entre un nombre et son unité et dans « 12 x 85 g » :
 *  jamais de « ? » ni de « g » seul en début de ligne. */
export const fr = (t: string) => t.replace(/ ([?!:;»])/g, "\u00a0$1").replace(/« /g, "«\u00a0")
  .replace(/(\d) (?=(?:kg|g|mg|L|ml|cl|m|cm|mm|kcal|DT|%)(?![\wÀ-ÿ]))/g, "$1\u00a0").replace(/(\d) ([x×]) (?=\d)/g, "$1\u00a0$2\u00a0");
