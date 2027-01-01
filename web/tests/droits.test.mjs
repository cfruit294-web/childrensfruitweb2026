// Chaque page, adresse et opération de la gestion vérifie un droit sur le serveur. Un oubli fait échouer ce test. npm test
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";

const root = new URL("../src/app/", import.meta.url), files = readdirSync(root, { recursive: true }).map((f) => f.replaceAll("\\", "/")), text = (f) => readFileSync(new URL(f.replaceAll("[", "%5B").replaceAll("]", "%5D"), root), "utf8");
/** Pages ouvertes à toute l'équipe : la connexion et l'appartenance à l'équipe sont vérifiées dans gestion/layout.tsx. */
const TEAM = [];

test("pages et adresses de la gestion", () => {
  const missing = files.filter((f) => /^gestion\/.*(page\.tsx|route\.ts)$|^gestion\/page\.tsx$/.test(f)).filter((f) => !/requirePermission\(|requireUser\(|\bcan\(user/.test(text(f)));
  assert.deepEqual(missing, TEAM);
});
test("opérations : session vérifiée dans chacune", () => {
  const bad = [];
  for (const f of files.filter((x) => /actions\.ts$/.test(x) && /^"use server"/.test(text(x)))) {
    const s = text(f), guards = f.startsWith("gestion/") ? /\b(staff|manage|getUser|requireUser)\(/ : /\b(getUser|requireUser|learner|member|student|attempt|limit)\(/;
    for (const part of s.split(/^export async function /m).slice(1)) { const body = part.split(/^}/m)[0]; if (!guards.test(body) && !/^logout\(/.test(body)) bad.push(`${f} : ${body.split("(")[0]}`); }
  }
  assert.deepEqual(bad, []);
});
test("les pages privées ont la même liste dans proxy.ts et next.config.ts", () => {
  const src = new URL("../", import.meta.url), proxy = readFileSync(new URL("src/proxy.ts", src), "utf8"), config = readFileSync(new URL("next.config.ts", src), "utf8");
  const list = /const PRIVATE = "([^"]+)"/.exec(config)[1].replace("(?:formations|classroom)", "formations").split("|").map((s) => s.split("/")[0]).sort();
  const paths = [.../matcher: \[([\s\S]*?)\] }/.exec(proxy)[1].matchAll(/"\/((?:en\/)?[a-z-]+)/g)].map((m) => m[1]);
  assert.deepEqual(paths.filter((p) => !p.startsWith("en/")).sort(), list);
  // Le site anglais a les mêmes pages privées ; la gestion n'existe qu'en français.
  assert.deepEqual(paths.filter((p) => p.startsWith("en/")).map((p) => p.slice(3).replace("classroom", "formations")).sort(), list.filter((p) => p !== "gestion"));
});
test("la porte de l'administration refuse un compte qui n'est pas de l'équipe", () => {
  const s = text("[lang]/(site)/connexion/actions.ts"), door = s.slice(s.indexOf("function loginAdmin")).split(/^}/m)[0];
  assert.ok(door.indexOf("!isStaff(user)") > 0 && door.indexOf("!isStaff(user)") < door.indexOf("enter("));
  // Aucune page de gestion ne renvoie vers la connexion du site, ni ne montre son menu.
  assert.deepEqual(files.filter((f) => /^(gestion|\(acces\))\/.*\.tsx?$/.test(f) && /["`]\/(connexion|espace\/profil)|components\/header/.test(text(f))), []);
});
test("l'équipe n'a aucun droit sans la double authentification", async () => {
  await import("./site.mjs");
  const { can, needsTwofa } = await import("../src/lib/permissions.ts"), who = (role, twofa, functions = []) => ({ role, twofa, functions, can_verify: true });
  for (const p of ["settings.manage", "books.view", "donations.verify", "courses.manage"]) { assert.equal(can(who("super_admin", false), p), false); assert.equal(can(who("super_admin", true), p), true); }
  assert.equal(can(who("team", false, ["founder"]), "certificates.found"), false);
  assert.equal(can(who("team", true, ["founder"]), "certificates.found"), true);
  assert.equal(needsTwofa(who("student", false)), false);
  const auth = readFileSync(new URL("../src/lib/auth.ts", import.meta.url), "utf8"), login = readFileSync(new URL("../src/lib/login.ts", import.meta.url), "utf8");
  assert.match(auth.split("function requireUser")[1].split(/^}/m)[0], /needsTwofa\(user\) && \(await inAdmin\(\)\)\) redirect\(TWOFA_SETUP\)/);
  assert.match(login.split("function confirmTotp")[1].split(/^}/m)[0], /closeOtherSessions\(user\.id, run\)/);
});
