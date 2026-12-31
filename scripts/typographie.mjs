// Typographie française : une espace insécable devant « : ; ! ? » et dans les guillemets, pour qu'un signe ne se retrouve
// jamais seul en début de ligne sur un téléphone.
//   node scripts/typographie.mjs             liste les textes à corriger (code 1 s'il y en a)
//   node scripts/typographie.mjs --corriger  les corrige
// Seuls les textes affichés sont touchés : ni le code, ni les classes CSS, ni les textes comparés ou découpés par le code.
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const root = join(dirname(fileURLToPath(import.meta.url)), ".."), src = join(root, "src"), fix = process.argv.includes("--corriger");
const RULE = /(?<=\S|^) (?=[:;!?»](?![\p{L}\p{N}=]))|(?<=«) /gu;
const CODE = new Set(["split", "replace", "replaceAll", "includes", "startsWith", "endsWith", "indexOf", "lastIndexOf", "match", "test", "getItem", "setItem", "join"]);

/** Texte lu par le client ou l'équipe : pas une classe, une comparaison, un chemin de module ni un argument de recherche. */
function shown(node) {
  for (let n = node, up = node.parent; up; n = up, up = up.parent) {
    if (ts.isImportDeclaration(up) || ts.isExportDeclaration(up) || ts.isLiteralTypeNode(up)) return false;
    if (ts.isJsxAttribute(up)) return !/^(className|style|href|src|id|name|key|value|type|pattern|d|viewBox)$/.test(up.name.getText());
    if (ts.isPropertyAssignment(up) && up.name === n) return false;
    if (ts.isCaseClause(up) && up.expression === n) return false;
    if (ts.isBinaryExpression(up) && /^[=!]==?$/.test(up.operatorToken.getText())) return false;
    if (ts.isCallExpression(up) && up.expression !== n && ts.isPropertyAccessExpression(up.expression) && CODE.has(up.expression.name.text)) return false;
    if (ts.isStatement(up) || ts.isJsxElement(up)) break;
  }
  return true;
}

let left = 0;
for (const name of readdirSync(src, { recursive: true }).filter((f) => /\.tsx?$/.test(f)).sort()) {
  const file = join(src, name), code = readFileSync(file, "utf8");
  const tree = ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true, name.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const at = [];
  (function visit(n) {
    const text = ts.isJsxText(n) || ((ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n) || ts.isTemplateHead(n) || ts.isTemplateMiddleOrTemplateTail(n)) && shown(n));
    if (text) { const from = ts.isJsxText(n) ? n.pos : n.getStart(tree); for (const m of code.slice(from, n.end).matchAll(RULE)) at.push(from + m.index); }
    ts.forEachChild(n, visit);
  })(tree);
  if (!at.length) continue;
  left += at.length;
  if (fix) { let from = 0, out = ""; for (const i of at.sort((a, b) => a - b)) { out += code.slice(from, i) + "\u00a0"; from = i + 1; } writeFileSync(file, out + code.slice(from)); }
  else for (const i of at) console.log(`${relative(root, file)}:${code.slice(0, i).split("\n").length}  …${code.slice(Math.max(0, i - 30), i + 12).replace(/\s+/g, " ")}…`);
}
console.log(left ? `Typographie : ${left} ${fix ? "corrections" : "à corriger (node scripts/typographie.mjs --corriger)"}.` : "Typographie : rien à corriger.");
process.exit(left && !fix ? 1 : 0);
