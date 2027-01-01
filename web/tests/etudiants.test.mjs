// Espace étudiant, fiches, chiffres, exports et anglais. Le vrai code, sur une base jetable. npm test
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { before, test } from "node:test";
import { fields, openBase } from "./site.mjs";

const courses = await import("../src/lib/courses.ts"), learning = await import("../src/lib/learning.ts"), quizzes = await import("../src/lib/quizzes.ts"), attempts = await import("../src/lib/attempts.ts"), students = await import("../src/lib/students.ts");
const { reader } = await import("../src/lib/form.ts"), { english, counted } = await import("../src/lib/learn-text.ts");
let q, tx, admin, c, awa, bob;
const form = (o) => fields(reader, o);
const student = async (name, birth = "1990-01-01") => (await q("insert into users (email, name, password_hash, role, email_verified_at, birth_date) values ($1, $2, 'x', 'student', now(), $3) returning id, name, email, role", [`${name.toLowerCase().replace(/\W/g, "")}@essai.test`, name, birth]))[0];
async function sit(u, answer) {
  await tx((r) => attempts.startQuiz(r, u, c.exam));
  const e = (await q("select id from enrollments where user_id = $1", [u.id]))[0].id, a = (await attempts.getQuiz(e, c.exam, q)).attempts[0].id, paper = await attempts.getPaper(a, q);
  await tx((r) => attempts.submitQuiz(r, u, a, new Map(paper.map((l) => [l.position, answer]))));
}

before(async () => {
  ({ q, tx } = await openBase());
  [admin] = await q("insert into users (email, name, password_hash, role, email_verified_at) values ('a@b.test', 'A', 'x', 'super_admin', now()) returning id, name, email, role");
  const id = await tx((r) => courses.createCourse(r, admin, form({ title: "Faith" }))), [v] = await courses.getVersions(id, q);
  await tx((r) => courses.saveVersion(r, admin, v.id, v.rev, form({ title: "Faith", summary: "S", level: "beginner", sequential: "on", language: "en" })));
  for (const t of ["One", "Two"]) await tx((r) => courses.addChapter(r, admin, v.id, form({ title: t })));
  for (const h of await courses.getTree(v.id, q)) { const { lesson } = await tx((r) => courses.addLesson(r, admin, h.id, form({ title: `L ${h.title}` }))); await tx((r) => courses.addText(r, admin, lesson, form({ title: "T", body: "mot ".repeat(600), required: "on" }))); }
  const { quiz } = await tx((r) => quizzes.addExam(r, admin, v.id));
  await tx((r) => quizzes.addQuestion(r, admin, quiz, form({ kind: "boolean", body: "?", right: "a" })));
  await tx((r) => courses.publishVersion(r, admin, v.id));
  c = { id, exam: quiz, slug: (await q("select slug from courses where id = $1", [id]))[0].slug, texts: (await q("select id from resources where version_id = $1 order by id", [v.id])).map((x) => x.id) };
  awa = await student("Awa"); bob = await student("=Bob;1");
  for (const u of [awa, bob]) await tx((r) => learning.enroll(r, u, c.slug));
});

test("Progression : chapitres, dernière leçon et suite", async () => {
  assert.deepEqual((({ chaptersDone, last, next }) => ({ chaptersDone, last, next: Boolean(next) }))((await students.myProgress(awa.id, q))[0]), { chaptersDone: 0, last: null, next: true });
  await tx((r) => learning.finishText(r, awa, c.texts[0]));
  const [p] = await students.myProgress(awa.id, q);
  assert.deepEqual([p.chaptersDone, p.chapters, p.last, p.done, p.required], [1, 2, "L One", 1, 3]);
  const o = await students.myOverview(awa.id, q);
  assert.deepEqual([o.total, o.active, o.completed, o.average, o.minutes], [1, 1, 0, null, 3]); // 600 mots à 200 par minute
});

test("Résultats, chiffres et fiches : chacun voit les siens", async () => {
  await tx((r) => learning.finishText(r, awa, c.texts[1]));
  await sit(awa, "b"); await sit(awa, "a");
  const mine = await students.myResults(awa.id, q);
  assert.deepEqual(mine.map((a) => [a.number, a.score, a.passed]), [[2, 100, true], [1, 0, false]]);
  assert.equal((await students.myResults(bob.id, q)).length, 0);
  assert.equal((await students.myOverview(awa.id, q)).average, 100);
  assert.equal((await students.myProgress(awa.id, q))[0].chaptersDone, 2);
  const s = await students.getStats(q);
  assert.deepEqual([s.students, s.active, s.courses, s.enrollments, s.completed, s.exams, s.average, s.passed, s.sat], [2, 2, 1, 2, 1, 2, 100, 1, 1]);
  const kid = await student("Petit", new Date(Date.now() - 12 * 365.25 * 864e5).toISOString().slice(0, 10));
  assert.deepEqual((await students.getStudents({ state: "accord" }, q)).map((u) => u.id), [kid.id]);
  assert.deepEqual((await students.getStudents({ state: "termine" }, q)).map((u) => u.id), [awa.id]);
  assert.deepEqual((await students.getStudents({ state: "aucun" }, q)).map((u) => u.id), [kid.id]);
  assert.equal(await students.getStudent(admin.id, q), undefined); // un membre de l'équipe non inscrit n'est pas un étudiant
  assert.equal((await students.getStudent(awa.id, q)).average, 100);
  assert.deepEqual((await students.getHistory(awa.id, q)).map((l) => l.action), ["Formation terminée", "Inscription à une formation"]);
});

test("Exports : mêmes lignes que l'écran, sans formule exécutable", async () => {
  const csv = await students.exportResults("csv", {}, q), text = new TextDecoder().decode(csv.body);
  assert.equal(csv.rows, 2);
  assert.match(text, /"'=Bob;1"/); assert.match(text, /Awa;awa@essai\.test;Faith;1;\d{4}-\d\d-\d\d;Terminée;100;100;2;Réussi;/);
  assert.equal((await students.exportResults("csv", { user: bob.id }, q)).rows, 1);
  assert.equal((await students.exportResults("csv", { state: "completed", course: c.id }, q)).rows, 1);
  assert.equal((await students.exportResults("csv", { course: c.id + 1 }, q)).rows, 0);
  const book = await students.exportResults("xlsx", {}, q);
  assert.equal(Buffer.from(book.body.slice(0, 2)).toString(), "PK");
  assert.ok((await students.exportResults("xlsx", { course: c.id + 1 }, q)).body.length > 0);
});

test("Formation en anglais : messages personnels et réponses du serveur traduits", async () => {
  const [n] = await q("select title, body from notifications where user_id = $1 order by id desc limit 1", [awa.id]);
  assert.deepEqual([n.title, n.body], ["Course completed", "You have completed “Faith”. Well done!"]);
  assert.equal(counted("en")(2, "questionnaire", "quiz"), "2 quizzes"); assert.equal(counted("en")(0, "leçon", "lesson"), "0 lessons");
  assert.equal(english("Tentative refusée : nombre maximum atteint."), "New attempt refused: you have used all your attempts.");
  assert.equal(english("Message inconnu."), "Message inconnu.");
  // Tout message que l'étudiant peut recevoir a sa traduction. Ceux de l'équipe et du parent restent en français.
  const read = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8"), found = [];
  const add = (s) => { for (const m of s.matchAll(/UserError\("([^"]+)"\)|return "([^"]+)";|\? "([^"]+)"|: "([A-ZÉÊ][^"]+\.)"|ok: "([^"]+)"/g)) found.push(m.slice(1).find(Boolean)); };
  add(read("lib/attempts.ts").split("// ─── Côté équipe")[0]);
  const l = read("lib/learning.ts"); for (const m of l.split("export type Consent =")[0].matchAll(/UserError\("([^"]+)"\)/g)) found.push(m[1]);
  add(read("app/[lang]/(site)/formations/actions.ts").split("/** Pour le parent")[0]);
  assert.ok(found.length > 25);
  assert.deepEqual(found.filter((m) => english(m) === m), []);
});
