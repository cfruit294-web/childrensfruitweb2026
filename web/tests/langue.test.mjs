// Site en anglais : adresses, messages et e-mails.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { openBase } from "./site.mjs";

const { bare, counted, inLang, to } = await import("../src/lib/lang.ts");
const { english } = await import("../src/lib/learn-text.ts");
const { delay } = await import("../src/lib/mission-labels.ts");
const read = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");

test("adresses : /en devant, Classroom pour Formations, et retour au français", () => {
  assert.deepEqual(["/", "/blog/x", "/formations", "/formations/livre/12", "/?q=1", "/formations?page=2", "/don#formulaire"].map((h) => to("en", h)), ["/en", "/en/blog/x", "/en/classroom", "/en/classroom/livre/12", "/en?q=1", "/en/classroom?page=2", "/en/don#formulaire"]);
  for (const h of ["/gestion", "/gestion/dons", "/api/fichiers/1", "/media/a/photo", "/en/blog", "//autre.site", "https://autre.site/", "#haut", "/logo.webp"]) assert.equal(to("en", h), h);
  assert.equal(to("fr", "/formations"), "/formations");
  for (const h of ["/", "/blog/x", "/formations", "/formations/livre/12"]) { assert.equal(bare(to("en", h)), h); assert.equal(bare(h), h); }
  assert.equal(bare("/enigme"), "/enigme");
});
test("petits textes : pluriels, délais, contenus sans traduction", () => {
  assert.equal(counted("en")(1, "leçon", "lesson"), "1 lesson"); assert.equal(counted("en")(3, "questionnaire", "quiz"), "3 quizzes");
  assert.equal(delay("2026-03-04", "2026-03-01", "en"), "in 3 days"); assert.equal(delay("2026-03-01", "2026-03-02", "en"), "1 day late");
  assert.deepEqual(inLang("en", { title: "Bonjour", titleEn: "Hello", place: "Abidjan" }).title, "Hello");
  assert.equal(inLang("en", { title: "Bonjour", titleEn: "" }).title, "Bonjour");
});
/** Tous les messages que le public peut recevoir : phrases fixes des opérations et des fichiers qu'elles appellent. */
test("chaque message d'une opération publique a sa traduction", () => {
  const part = (f, ...names) => { const s = read(f); return names.map((n) => { const i = s.search(new RegExp(`(function|const) ${n}\\b`)); assert.ok(i >= 0, `${f} ${n}`); return s.slice(i).split(/\n}\n/)[0]; }).join("\n"); };
  const site = "app/[lang]/(site)/", missing = []; let seen = 0;
  const texts = {
    connexion: read(`${site}connexion/actions.ts`), don: read(`${site}don/actions.ts`), espace: read(`${site}espace/actions.ts`), certificats: read(`${site}espace/certificats/actions.ts`), formations: read(`${site}formations/actions.ts`), newsletter: read(`${site}newsletter/actions.ts`), webtv: read("app/[lang]/webtv/actions.ts"),
    auth: read("lib/auth.ts"), login: read("lib/login.ts"), learning: read("lib/learning.ts"), form: read("lib/form.ts"),
    dons: part("lib/donations.ts", "createIntention", "submitProof"), missions: part("lib/missions.ts", "lockCommitment", "checkPromise", "commit", "reschedule", "submitWork", "withdraw"), copies: part("lib/attempts.ts", "startQuiz", "submitQuiz", "saveAnswer"), nom: part("lib/certificates.ts", "readName", "confirmName"),
  };
  for (const [where, s] of Object.entries(texts)) for (const m of s.matchAll(/(?:UserError\(|ok: |return |[?:] |required: )"([^"]*[ .][^"]*)"/g)) {
    const t = m[1];
    if (!/^[A-ZÀ-Ý][^{}]*[.!]$/.test(t) || /^[\s\S]*(select|insert|update) /.test(t)) continue;
    seen++; if (english(t) === t) missing.push(`${where} : ${t}`);
  }
  assert.deepEqual(missing, []); assert.ok(seen > 80, `${seen} messages lus`);
  assert.equal(english("Montant : écrivez un montant valide, par exemple 25,50."), "Amount: enter a valid amount, for example 25.50.");
  assert.equal(english("Prénoms : ce champ est obligatoire."), "First names: this field is required.");
  assert.equal(english("Merci ! L'adresse a@b.ci est inscrite."), "Thank you! The address a@b.ci is subscribed.");
});
test("chaque état, choix et rôle affiché au public a sa traduction", async () => {
  const [d, m, c, l, r, p] = await Promise.all(["donation-labels", "mission-labels", "certificate-types", "course-types", "learning", "permissions"].map((f) => import(`../src/lib/${f}.ts`)));
  const same = ["Organisation", "Association"];
  const all = [d.DONOR_TYPES, d.FREQUENCIES, d.STATUSES, d.PROOF_STATUSES, m.COMMITMENT_STATUSES, l.LEVELS, r.DURATIONS, r.STATES, p.ROLES].flatMap((o) => Object.values(o)).concat(Object.values(c.MY_STATES).flatMap((x) => x.slice(1)), c.NAME_NOTICE);
  assert.deepEqual(all.filter((t) => english(t) === t && !same.includes(t)), []);
});
test("les messages partent dans la langue de la personne, et l'équipe reçoit du français", async () => {
  const { db, q } = await openBase(), { inCourse, mailOnly, notifyDonor, notifyMember } = await import("../src/lib/notify.ts");
  const add = async (email, lang) => (await q("insert into users (email, name, lang) values ($1, $1, $2) returning id, email", [email, lang]))[0];
  const en = await add("en@test.ci", "en"), fr = await add("fr@test.ci", "fr"), note = (say, l) => ({ title: say("Merci", "Thank you"), body: l, link: "/formations/livre" });
  const last = async () => (await q("select title, body, link, lang from notifications order by id desc limit 1"))[0];
  await notifyMember(q, en, note); assert.deepEqual(await last(), { title: "Thank you", body: "en", link: "/formations/livre", lang: "en" });
  await notifyMember(q, fr, note); assert.equal((await last()).title, "Merci");
  await notifyMember(q, en, { title: "Note d'équipe" }); assert.equal((await last()).lang, "fr");
  await notifyMember(q, fr, inCourse("en", (say) => ({ title: say("Bravo", "Well done") }))); assert.equal((await last()).title, "Well done");
  await notifyMember(q, en, inCourse("fr", (say) => ({ title: say("Bravo", "Well done") }))); assert.equal((await last()).title, "Well done");
  await notifyMember(q, fr, inCourse("fr", (say) => ({ title: say("Bravo", "Well done") }))); assert.equal((await last()).title, "Bravo");
  await mailOnly(q, "x@test.ci", { title: "Welcome" }, "en"); assert.equal((await last()).lang, "en");
  // Sans compte, la langue du don compte ; avec un compte, celle du compte.
  const donor = (await q("insert into donors (email, name, type) values ('d@test.ci', 'D', 'individual') returning id"))[0].id;
  const gift = (await q("insert into donations (ref, request_key, donor_id, name, email, phone, country, city, organization, donor_type, amount, currency, project_id, frequency, lang) values ('CF-T', gen_random_uuid(), $1, 'D', 'd@test.ci', '', 'CI', '', '', 'individual', 5000, 'XOF', 1, 'once', 'en') returning id", [donor]))[0].id;
  await notifyDonor(q, { id: gift, user_id: null, email: "d@test.ci" }, note); assert.equal((await last()).title, "Thank you");
  await notifyDonor(q, { id: gift, user_id: fr.id, email: "d@test.ci" }, note); assert.equal((await last()).title, "Merci");
  const projects = await q("select name from projects where name_en = '' or description_en = ''"); assert.deepEqual(projects, []);
  await db.close();
});
