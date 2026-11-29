// Capture d'écran rapide : node tests/shot.mjs <chemin> <nom> [mobile] [fullPage=1]
import { createRequire } from "node:module";
const { chromium, devices } = createRequire(import.meta.url)("playwright");
const [, , path = "/", name = "shot", mode = "desktop", full = "1"] = process.argv;
const browser = await chromium.launch();
const ctx = await browser.newContext(mode === "mobile" ? { ...devices["iPhone 13"] } : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
const errors = [];
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
page.on("pageerror", (e) => errors.push(String(e)));
await page.goto(`http://localhost:4173${path}`, { waitUntil: "networkidle" });
await page.waitForTimeout(900);
const out = `${process.env.SHOTS || "/tmp/claude-0/-home-user/f1f4dc64-4cfc-54eb-870f-c9f4760ab394/scratchpad/shots"}/${name}.png`;
await page.screenshot({ path: out, fullPage: full === "1" });
console.log(out, errors.length ? "ERREURS: " + errors.slice(0, 5).join(" | ") : "sans erreur console");
await browser.close();
