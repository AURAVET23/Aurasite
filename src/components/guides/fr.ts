/** Espaces insécables devant la ponctuation double et dans les guillemets : jamais de « ? » seul en début de ligne. */
export const fr = (t: string) => t.replace(/ ([?!:;»])/g, "\u00a0$1").replace(/« /g, "«\u00a0");
