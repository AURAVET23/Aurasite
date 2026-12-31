// Après la construction (« postbuild ») : deux précautions pour les iPhone, que Next.js ne permet pas de régler.
//
// 1. Retire des pages les annonces anticipées de scripts et d'images. Avec le moteur de Safari, un fichier annoncé ainsi et
//    dont le chargement échoue une fois n'est plus jamais redemandé dans le même onglet, même en rechargeant : après une
//    coupure de réseau, la page restait inerte (« Ajouter au panier » sans effet), sans logo ni photo du produit. Ces annonces,
//    ajoutées d'office, ne font rien gagner ici : scripts et photos figurent déjà dans la page, dès ses premiers kilo-octets.
//    Les polices gardent la leur (sans elle, les titres changeraient de forme sous les yeux) : voir src/app/layout.tsx.
// 2. Refuse les tournures de script que les iPhone restés en iOS 15 (6s, 7, SE) ne savent pas lire : une seule suffit pour que
//    plus aucun bouton ne réponde. Elles sont traduites à la construction (« browserslist », package.json).
import { readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

const OUT = new URL("../out/", import.meta.url).pathname;
const files = await readdir(OUT, { recursive: true });

const HINT = /<link rel="preload" as="(?:script|image)"[^>]*>/g;
const pages = files.filter((f) => f.endsWith(".html"));
let hints = 0;
await Promise.all(pages.map(async (page) => {
  const file = join(OUT, page), html = await readFile(file, "utf8");
  const clean = html.replace(HINT, () => { hints++; return ""; });
  if (clean !== html) await writeFile(file, clean);
}));
// Écrites autrement après une mise à jour de Next.js ? Mieux vaut s'arrêter que publier le défaut.
if (!hints) throw new Error('Aucune annonce anticipée trouvée : vérifier la forme des balises <link rel="preload"> dans out/.');

const TOO_NEW = { "bloc « static { } »": /\bstatic\s*\{/, "recherche arrière « (?<= ) »": /\(\?<[=!]/ };   // Safari 16.4 et suivants
const scripts = files.filter((f) => f.startsWith("_next/static/") && f.endsWith(".js"));
for (const script of scripts) {
  const code = await readFile(join(OUT, script), "utf8");
  for (const [name, pattern] of Object.entries(TOO_NEW)) if (pattern.test(code)) throw new Error(`${script} : ${name}, illisible en iOS 15. Vérifier « browserslist » dans package.json.`);
}
console.log(`${hints} annonces anticipées retirées de ${pages.length} pages ; ${scripts.length} scripts lisibles en iOS 15.`);
