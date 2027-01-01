// Essai d'intrusion sur un site construit et ouvert avec une base JETABLE : node tests/attaque.mjs http://localhost:3108 <rôle=jeton>…
// Chaque page, adresse et opération de la gestion est demandée par des personnes qui n'y ont pas droit. Ne jamais lancer sur le vrai site.
import { readdirSync, readFileSync } from "node:fs";

const [site, ...people] = process.argv.slice(2), root = new URL("../src/app/", import.meta.url);
if (!/^http:\/\/(localhost|127\.0\.0\.1):/.test(site ?? "")) { console.error("Seulement sur ce PC."); process.exit(1); }
const who = [["visiteur", ""], ...people.map((p) => p.split("="))], cookie = (t) => (t ? { Cookie: `cf_session=${t}` } : {}), problems = [];
const get = (path, t, more = {}) => fetch(site + path, { redirect: "manual", headers: { ...cookie(t), ...more } });
const clean = (f) => "/" + f.replace(/\/?(page\.tsx|route\.ts)$/, "").replace(/\([^)]+\)\//g, "").replace(/\[[^\]]+\]/g, "1");
const pool = async (list, fn) => { const todo = [...list]; await Promise.all(Array.from({ length: 6 }, async () => { while (todo.length) await fn(todo.pop()); })); };

const pages = readdirSync(root, { recursive: true }).map((f) => f.replaceAll("\\", "/")).filter((f) => /^gestion\/(.*\/)?(page\.tsx|route\.ts)$/.test(f)).map(clean);
let n = 0;
await pool(pages.flatMap((p) => who.map((w) => [p, w])), async ([p, [name, token]]) => {
  const r = await get(p, token), body = await r.text(); n++;
  // Une page en flux répond parfois 200 puis redirige : rien de la gestion ne doit s'y trouver.
  if (r.status === 200 && !/NEXT_REDIRECT|NEXT_HTTP_ERROR_FALLBACK/.test(body)) problems.push(`${name} ouvre ${p}`);
  if (r.status >= 500) problems.push(`${name} : erreur ${r.status} sur ${p}`);
});
console.log(`${n} ouvertures de pages essayées`);

const actions = Object.entries(JSON.parse(readFileSync(new URL("../.next/server/server-reference-manifest.json", import.meta.url), "utf8")).node).filter(([, a]) => a.filename.startsWith("src/app/gestion/")), said = {};
n = 0;
await pool(actions.flatMap((a) => who.map((w) => [a, w])), async ([[id, a], [name, token]]) => {
  const page = clean(Object.keys(a.workers)[0].replace(/^app\//, "").replace(/page$/, "page.tsx"));
  const r = await fetch(site + page, { method: "POST", redirect: "manual", headers: { ...cookie(token), "Next-Action": id, "Content-Type": "text/plain;charset=UTF-8", Origin: site }, body: "[1,1,1,1]" }), body = await r.text(); n++;
  const answer = /Vous n'avez pas le droit|Votre session a expiré/.exec(body)?.[0] ?? (r.status === 303 ? "redirigé" : `${r.status} ${body.slice(0, 160)}`);
  said[answer] = (said[answer] ?? 0) + 1;
  // Ces deux opérations ne touchent que ses propres notifications.
  if (!/droit|session|redirigé/.test(answer) && !["markStaffRead", "openNote"].includes(a.exportedName)) problems.push(`${name} : ${a.exportedName} → ${answer}`);
});
console.log(`${n} opérations essayées`, said);

// Depuis un autre site : le navigateur envoie son adresse, le serveur doit refuser.
const [id, a] = actions.find(([, x]) => x.exportedName === "markStaffRead"), there = clean(Object.keys(a.workers)[0].replace(/^app\//, "").replace(/page$/, "page.tsx"));
const foreign = await fetch(site + there, { method: "POST", headers: { ...cookie(who.at(-1)[1]), "Next-Action": id, "Content-Type": "text/plain;charset=UTF-8", Origin: "https://pirate.example" }, body: "[]" });
if (foreign.status < 400) problems.push(`Opération acceptée depuis un autre site (${foreign.status})`);
const cross = await fetch(site + "/api/formations/progression", { method: "POST", headers: { ...cookie(who.at(-1)[1]), "Sec-Fetch-Site": "cross-site" }, body: "{}" });
if (cross.status !== 403) problems.push(`Progression acceptée depuis un autre site (${cross.status})`);
console.log(problems.length ? problems.join("\n") : "Aucun passage trouvé."); process.exitCode = problems.length ? 1 : 0;
