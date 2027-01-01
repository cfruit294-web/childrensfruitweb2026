// Questionnaires : écriture par l'équipe, essais des étudiants et correction. Le vrai code, sur une base jetable. npm test
import assert from "node:assert/strict";
import { before, test } from "node:test";
import { fields, openBase } from "./site.mjs";

const courses = await import("../src/lib/courses.ts"), learning = await import("../src/lib/learning.ts"), quizzes = await import("../src/lib/quizzes.ts"), attempts = await import("../src/lib/attempts.ts");
const { reader } = await import("../src/lib/form.ts"), { isRight, cleanAnswer } = await import("../src/lib/quiz-types.ts");
let q, tx, admin, n = 0;
const form = (o) => fields(reader, o);
const student = async () => (await q("insert into users (email, name, password_hash, role, email_verified_at, birth_date) values ($1, 'Awa', 'x', 'student', now(), '1990-01-01') returning id, name, email, role", [`z${++n}@essai.test`]))[0];
const SINGLE = { kind: "single", body: "Qui ?", choice_0: "Paul", choice_1: "Pierre", right: "b", explanation: "SECRET", points: "2" };
const MULTI = { kind: "multiple", body: "Lesquels ?", choice_0: "Un", choice_1: "Deux", choice_2: "Trois", right_a: "on", right_c: "on" };
const BOOL = { kind: "boolean", body: "Vrai ?", right: "a" }, SHORT = { kind: "short", body: "Mot ?", accepted: "Jésus\nLe Christ" };
const RIGHT = { "Qui ?": "b", "Lesquels ?": ["c", "a"], "Vrai ?": "a", "Mot ?": " jesus. " };
/** Deux chapitres d'une leçon ; le questionnaire est dans le premier. */
async function course({ questions = [SINGLE, MULTI, BOOL, SHORT], settings = {}, publish = true } = {}) {
  const id = await tx((r) => courses.createCourse(r, admin, form({ title: "Foi" }))), [v] = await courses.getVersions(id, q);
  await tx((r) => courses.saveVersion(r, admin, v.id, v.rev, form({ title: "Foi", summary: "Résumé", level: "beginner", sequential: "on" })));
  for (const t of ["Un", "Deux"]) await tx((r) => courses.addChapter(r, admin, v.id, form({ title: t })));
  const tree = await courses.getTree(v.id, q);
  for (const c of tree) { const { lesson } = await tx((r) => courses.addLesson(r, admin, c.id, form({ title: "L" }))); await tx((r) => courses.addText(r, admin, lesson, form({ title: "T", body: "mot", required: "on" }))); }
  const { quiz } = await tx((r) => quizzes.addQuiz(r, admin, tree[0].id));
  for (const x of questions) await tx((r) => quizzes.addQuestion(r, admin, quiz, form(x)));
  const [z] = await quizzes.getQuizzes(v.id, q);
  await tx((r) => quizzes.saveQuiz(r, admin, quiz, z.rev, form({ title: "Q", required: "on", shuffle: "on", ...settings })));
  if (publish) await tx((r) => courses.publishVersion(r, admin, v.id));
  return { id, version: v.id, quiz, chapter: tree[0].id, slug: (await q("select slug from courses where id = $1", [id]))[0].slug, texts: (await q("select id from resources where version_id = $1 order by id", [v.id])).map((x) => x.id) };
}
async function enrolled(c) { const u = await student(); await tx((r) => learning.enroll(r, u, c.slug)); return { u, e: (await q("select id from enrollments where user_id = $1", [u.id]))[0].id }; }
async function sit(c, { u, e }, right = RIGHT) {
  await tx((r) => attempts.startQuiz(r, u, c.quiz));
  const id = (await attempts.getQuiz(e, c.quiz, q)).attempts[0].id, paper = await attempts.getPaper(id, q);
  return { id, paper, given: new Map(paper.map((l) => [l.position, right[l.question.body] ?? null])) };
}
const hand = (u, s) => tx((r) => attempts.submitQuiz(r, u, s.id, s.given));

before(async () => {
  ({ q, tx } = await openBase());
  [admin] = await q("insert into users (email, name, password_hash, role, email_verified_at) values ('a@b.test', 'A', 'x', 'super_admin', now()) returning id, name, role");
});

test("Comparaison des réponses", () => {
  assert.equal(isRight("short", ["Jésus"], "JESUS !"), true);
  assert.equal(isRight("short", ["Jésus"], "Paul"), false);
  assert.equal(isRight("multiple", ["a", "c"], ["a"]), false);
  assert.equal(isRight("multiple", ["a", "c"], ["a", "b", "c"]), false);
  assert.equal(isRight("single", "a", null), false);
  const choices = [{ id: "a", text: "x" }, { id: "b", text: "y" }];
  assert.equal(cleanAnswer("single", choices, "z"), null);
  assert.equal(cleanAnswer("single", choices, ["a"]), null);
  assert.deepEqual(cleanAnswer("multiple", choices, ["b", "a", "a", "z", 3]), ["a", "b"]);
});

test("Une question mal remplie est refusée", () => {
  const bad = (o, m) => assert.throws(() => quizzes.readQuestion(form(o)), m);
  bad({ ...SINGLE, right: "c" }, /bonne réponse/);
  bad({ ...SINGLE, choice_1: "" }, /deux choix/);
  bad({ ...SINGLE, choice_1: "Paul" }, /identiques/);
  bad({ ...MULTI, right_f: "on" }, /bonnes réponses/);
  bad({ kind: "multiple", body: "?", choice_0: "a", choice_1: "b" }, /bonnes réponses/);
  bad({ kind: "short", body: "?", accepted: " . " }, /Réponses acceptées/);
  bad({ kind: "open", body: "?" }, /Type/);
  bad({ ...SINGLE, points: "0" }, /Points/);
});

test("Publication : refusée tant qu'un questionnaire est vide ; figée ensuite", async () => {
  const empty = await course({ questions: [], publish: false });
  await assert.rejects(tx((r) => courses.publishVersion(r, admin, empty.version)), /n'a pas de question/);
  const c = await course();
  await assert.rejects(tx((r) => quizzes.addQuestion(r, admin, c.quiz, form(BOOL))));
  const [u] = await quizzes.getQuestions(c.quiz, q);
  await assert.rejects(tx(async (r) => { await r("update questions set status = 'draft' where id = $1", [u.id]); await r("update questions set body = 'Autre' where id = $1", [u.id]); }), /Question publiée/);
});

test("Le navigateur ne reçoit aucune bonne réponse avant la réussite", async () => {
  const c = await course(), who = await enrolled(c), s = await sit(c, who, {});
  const leak = async () => JSON.stringify([await attempts.getPaper(s.id, q), await attempts.getQuiz(who.e, c.quiz, q)]);
  assert.ok(s.paper.every((l) => l.correction === null && l.right === null));
  assert.doesNotMatch(await leak(), /SECRET|Christ/);
  assert.deepEqual(await hand(who.u, s), { score: 0, passed: false, course: false });
  assert.doesNotMatch(await leak(), /SECRET|Christ/);
  const again = await sit(c, who);
  assert.equal((await hand(who.u, again)).passed, true);
  assert.match(JSON.stringify(await attempts.getPaper(again.id, q)), /SECRET/);
});

test("Un questionnaire réussi ouvre le chapitre suivant, et termine la formation s'il est le dernier", async () => {
  const c = await course(), who = await enrolled(c), { u, e } = who;
  const open = async () => (await learning.getOutline(c.version, e, q)).map((h) => h.open);
  await tx((r) => learning.finishText(r, u, c.texts[0]));
  assert.deepEqual(await open(), [true, false]);
  const s = await sit(c, who, { "Qui ?": "b", "Vrai ?": "a" }), r1 = await hand(u, s);
  assert.deepEqual([r1.score, r1.passed], [60, false]); // 3 points sur 5
  assert.deepEqual(await open(), [true, false]);
  await hand(u, await sit(c, who));
  assert.deepEqual(await open(), [true, true]);
  assert.equal((await tx((r) => learning.finishText(r, u, c.texts[1]))).course, true);
});

test("Une question proposée attend la validation d'une personne", async () => {
  const c = await course({ questions: [BOOL], publish: false }), ask = () => quizzes.getQuestions(c.quiz, q);
  await tx((r) => quizzes.proposeQuestion(r, admin, c.quiz, form({ ...SINGLE, source: "Livre, page 1" })));
  const u = (await ask())[1];
  assert.deepEqual([u.status, u.origin], ["draft", "ai"]);
  assert.match(quizzes.missingQuestions(await quizzes.getQuizzes(c.version, q)).join(), /1 question à valider/);
  await assert.rejects(tx((r) => courses.publishVersion(r, admin, c.version)), /à valider/);
  await assert.rejects(tx((r) => quizzes.approveQuestion(r, admin, c.quiz, u.id, "0")), /a changé/);
  await tx((r) => quizzes.approveQuestion(r, admin, c.quiz, u.id, u.rev));
  assert.equal((await ask())[1].status, "approved");
  await tx((r) => courses.publishVersion(r, admin, c.version));
});

test("Copie rendue, copie d'un autre, double départ, essai après réussite", async () => {
  const c = await course(), who = await enrolled(c), other = await student(), s = await sit(c, who);
  await tx((r) => attempts.startQuiz(r, who.u, c.quiz)); // deuxième clic : la même copie
  assert.equal((await attempts.getQuiz(who.e, c.quiz, q)).attempts.length, 1);
  await assert.rejects(tx((r) => attempts.saveAnswer(r, other, s.id, 1, "a")), /introuvable/);
  await assert.rejects(hand(other, s), /introuvable/);
  await assert.rejects(tx((r) => attempts.startQuiz(r, other, c.quiz)), /pas inscrit/);
  const line = s.paper.find((l) => l.kind === "boolean");
  await tx((r) => attempts.saveAnswer(r, who.u, s.id, line.position, "a"));
  await tx((r) => attempts.saveAnswer(r, who.u, s.id, 99, "a")); // question inconnue : ignorée
  assert.equal((await attempts.getPaper(s.id, q)).find((l) => l.kind === "boolean").answer, "a");
  await hand(who.u, s);
  await assert.rejects(hand(who.u, s), /déjà rendu/);
  await assert.rejects(tx((r) => attempts.saveAnswer(r, who.u, s.id, 1, "a")), /déjà rendu/);
  await assert.rejects(tx((r) => attempts.startQuiz(r, who.u, c.quiz)), /déjà réussi/);
});

test("Nombre d'essais, attente et tirage", async () => {
  const c = await course({ settings: { max_attempts: "2", question_count: "2" } }), who = await enrolled(c);
  for (let i = 0; i < 2; i++) { const s = await sit(c, who, {}); assert.equal(s.paper.length, 2); await hand(who.u, s); }
  assert.equal((await attempts.getQuiz(who.e, c.quiz, q)).left, 0);
  await assert.rejects(tx((r) => attempts.startQuiz(r, who.u, c.quiz)), /nombre maximum/);
  const d = await course({ settings: { wait_hours: "2" } }), w2 = await enrolled(d);
  await hand(w2.u, await sit(d, w2, {}));
  assert.ok((await attempts.getQuiz(w2.e, d.quiz, q)).wait > new Date());
  await assert.rejects(tx((r) => attempts.startQuiz(r, w2.u, d.quiz)), /Tentative refusée/);
});

test("Nouvelle version : corriger une question ne change pas la version en ligne", async () => {
  const c = await course({ questions: [SINGLE] });
  await tx((r) => courses.newVersion(r, admin, c.id));
  const [v2] = await courses.getVersions(c.id, q), [z] = await quizzes.getQuizzes(v2.id, q), [u] = await quizzes.getQuestions(z.id, q);
  await tx((r) => quizzes.saveQuestion(r, admin, z.id, u.id, u.rev, form({ ...SINGLE, body: "Corrigée ?" })));
  assert.equal((await quizzes.getQuestions(z.id, q))[0].body, "Corrigée ?");
  assert.equal((await quizzes.getQuestions(c.quiz, q))[0].body, "Qui ?");
  // La copie, encore en brouillon, se modifie sur place ; une page restée ouverte est refusée.
  const [x] = await quizzes.getQuestions(z.id, q);
  await tx((r) => quizzes.saveQuestion(r, admin, z.id, x.id, x.rev, form({ ...SINGLE, body: "Encore ?" })));
  await assert.rejects(tx((r) => quizzes.saveQuestion(r, admin, z.id, x.id, x.rev, form(SINGLE))), /changé entre-temps/);
  await tx((r) => quizzes.unlinkQuestion(r, admin, z.id, x.id));
  await assert.rejects(tx((r) => quizzes.deleteQuestion(r, admin, u.id)), /sert encore/);
  await tx((r) => quizzes.reuseQuestion(r, admin, z.id, u.id));
  await tx((r) => quizzes.deleteQuestion(r, admin, x.id));
  await tx((r) => courses.publishVersion(r, admin, v2.id));
});
