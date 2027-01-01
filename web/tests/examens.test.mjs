// Examen final : ouverture, temps, réponses rédigées, essai de plus et résultats. Le vrai code, sur une base jetable. npm test
import assert from "node:assert/strict";
import { before, test } from "node:test";
import { fields, openBase } from "./site.mjs";

const courses = await import("../src/lib/courses.ts"), learning = await import("../src/lib/learning.ts"), quizzes = await import("../src/lib/quizzes.ts"), attempts = await import("../src/lib/attempts.ts");
const { reader } = await import("../src/lib/form.ts");
let q, tx, admin, grader, n = 0;
const form = (o) => fields(reader, o);
const BOOL = { kind: "boolean", body: "Vrai ?", right: "a" }, OPEN = { kind: "open", body: "Expliquez", explanation: "SECRET", points: "3" };
/** Une leçon, un questionnaire et un examen. */
async function course({ exam = [BOOL], settings = {}, language = "fr", publish = true } = {}) {
  const id = await tx((r) => courses.createCourse(r, admin, form({ title: "Foi" }))), [v] = await courses.getVersions(id, q);
  await tx((r) => courses.saveVersion(r, admin, v.id, v.rev, form({ title: "Foi", summary: "Résumé", level: "beginner", sequential: "on", language })));
  await tx((r) => courses.addChapter(r, admin, v.id, form({ title: "Un" })));
  const [c] = await courses.getTree(v.id, q), { lesson } = await tx((r) => courses.addLesson(r, admin, c.id, form({ title: "L" })));
  await tx((r) => courses.addText(r, admin, lesson, form({ title: "T", body: "mot", required: "on" })));
  const { quiz } = await tx((r) => quizzes.addQuiz(r, admin, c.id));
  await tx((r) => quizzes.addQuestion(r, admin, quiz, form({ ...BOOL, body: "Chapitre ?" })));
  const { quiz: final } = await tx((r) => quizzes.addExam(r, admin, v.id));
  for (const x of exam) await tx((r) => quizzes.addQuestion(r, admin, final, form(x)));
  const z = (await quizzes.getQuizzes(v.id, q)).find((x) => x.id === final);
  await tx((r) => quizzes.saveQuiz(r, admin, final, z.rev, form({ title: "Examen", minutes: "30", ...settings })));
  if (publish) await tx((r) => courses.publishVersion(r, admin, v.id));
  return { id, version: v.id, quiz, exam: final, slug: (await q("select slug from courses where id = $1", [id]))[0].slug, text: (await q("select id from resources where version_id = $1", [v.id]))[0].id };
}
async function enrolled(c, ready = true) {
  const [u] = await q("insert into users (email, name, password_hash, role, email_verified_at, birth_date) values ($1, $2, 'x', 'student', now(), '1990-01-01') returning id, name, email, role", [`x${++n}@essai.test`, `Awa ${n}`]);
  await tx((r) => learning.enroll(r, u, c.slug));
  const who = { u, e: (await q("select id from enrollments where user_id = $1", [u.id]))[0].id };
  if (ready) { await tx((r) => learning.finishText(r, u, c.text)); await hand(who, c.quiz, "a"); }
  return who;
}
async function sit({ u, e }, quiz) { await tx((r) => attempts.startQuiz(r, u, quiz)); return (await attempts.getQuiz(e, quiz, q)).attempts[0].id; }
async function hand(who, quiz, answer) { const a = await sit(who, quiz), given = new Map((await attempts.getPaper(a, q)).map((l) => [l.position, answer])); return { a, ...(await tx((r) => attempts.submitQuiz(r, who.u, a, given))) }; }
const state = async (_, { e }) => (await q("select status from enrollments where id = $1", [e]))[0].status;
/** Avance l'horloge d'une copie : la base refuse ce changement au site lui-même. */
const expire = (a) => tx(async (r) => { await r("alter table quiz_attempts disable trigger g"); await r("update quiz_attempts set deadline_at = now() - interval '1 minute', started_at = now() - interval '31 minutes' where id = $1", [a]); await r("alter table quiz_attempts enable trigger g"); });

before(async () => {
  ({ q, tx } = await openBase());
  [admin, grader] = await q("insert into users (email, name, password_hash, role, email_verified_at) values ('a@b.test', 'A', 'x', 'super_admin', now()), ('g@b.test', 'G', 'x', 'super_admin', now()) returning id, name, email, role");
});

test("L'examen s'ouvre après les leçons et les questionnaires, et termine la formation", async () => {
  const c = await course(), who = await enrolled(c, false), last = async () => (await learning.getOutline(c.version, who.e, q)).at(-1);
  assert.equal((await last()).exam, true); assert.equal((await last()).quizzes[0].state, "locked");
  await assert.rejects(tx((r) => attempts.startQuiz(r, who.u, c.exam)), /Examen verrouillé/);
  await tx((r) => learning.finishText(r, who.u, c.text));
  await assert.rejects(tx((r) => attempts.startQuiz(r, who.u, c.exam)), /Examen verrouillé/);
  assert.equal((await hand(who, c.quiz, "a")).course, false);
  assert.equal((await last()).quizzes[0].state, "new"); assert.equal(await state(c, who), "active");
  assert.equal((await hand(who, c.exam, "a")).course, true); assert.equal(await state(c, who), "completed");
});

test("Un seul examen ; les réponses rédigées sont réservées à l'examen", async () => {
  const c = await course({ publish: false });
  await assert.rejects(tx((r) => quizzes.addExam(r, admin, c.version)), /déjà un examen/);
  await assert.rejects(tx((r) => quizzes.addQuestion(r, admin, c.quiz, form(OPEN))), /Type/);
  await assert.rejects(tx((r) => quizzes.addQuestion(r, admin, c.exam, form({ ...OPEN, explanation: "" }))), /Éléments attendus/);
  assert.equal(await tx((r) => quizzes.fillExam(r, admin, c.exam)), 1);
  await assert.rejects(tx((r) => quizzes.fillExam(r, admin, c.exam)), /Aucune nouvelle/);
  const shared = (await quizzes.getQuestions(c.exam, q)).find((u) => u.body === "Chapitre ?");
  await assert.rejects(tx((r) => quizzes.saveQuestion(r, admin, c.exam, shared.id, shared.rev, form(OPEN))), /questionnaire de chapitre/);
  assert.equal((await quizzes.getQuizzes(c.version, q)).find((z) => z.kind === "exam").question_count, 2);
});

test("Temps écoulé : seules les réponses déjà enregistrées comptent", async () => {
  const c = await course(), who = await enrolled(c), a = await sit(who, c.exam);
  assert.ok((await attempts.getQuiz(who.e, c.exam, q)).attempts[0].seconds > 1700);
  await tx((r) => attempts.saveAnswer(r, who.u, a, 1, "b"));
  await expire(a);
  await assert.rejects(tx((r) => attempts.saveAnswer(r, who.u, a, 1, "a")), /Temps écoulé/);
  assert.equal((await tx((r) => attempts.submitQuiz(r, who.u, a, new Map([[1, "a"]])))).score, 0);
  // Jamais revenu : le site rend la copie, avec la bonne réponse enregistrée avant la fin.
  const b = await sit(who, c.exam);
  await tx((r) => attempts.saveAnswer(r, who.u, b, 1, "a"));
  assert.equal(await tx((r) => attempts.closeLate(r, { course: c.id })), 0);
  await expire(b);
  assert.equal(await tx((r) => attempts.closeLate(r, { course: c.id })), 1);
  assert.equal(await state(c, who), "completed");
});

test("Réponse rédigée : une personne corrige, jamais sa propre copie", async () => {
  const c = await course({ exam: [BOOL, OPEN] }), who = await enrolled(c), a = await sit(who, c.exam), paper = await attempts.getPaper(a, q), pos = (k) => paper.find((l) => l.kind === k).position;
  assert.ok(!JSON.stringify(paper).includes("SECRET"));
  const r1 = await tx((r) => attempts.submitQuiz(r, who.u, a, new Map([[pos("boolean"), "a"], [pos("open"), "Ma réponse"]])));
  assert.equal(r1.score, null);
  const sent = await attempts.getPaper(a, q);
  assert.ok(sent.every((l) => l.awarded === null && l.right === null)); assert.ok(!JSON.stringify(sent).includes("SECRET"));
  await assert.rejects(tx((r) => attempts.startQuiz(r, who.u, c.exam)).then(async () => { if ((await attempts.getQuiz(who.e, c.exam, q)).attempts.length === 1) throw Error("aucune autre copie"); }), /aucune autre copie/);
  const [note] = await q("select link from notifications where user_id = $1 and title = 'Une copie à corriger'", [grader.id]);
  assert.equal(note.link, `/gestion/formations/${c.id}/resultats/${who.e}?copie=${a}`);
  assert.equal((await attempts.getResults(c.id, { state: "corriger" }, q)).length, 1);
  const p = `p${pos("open")}`;
  await assert.rejects(tx((r) => attempts.gradeAttempt(r, who.u, a, form({ [p]: "3" }))), /propre copie/);
  for (const bad of ["4", "", "-1", "x"]) await assert.rejects(tx((r) => attempts.gradeAttempt(r, grader, a, form({ [p]: bad }))), /entre 0 et 3/);
  const g = await tx((r) => attempts.gradeAttempt(r, grader, a, form({ [p]: "2,5", [`c${pos("open")}`]: "Bien" })));
  assert.deepEqual([g.score, g.passed, g.course], [87.5, true, true]);
  assert.equal((await attempts.getPaper(a, q)).find((l) => l.kind === "open").comment, "Bien");
  assert.equal((await q("select 1 from notifications where user_id = $1 and title = 'Votre examen est corrigé'", [who.u.id])).length, 1);
  await assert.rejects(tx((r) => attempts.gradeAttempt(r, grader, a, form({ [p]: "3" }))), /déjà corrigée/);
});

test("Essai de plus : seulement quand tous sont utilisés, avec une raison", async () => {
  const c = await course({ settings: { max_attempts: "1" } }), who = await enrolled(c), give = (by = grader, reason = "Coupure") => tx((r) => attempts.grantAttempt(r, by, who.e, c.exam, form({ reason })));
  await assert.rejects(give(), /pas besoin/);
  await hand(who, c.exam, "b");
  await assert.rejects(tx((r) => attempts.startQuiz(r, who.u, c.exam)), /nombre maximum/);
  await assert.rejects(give(who.u), /vous accorder/); await assert.rejects(give(grader, ""), /Raison/);
  await give(); await assert.rejects(give(), /pas besoin/);
  assert.equal((await attempts.getQuiz(who.e, c.exam, q)).left, 1);
  assert.equal((await hand(who, c.exam, "a")).course, true);
  await assert.rejects(q("delete from attempt_grants"));
  const r = await attempts.getResult(c.id, who.e, q);
  assert.deepEqual([r.done, r.required, r.attempts, r.best, r.passed], [3, 3, 2, 100, true]);
  assert.equal((await attempts.getResults(c.id, { search: who.u.email }, q)).length, 1); assert.equal((await attempts.getResults(c.id, { search: "%" }, q)).length, 0);
});

test("Formation en anglais : langue gardée d'une version à l'autre, choix True et False", async () => {
  const c = await course({ language: "en" });
  assert.deepEqual((await quizzes.getQuestions(c.exam, q))[0].choices.map((x) => x.text), ["True", "False"]);
  await tx((r) => courses.newVersion(r, admin, c.id));
  const [v] = await courses.getVersions(c.id, q); assert.equal(v.language, "en");
  assert.equal((await quizzes.getQuizzes(v.id, q)).find((z) => z.kind === "exam").minutes, 30);
});
