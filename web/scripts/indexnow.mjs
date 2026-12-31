// Signale les pages du site à Bing et aux moteurs reliés à IndexNow. À lancer après une mise en ligne importante :
//   node scripts/indexnow.mjs
import { readdirSync } from "node:fs";

const SITE = "https://www.childrensfruit.org";
// La clé est publique : elle prouve seulement que l'envoi vient du propriétaire du site.
const key = readdirSync(new URL("../public/", import.meta.url)).map((f) => /^([0-9a-f]{32})\.txt$/.exec(f)?.[1]).find(Boolean);
if (!key) throw new Error("Clé IndexNow absente du dossier public.");
if ((await (await fetch(`${SITE}/${key}.txt`)).text()).trim() !== key) throw new Error("La clé n'est pas encore en ligne.");

const xml = await (await fetch(`${SITE}/sitemap.xml`)).text();
const urlList = [...xml.matchAll(/<loc>([^<]*)</g)].map((m) => m[1].replaceAll("&amp;", "&"));
if (!urlList.length) throw new Error("Plan du site vide.");
const r = await fetch("https://api.indexnow.org/indexnow", { method: "POST", headers: { "Content-Type": "application/json; charset=utf-8" }, body: JSON.stringify({ host: new URL(SITE).host, key, keyLocation: `${SITE}/${key}.txt`, urlList }) });
console.log(`${urlList.length} pages envoyées, réponse ${r.status} ${await r.text()}`);
if (!r.ok) process.exitCode = 1;
