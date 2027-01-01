// Côté étudiant : inscription, chapitres verrouillés, avancement et accord parental. Le vrai code, sur une base jetable. npm test
import assert from "node:assert/strict";
import { before, test } from "node:test";
import { setTimeout as wait } from "node:timers/promises";
import { fields, openBase } from "./site.mjs";

const courses = await import("../src/lib/courses.ts"), learning = await import("../src/lib/learning.ts");
const { reader } = await import("../src/lib/form.ts");
let q, tx, admin, n = 0;
const form = (o) => fields(reader, o);
const student = async (birth = "1990-01-01", verified = true) => (await q("insert into users (email, name, password_hash, role, email_verified_at, birth_date) values ($1, 'Awa', 'x', 'student', case when $3 then now() end, $2::date) returning id, name, email, role", [`e${++n}@essai.test`, birth, verified]))[0];
const child = () => new Date(Date.now() - 12 * 365.25 * 864e5).toISOString().slice(0, 10);
/** Chapitre 1 : une vidéo de 4 secondes et un texte. Chapitre 2 : un texte facultatif, puis un texte obligatoire. */
async function course({ publish = true, title = "Foi" } = {}) {
  const id = await tx((r) => courses.createCourse(r, admin, form({ title }))), [v] = await courses.getVersions(id, q);
  await tx((r) => courses.saveVersion(r, admin, v.id, v.rev, form({ title, summary: "Résumé", level: "beginner", sequential: "on" })));
  for (const t of ["Un", "Deux"]) await tx((r) => courses.addChapter(r, admin, v.id, form({ title: t })));
  const chapters = await courses.getTree(v.id, q), lessons = [];
  for (const [c, t] of [[0, "A"], [1, "B"], [1, "C"]]) lessons.push((await tx((r) => courses.addLesson(r, admin, chapters[c].id, form({ title: t })))).lesson);
  await tx((r) => courses.addYoutube(r, admin, lessons[0], { id: "abcdefghijk", seconds: 4, title: "V" }, form({ required: "on" })));
  await tx((r) => courses.addText(r, admin, lessons[0], form({ title: "T", body: "mot", required: "on" })));
  await tx((r) => courses.addText(r, admin, lessons[1], form({ title: "Bonus", body: "mot" })));
  await tx((r) => courses.addText(r, admin, lessons[2], form({ title: "Fin", body: "mot", required: "on" })));
  if (publish) await tx((r) => courses.publishVersion(r, admin, v.id));
  const items = (await courses.getTree(v.id, q)).flatMap((c) => c.lessons.flatMap((l) => l.resources.map((r) => r.id)));
  return { id, version: v.id, lessons, items, slug: (await q("select slug from courses where id = $1", [id]))[0].slug };
}
const enroll = (u, c) => tx((r) => learning.enroll(r, u, c.slug));
const enrollment = async (u, c) => (await q("select id, status from enrollments where user_id = $1 and course_id = $2", [u.id, c.id]))[0];
const states = async (u, c) => (await learning.getOutline(c.version, (await enrollment(u, c)).id, q)).flatMap((h) => h.lessons.map((l) => l.state)).join();
const watch = (u, id, s, p) => tx((r) => learning.watch(r, u, id, s, p));

before(async () => {
  ({ q, tx } = await openBase());
  [admin] = await q("insert into users (email, name, password_hash, role, email_verified_at) values ('a@b.test', 'A', 'x', 'super_admin', now()) returning id, name, role");
});

test("Inscription : une seule fois, et seulement à une formation en ligne", async () => {
  const c = await course(), u = await student();
  await enroll(u, c); await enroll(u, c);
  assert.equal((await q("select 1 from enrollments where user_id = $1", [u.id])).length, 1);
  await assert.rejects(enroll(u, await course({ publish: false })), /pas ouverte/);
  await assert.rejects(tx((r) => learning.enroll(r, u, "inconnue")), /pas ouverte/);
  await assert.rejects(enroll(await student("1990-01-01", false), c), /étapes/);
  await assert.rejects(enroll(await student(null), c), /étapes/);
});

test("Avance rapide : le serveur ne compte que le temps réel", async () => {
  const c = await course(), u = await student(), video = c.items[0];
  await enroll(u, c);
  let r = await watch(u, video, 9999, 4);
  assert.deepEqual([r.percent, r.done], [0, false]);
  for (let i = 0; i < 20; i++) r = await watch(u, video, 5, 4); // envois répétés sans attendre
  assert.equal(r.done, false);
  await wait(2200);
  r = await watch(u, video, 2, 4);
  assert.deepEqual([r.percent, r.done, r.lesson], [100, true, false]); // il reste le texte
});

test("Chapitre verrouillé : rien ne passe avant la fin du précédent, puis tout s'enchaîne", async () => {
  const c = await course(), u = await student();
  await enroll(u, c);
  assert.equal(await states(u, c), "new,locked,locked");
  for (const id of [c.items[2], c.items[3]]) await assert.rejects(tx((r) => learning.finishText(r, u, id)), /Chapitre verrouillé/);
  await assert.rejects(tx((r) => learning.startLesson(r, u, c.lessons[1])), /Chapitre verrouillé/);
  await tx((r) => learning.startLesson(r, u, c.lessons[0]));
  assert.equal(await states(u, c), "started,locked,locked");
  await assert.rejects(tx((r) => learning.finishText(r, u, c.items[0])), /pas inscrit/); // une vidéo n'est pas un texte
  await assert.rejects(tx((r) => learning.finishLesson(r, u, c.lessons[0])), /partie obligatoire/);
  await tx((r) => learning.finishText(r, u, c.items[1]));
  await watch(u, c.items[0], 0, 0); await wait(2200);
  assert.equal((await watch(u, c.items[0], 2, 4)).lesson, true);
  assert.equal(await states(u, c), "done,new,new");
  // Une leçon obligatoire au contenu facultatif attend le bouton « Terminer cette leçon ».
  const last = await tx((r) => learning.finishText(r, u, c.items[3]));
  assert.deepEqual([last.lesson, last.course], [true, false]);
  assert.deepEqual(await tx((r) => learning.finishLesson(r, u, c.lessons[1])), { lesson: true, course: true });
  assert.equal((await enrollment(u, c)).status, "completed");
  await watch(u, c.items[0], 0, 1); // revoir une vidéo reste possible après la fin
  assert.equal((await q("select 1 from notifications where user_id = $1", [u.id])).length, 1);
});

test("Un étudiant n'agit jamais sur la formation d'un autre", async () => {
  const c = await course(), u = await student(), other = await student();
  await enroll(u, c);
  await assert.rejects(watch(other, c.items[0], 5, 1), /pas inscrit/);
  await assert.rejects(tx((r) => learning.finishText(r, other, c.items[1])), /pas inscrit/);
  await assert.rejects(tx((r) => learning.finishLesson(r, other, c.lessons[0])), /pas inscrit/);
});

test("Mineur : pas d'inscription sans accord ; un accord retiré ferme la formation", async () => {
  const c = await course(), u = await student(child()), ask = (hash, email = "parent@essai.test") => tx((r) => learning.askConsent(r, u, hash, form({ guardian_name: "Koffi", relation: "parent", email }))), answer = (hash, yes) => tx((r) => learning.answerConsent(r, hash, yes));
  await assert.rejects(enroll(u, c), /étapes/);
  await assert.rejects(ask("h0", u.email), /pas la vôtre/);
  await ask("h1"); await ask("h2");
  await assert.rejects(answer("h1", true), /plus valable/); // remplacé
  await assert.rejects(answer("inconnu", true), /plus valable/);
  await assert.rejects(enroll(u, c), /étapes/);
  await answer("h2", true);
  assert.equal((await learning.getLearner(u.id, q)).ready, true);
  await enroll(u, c);
  await answer("h2", false);
  await assert.rejects(tx((r) => learning.finishText(r, u, c.items[1])), /suspendu/);
  await assert.rejects(answer("h2", true), /plus valable/);
  await assert.rejects(tx((r) => learning.askConsent(r, { ...u, id: u.id }, "h3", form({ guardian_name: "", relation: "parent", email: "p@essai.test" }))), /obligatoire/);
});

test("Date de naissance : une seule fois, et plausible", async () => {
  const u = await student(null);
  await tx((r) => learning.setBirth(r, u, "2015-05-05"));
  await assert.rejects(tx((r) => learning.setBirth(r, u, "1980-01-01")), /déjà enregistrée/);
  for (const d of ["", "2015-02-30", "2999-01-01", "1800-01-01", "x"]) assert.throws(() => learning.readBirth(form({ birth_date: d })), /date valide/);
  // À partir de 10 ans, le jour même de l'anniversaire. La base le refuse aussi, même avec l'accord d'un parent.
  const old = (years, days = 0) => { const d = new Date(); d.setUTCFullYear(d.getUTCFullYear() - years); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10); };
  assert.equal(learning.readBirth(form({ birth_date: old(10) })), old(10));
  assert.throws(() => learning.readBirth(form({ birth_date: old(10, 1) })), /à partir de 10 ans/);
  for (const [birth, ready] of [[old(10), true], [old(10, 1), false]]) {
    const kid = await student(birth), hash = `age-${ready}`;
    await tx((r) => learning.askConsent(r, kid, hash, form({ guardian_name: "Maman", relation: "parent", email: "maman@essai.test" }))); await tx((r) => learning.answerConsent(r, hash, true));
    const me = await learning.getLearner(kid.id, q); assert.deepEqual([me.ready, me.young], [ready, !ready]);
  }
});
