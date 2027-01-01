// Répartition des questions et des points, contrôles, remplacement d'un fichier. Le vrai code, un faux stockage. npm test
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { fields } from "./site.mjs";
import { openStorage } from "./stockage.mjs";

const dir = mkdtempSync(path.join(tmpdir(), "cf-repartition-")), store = await openStorage();
Object.assign(process.env, { DATABASE_URL: "", PGLITE_DIR: dir, R2_ENDPOINT: store.url, R2_ACCESS_KEY_ID: "cle", R2_SECRET_ACCESS_KEY: "secret", R2_BUCKET: "essai", R2_ACCOUNT_ID: "" });
after(() => { store.close(); try { rmSync(dir, { recursive: true, force: true }); } catch {} });
const { q, tx } = await import("../src/lib/db.ts"), courses = await import("../src/lib/courses.ts"), quizzes = await import("../src/lib/quizzes.ts"), media = await import("../src/lib/media.ts");
const { reader } = await import("../src/lib/form.ts"), { sharePoints, checkQuiz } = await import("../src/lib/quiz-check.ts");
const form = (o) => fields(reader, o), PDF = (n) => Buffer.concat([Buffer.from("%PDF-1.7\n"), Buffer.alloc(n)]);
let admin;
before(async () => { [admin] = await q("insert into users (email, name, password_hash, role, email_verified_at) values ('a@b.test', 'Nom Secret', 'x', 'super_admin', now()) returning id, name, role"); });
const single = (body, o = {}) => ({ kind: "single", body, choice_0: "Paul", choice_1: "Pierre", right: "b", points: "2", ...o });
async function course() {
  const id = await tx((r) => courses.createCourse(r, admin, form({ title: "Foi" }))), [v] = await courses.getVersions(id);
  await tx((r) => courses.saveVersion(r, admin, v.id, v.rev, form({ title: "Foi", summary: "Résumé", level: "beginner" })));
  const quiz = [], lessons = [];
  for (const t of ["Un", "Deux"]) {
    await tx((r) => courses.addChapter(r, admin, v.id, form({ title: t }))); const c = (await courses.getTree(v.id)).at(-1);
    lessons.push((await tx((r) => courses.addLesson(r, admin, c.id, form({ title: t })))).lesson);
    await tx((r) => courses.addText(r, admin, lessons.at(-1), form({ title: "T", body: `CONTENU ${t}`, required: "on" })));
    quiz.push((await tx((r) => quizzes.addQuiz(r, admin, c.id))).quiz);
    for (const n of [1, 2, 3]) await tx((r) => quizzes.addQuestion(r, admin, quiz.at(-1), form(single(`${t} ${n} ?`))));
  }
  return { id, version: v.id, quiz, lessons };
}
const share = async (z, o = {}) => { const l = await quizzes.getQuestions(z); return tx((r) => quizzes.saveShare(r, admin, z, form({ state: quizzes.shareState(l), ...Object.fromEntries(Object.entries(o).map(([k, x]) => [k.replace(/#(\d)/, (_, i) => l[i - 1].id), String(x)])) }))); };
const names = async (z) => (await quizzes.getQuestions(z)).map((u) => `${u.body} ${u.points}`);
const upload = async (lesson, data, o = {}, replace = null) => { const b = await media.beginUpload(admin, lesson, "pdf", "cours.pdf", data.length), tag = (await fetch(b.urls[0], { method: "PUT", body: data })).headers.get("etag"); await media.endMedia(admin, lesson, b.media, [tag], form({ required: "on", pages: "3", ...o }), null, replace); };

test("Partage d'un total de points", () => {
  assert.deepEqual(sharePoints(20, [1, 1, 1]), [7, 7, 6]);
  assert.deepEqual(sharePoints(12, [1, 2, 3]), [2, 4, 6]);
  assert.equal(sharePoints(2, [1, 1, 1]), null);
  assert.equal(sharePoints(61, [1, 1, 1]), null);
  assert.equal(sharePoints(2.5, [1]), null);
  for (let n = 1; n < 15; n++) for (let t = n; t <= 20 * n; t++) { const w = Array.from({ length: n }, (_, i) => (i % 3) + 1), out = sharePoints(t, w); assert.equal(out.reduce((a, b) => a + b), t); assert.ok(out.every((x) => x >= 1 && x <= 20)); }
});

test("Contrôles automatiques", () => {
  const u = (id, o = {}) => ({ id, kind: "single", body: `Q${id}`, choices: [{ id: "a", text: "Oui" }, { id: "b", text: "Non" }], answer: id % 2 ? "a" : "b", difficulty: 1, points: 1, ...o }), z = { question_count: 5, pass_score: 50, shuffle: true };
  assert.deepEqual(checkQuiz(z, [1, 2, 3, 4, 5].map((i) => u(i))), []);
  assert.deepEqual(checkQuiz(z, []), []);
  const says = (l, m, s = z) => assert.match(checkQuiz(s, l).map((n) => n.text).join("\n"), m);
  says([u(1), u(2, { body: "q1 ?" })], /même texte que la question 1/);
  says([u(1, { kind: "multiple", answer: ["a", "b"] })], /tous les choix sont justes/);
  says([u(1, { choices: [{ id: "a", text: "Toutes les réponses" }, { id: "b", text: "Non" }] })], /ordre est au hasard/);
  says([1, 2, 3, 4].map((i) => u(i, { answer: "a" })), /même place/, { ...z, shuffle: false });
  says([u(1, { points: 10 }), u(2), u(3)], /83 %/);
  says([u(1, { points: 3 }), u(2, { difficulty: 3 })], /plus qu'une question difficile/);
  says([u(1), u(2)], /Une seule erreur/, { ...z, pass_score: 80 });
});

test("Répartition : ordre, points et déplacement ; un écran dépassé n'écrase rien", async () => {
  const c = await course(), [a, b] = c.quiz, old = quizzes.shareState(await quizzes.getQuestions(a));
  await share(a, { "rank_#1": 3, "rank_#2": 1, "rank_#3": 2, "points_#1": 5, "difficulty_#1": 3 });
  assert.deepEqual(await names(a), ["Un 2 ? 2", "Un 3 ? 2", "Un 1 ? 5"]);
  await assert.rejects(tx((r) => quizzes.saveShare(r, admin, a, form({ state: old }))), /changé entre-temps/);
  await share(a, { "place_#1": b });
  assert.deepEqual([await names(a), await names(b)], [["Un 3 ? 2", "Un 1 ? 5"], ["Deux 1 ? 2", "Deux 2 ? 2", "Deux 3 ? 2", "Un 2 ? 2"]]);
  assert.deepEqual((await quizzes.getQuizzes(c.version)).map((z) => [z.question_count, z.total]), [[2, 2], [4, 4]]);
  await assert.rejects(share(a, { "points_#1": 21 }), /entre 1 et 20/);
  const other = await course();
  await assert.rejects(share(a, { "place_#1": other.quiz[0] }), /introuvable/);
  const { quiz: exam } = await tx((r) => quizzes.addExam(r, admin, c.version));
  await tx((r) => quizzes.addQuestion(r, admin, exam, form({ kind: "open", body: "Pourquoi ?", explanation: "x" })));
  await assert.rejects(share(exam, { "place_#1": a }), /seulement dans l'examen/);
  await tx((r) => quizzes.fillExam(r, admin, exam));
  await assert.rejects(share(a, { "place_#1": exam }), /déjà dans/);
});

test("Répartition : une question à valider le reste, une question publiée est copiée", async () => {
  const c = await course(), [a] = c.quiz;
  await tx((r) => quizzes.proposeQuestion(r, admin, a, form({ ...single("Proposée ?"), source: "p. 1" })));
  await share(a, { "points_#4": 4 });
  const [last] = (await quizzes.getQuestions(a)).slice(-1);
  assert.deepEqual([last.points, last.status, last.origin], [4, "draft", "ai"]);
  await tx((r) => quizzes.approveQuestion(r, admin, a, last.id, last.rev));
  await tx((r) => courses.publishVersion(r, admin, c.version));
  await assert.rejects(share(a, { "points_#1": 9 }), /publiée/);
  await tx((r) => courses.newVersion(r, admin, c.id));
  const [v] = await courses.getVersions(c.id), [z] = await quizzes.getQuizzes(v.id);
  await share(z.id, { "points_#1": 9, "rank_#1": 4, "rank_#4": 1 });
  assert.deepEqual((await names(a))[0], "Un 1 ? 2");
  assert.deepEqual((await names(z.id)).filter((x) => x.startsWith("Un 1")), ["Un 1 ? 9"]);
});

test("Remplacer un fichier : même place, même titre ; l'ancien s'efface s'il ne sert plus", async () => {
  const c = await course(), [l, other] = c.lessons, list = async () => (await courses.getTree(c.version))[0].lessons[0].resources, n = store.objects.size;
  await upload(l, PDF(10), { title: "Livret" });
  const [, r] = await list();
  await tx((x) => courses.saveResource(x, admin, r.id, r.rev, null, form({ title: "Livret", required: "on", required_pages: "3" })));
  await upload(l, PDF(20), { pages: "2" }, r.id);
  const [, now] = await list();
  assert.deepEqual([now.id, now.title, now.pages, now.required_pages, now.size, now.position, now.required], [r.id, "Livret", 2, null, 29, r.position, true]);
  assert.equal(await media.sweepMedia(), 1);
  assert.equal(store.objects.size, n + 1);
  await assert.rejects(upload(other, PDF(5), {}, r.id), /introuvable/);
  await assert.rejects(upload(l, PDF(5), {}, (await list())[0].id), /introuvable/);
});
