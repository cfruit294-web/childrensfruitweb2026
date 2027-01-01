import "server-only";
import { draftOf, lockDraft, log, type Draft } from "@/lib/courses";
import { one, q, type Q } from "@/lib/db";
import { UserError } from "@/lib/errors";
import type { reader } from "@/lib/form";
import type { User } from "@/lib/permissions";
import { plural } from "@/lib/video";
import { isWritten, kindsFor, MAX_CHOICES, plainAnswer, type Answer, type Choice, type Question, type QuestionKind, type Quiz } from "@/lib/quiz-types";

type Form = ReturnType<typeof reader>;
const CHANGED = "Cet élément a changé entre-temps. Rechargez la page pour voir la dernière version.";
const QUIZ = "z.id, z.version_id, z.chapter_id, z.kind, z.minutes, z.title, z.required, z.question_count, z.pass_score, z.max_attempts, z.wait_hours, z.shuffle, z.xmin::text rev, (select count(*) from quiz_questions where quiz_id = z.id)::int total, (select count(*) from quiz_questions x join questions u on u.id = x.question_id where x.quiz_id = z.id and u.status <> 'approved')::int pending";
const QUESTION = "u.id, u.kind, u.body, u.choices, u.answer, u.explanation, u.difficulty, u.points, u.status, u.origin, u.source, u.xmin::text rev";

/** Les questionnaires, puis l'examen final. */
export const getQuizzes = (version: number, run: Q = q) => run<Quiz>(`select ${QUIZ} from quizzes z where z.version_id = $1 order by z.kind desc, z.id`, [version]);
export const getQuestions = (quiz: number, run: Q = q) => run<Question>(`select ${QUESTION} from questions u join quiz_questions x on x.question_id = u.id where x.quiz_id = $1 order by x.position, u.id`, [quiz]);
/** Les autres questions de la formation, à reprendre dans ce questionnaire. */
export const getBank = (course: number, quiz: number, exam: boolean) => q<Question & { used: boolean }>(
  `select ${QUESTION}, exists (select 1 from quiz_questions where question_id = u.id) or exists (select 1 from attempt_answers where question_id = u.id) used from questions u
   where u.course_id = $1 and u.status = 'approved' and u.kind = any($3::text[]) and not exists (select 1 from quiz_questions where question_id = u.id and quiz_id = $2) order by u.id desc limit 200`, [course, quiz, `{${kindsFor(exam).join()}}`]);
/** Ce qui manque aux questionnaires pour publier. La base refait ces contrôles. */
export const missingQuestions = (list: Quiz[]) => list.flatMap((z) => [...(z.pending ? [`« ${z.title} » a ${plural(z.pending, "question")} à valider.`] : []), ...(!z.total ? [`« ${z.title} » n'a pas de question.`] : z.question_count > z.total ? [`« ${z.title} » pose ${z.question_count} questions, mais n'en a que ${z.total}.`] : [])]);

export async function addQuiz(run: Q, user: User, chapter: number): Promise<{ course: number; quiz: number }> {
  const v = await draftOf(run, "chapters", chapter);
  if (await one("select 1 from quizzes where chapter_id = $1", [chapter], run)) throw new UserError("Ce chapitre a déjà un questionnaire. Rechargez la page.");
  const row = await one<{ id: number; title: string }>("insert into quizzes (version_id, chapter_id, kind, title, question_count) select version_id, id, 'quiz', left('Questionnaire : ' || title, 150), 1 from chapters where id = $1 returning id, title", [chapter], run);
  await log(run, user, v.course_id, "questionnaire ajouté", { title: row!.title });
  return { course: v.course_id, quiz: row!.id };
}
/** Un seul examen final par version. Il demande toutes les leçons et tous les questionnaires obligatoires. */
export async function addExam(run: Q, user: User, version: number): Promise<{ course: number; quiz: number }> {
  const v = await lockDraft(run, version);
  if (await one("select 1 from quizzes where version_id = $1 and kind = 'exam'", [version], run)) throw new UserError("Cette formation a déjà un examen final. Rechargez la page.");
  const row = await one<{ id: number }>("insert into quizzes (version_id, kind, title, question_count) values ($1, 'exam', $2, 1) returning id", [version, v.language === "en" ? "Final exam" : "Examen final"], run);
  await log(run, user, v.course_id, "examen ajouté");
  return { course: v.course_id, quiz: row!.id };
}
/** Reprend dans l'examen les questions de tous les questionnaires. Celles à valider le restent. */
export async function fillExam(run: Q, user: User, quiz: number): Promise<number> {
  const v = await draftOf(run, "quizzes", quiz);
  const added = await run("insert into quiz_questions (quiz_id, version_id, question_id, position) select $1::bigint, $2::bigint, s.question_id, (select coalesce(max(position), 0) from quiz_questions where quiz_id = $1::bigint) + row_number() over (order by s.chapter, s.position) from (select distinct on (x.question_id) x.question_id, x.position, h.position chapter from quiz_questions x join quizzes z on z.id = x.quiz_id join chapters h on h.id = z.chapter_id where z.version_id = $2::bigint order by x.question_id) s where not exists (select 1 from quiz_questions where quiz_id = $1::bigint and question_id = s.question_id) and exists (select 1 from quizzes where id = $1::bigint and kind = 'exam') returning question_id", [quiz, v.id]);
  if (!added.length) throw new UserError("Aucune nouvelle question à reprendre.");
  await run("update quizzes set question_count = (select count(*) from quiz_questions where quiz_id = $1) where id = $1", [quiz]);
  await log(run, user, v.course_id, "questions reprises dans l'examen", { questions: added.length });
  return added.length;
}
const whole = (f: Form, k: string, label: string, min: number, max: number, empty: number | null = null): number | null => {
  const v = f.raw(k), n = Number(v);
  if (!v && empty !== undefined) return empty;
  if (!/^\d+$/.test(v) || n < min || n > max) throw new UserError(`${label} : écrivez un nombre entre ${min} et ${max}.`);
  return n;
};
export async function saveQuiz(run: Q, user: User, id: number, rev: string, f: Form) {
  const v = await draftOf(run, "quizzes", id), total = (await one<{ n: number }>("select count(*)::int n from quiz_questions where quiz_id = $1", [id], run))!.n, title = f.text("title", "Titre", { max: 150, required: true });
  const saved = await one("update quizzes set title = $3, question_count = $5, pass_score = $6, max_attempts = $7, wait_hours = $8, shuffle = $9, required = kind = 'exam' or $4, minutes = $10 where id = $1 and xmin::text = $2 returning id",
    [id, rev, title, f.checked("required"), whole(f, "question_count", "Nombre de questions posées", 1, Math.max(1, total), Math.max(1, total)), whole(f, "pass_score", "Note pour réussir", 1, 100, 80), whole(f, "max_attempts", "Nombre d'essais", 1, 100), whole(f, "wait_hours", "Attente", 0, 720, 0), f.checked("shuffle"), whole(f, "minutes", "Durée", 1, 600)], run);
  if (!saved) throw new UserError(CHANGED);
  await log(run, user, v.course_id, "questionnaire modifié", { title });
}
export async function removeQuiz(run: Q, user: User, id: number): Promise<number> {
  const v = await draftOf(run, "quizzes", id), row = await one<{ title: string }>("delete from quizzes where id = $1 returning title", [id], run);
  await log(run, user, v.course_id, "questionnaire supprimé", { title: row!.title });
  return v.course_id;
}

type Content = { kind: QuestionKind; body: string; choices: Choice[]; answer: Answer | null; explanation: string; difficulty: number; points: number };
type Place = { exam: boolean; language: string };
const placeOf = async (run: Q, quiz: number, v: Draft): Promise<Place> => ({ exam: (await one<{ kind: string }>("select kind from quizzes where id = $1", [quiz], run))!.kind === "exam", language: v.language });
export function readQuestion(f: Form, { exam, language }: Place = { exam: false, language: "fr" }): Content {
  const kind = f.pick("kind", "Type", kindsFor(exam));
  const common = { kind, body: f.text("body", "Question", { max: 1000, required: true }), explanation: isWritten(kind) ? f.text("explanation", "Éléments attendus", { max: 1000, required: true }) : f.text("explanation", "Explication", { max: 1000 }), difficulty: whole(f, "difficulty", "Difficulté", 1, 3, 1)!, points: whole(f, "points", "Points", 1, 20, 1)! };
  if (isWritten(kind)) return { ...common, choices: [], answer: null };
  if (kind === "boolean") return { ...common, choices: [{ id: "a", text: language === "en" ? "True" : "Vrai" }, { id: "b", text: language === "en" ? "False" : "Faux" }], answer: f.pick("right", "Bonne réponse", ["a", "b"] as const) };
  if (kind === "short") {
    const answer = [...new Set(f.text("accepted", "Réponses acceptées", { max: 1000, required: true }).split("\n").map((s) => s.trim()).filter((s) => plainAnswer(s)))];
    if (!answer.length || answer.length > 20 || answer.some((a) => a.length > 200)) throw new UserError("Réponses acceptées : écrivez de 1 à 20 réponses, une par ligne.");
    return { ...common, choices: [], answer };
  }
  const choices = Array.from({ length: MAX_CHOICES }, (_, i) => ({ id: "abcdef"[i], text: f.text(`choice_${i}`, `Choix ${i + 1}`, { max: 300 }) })).filter((c) => c.text), known = (id: string) => choices.some((c) => c.id === id);
  if (choices.length < 2) throw new UserError("Écrivez au moins deux choix.");
  if (new Set(choices.map((c) => c.text)).size < choices.length) throw new UserError("Deux choix sont identiques.");
  if (kind === "single") { const right = f.raw("right"); if (!known(right)) throw new UserError("Cochez la bonne réponse, sur un choix rempli."); return { ...common, choices, answer: right }; }
  const picked = Array.from({ length: MAX_CHOICES }, (_, i) => "abcdef"[i]).filter((id) => f.checked(`right_${id}`));
  if (!picked.length || !picked.every(known)) throw new UserError("Cochez les bonnes réponses, sur des choix remplis.");
  return { ...common, choices, answer: picked };
}
const insertQuestion = async (run: Q, user: User, course: number, quiz: number, c: Content, source = "") =>
  (await one<{ id: number }>(`insert into questions (course_id, chapter_key, kind, body, choices, answer, explanation, difficulty, points, status, origin, source, created_by, approved_by, approved_at)
    values ($1, (select h.key from quizzes z join chapters h on h.id = z.chapter_id where z.id = $2), $3, $4, $5::jsonb, $6::jsonb, $7, $8, $9, $11, $12, $13, $10, case when $11 = 'approved' then $10::bigint end, case when $11 = 'approved' then now() end) returning id`,
    [course, quiz, c.kind, c.body, JSON.stringify(c.choices), JSON.stringify(c.answer), c.explanation, c.difficulty, c.points, user.id, source ? "draft" : "approved", source ? "ai" : "human", source], run))!.id;
/** « Toutes les questions » reste vrai quand la liste change. */
async function link(run: Q, v: Draft, quiz: number, question: number) {
  await run("update quizzes set question_count = question_count + 1 where id = $1 and question_count = (select count(*) from quiz_questions where quiz_id = $1)", [quiz]);
  await run("insert into quiz_questions (quiz_id, version_id, question_id, position) select $1::bigint, $2, $3, coalesce(max(position), 0) + 1 from quiz_questions where quiz_id = $1::bigint", [quiz, v.id, question]);
}
/** La personne qui écrit une question la valide. */
export async function addQuestion(run: Q, user: User, quiz: number, f: Form) {
  const v = await draftOf(run, "quizzes", quiz), c = readQuestion(f, await placeOf(run, quiz, v));
  await link(run, v, quiz, await insertQuestion(run, user, v.course_id, quiz, c));
  await log(run, user, v.course_id, "question ajoutée", { question: c.body.slice(0, 150) });
}
/** Une question proposée par une IA reste un brouillon : la formation ne se publie pas avant sa validation par une personne. « source » : où vérifier la réponse. */
export async function proposeQuestion(run: Q, user: User, quiz: number, f: Form) {
  const v = await draftOf(run, "quizzes", quiz), c = readQuestion(f, await placeOf(run, quiz, v)), source = f.text("source", "Source", { max: 200, required: true });
  await link(run, v, quiz, await insertQuestion(run, user, v.course_id, quiz, c, source));
  await log(run, user, v.course_id, "question proposée", { question: c.body.slice(0, 150) });
}
export async function approveQuestion(run: Q, user: User, quiz: number, id: number, rev: string) {
  const v = await draftOf(run, "quizzes", quiz);
  const u = await one<{ body: string }>("update questions u set status = 'approved', approved_by = $4, approved_at = now() where id = $1 and status = 'draft' and xmin::text = $3 and exists (select 1 from quiz_questions where question_id = u.id and quiz_id = $2) returning body", [id, quiz, rev, user.id], run);
  if (!u) throw new UserError(CHANGED);
  await log(run, user, v.course_id, "question validée", { question: u.body.slice(0, 150) });
}
export async function reuseQuestion(run: Q, user: User, quiz: number, question: number) {
  const v = await draftOf(run, "quizzes", quiz), u = await one<{ body: string; kind: QuestionKind }>("select body, kind from questions where id = $1 and course_id = $2 and status = 'approved'", [question, v.course_id], run);
  if (!u || !kindsFor((await placeOf(run, quiz, v)).exam).includes(u.kind)) throw new UserError("Cette question est introuvable.");
  if (await one("select 1 from quiz_questions where quiz_id = $1 and question_id = $2", [quiz, question], run)) throw new UserError("Cette question est déjà dans le questionnaire.");
  await link(run, v, quiz, question);
  await log(run, user, v.course_id, "question reprise", { question: u.body.slice(0, 150) });
}
/** Une question déjà publiée est remplacée par une copie corrigée, dans le brouillon seulement. « pending » : elle reste à valider. */
async function replaceQuestion(run: Q, user: User, v: Draft, quiz: number, id: number, c: Content, pending = false): Promise<number> {
  if (await one("select 1 from quiz_questions y join course_versions w on w.id = y.version_id where y.question_id = $1 and w.status = 'published'", [id], run)) {
    const copy = await insertQuestion(run, user, v.course_id, quiz, c);
    await run("update quiz_questions set question_id = $2 where question_id = $1 and version_id = $3", [id, copy, v.id]);
    return copy;
  }
  await run("update questions set status = 'draft' where id = $1", [id]);
  await run("update questions set kind = $2, body = $3, choices = $4::jsonb, answer = $5::jsonb, explanation = $6, difficulty = $7, points = $8, status = case when $10::boolean then 'draft' else 'approved' end, approved_by = case when $10::boolean then approved_by else $9::bigint end, approved_at = case when $10::boolean then approved_at else now() end where id = $1", [id, c.kind, c.body, JSON.stringify(c.choices), JSON.stringify(c.answer), c.explanation, c.difficulty, c.points, user.id, pending]);
  return id;
}
export async function saveQuestion(run: Q, user: User, quiz: number, id: number, rev: string, f: Form) {
  const v = await draftOf(run, "quizzes", quiz), c = readQuestion(f, await placeOf(run, quiz, v));
  if (!(await one("select u.id from questions u join quiz_questions x on x.question_id = u.id and x.quiz_id = $2 where u.id = $1 and u.xmin::text = $3 for update of u", [id, quiz, rev], run))) throw new UserError(CHANGED);
  if (isWritten(c.kind) && (await one("select 1 from quiz_questions x join quizzes z on z.id = x.quiz_id where x.question_id = $1 and z.version_id = $2 and z.kind = 'quiz'", [id, v.id], run))) throw new UserError("Cette question sert aussi dans un questionnaire de chapitre : elle ne peut pas devenir une réponse rédigée.");
  await replaceQuestion(run, user, v, quiz, id, c);
  await log(run, user, v.course_id, "question modifiée", { question: c.body.slice(0, 150) });
}
/** Ce que l'écran montrait : si une autre personne a changé la liste entre-temps, rien n'est écrasé. */
export const shareState = (list: Question[]) => list.map((u) => `${u.id}:${u.rev}`).join();
/** Ordre, points, difficulté et place de toutes les questions d'un questionnaire, en une fois. */
export async function saveShare(run: Q, user: User, quiz: number, f: Form) {
  const v = await draftOf(run, "quizzes", quiz), list = await getQuestions(quiz, run), all = await getQuizzes(v.id, run), from = all.find((z) => z.id === quiz)!;
  if (!list.length) throw new UserError("Ce questionnaire n'a pas encore de question.");
  if (f.raw("state") !== shareState(list)) throw new UserError(CHANGED);
  const rows = list.map((u, i) => ({ u, points: whole(f, `points_${u.id}`, `Points de la question ${i + 1}`, 1, 20, u.points)!, difficulty: whole(f, `difficulty_${u.id}`, `Difficulté de la question ${i + 1}`, 1, 3, u.difficulty)! as 1 | 2 | 3, rank: whole(f, `rank_${u.id}`, `Rang de la question ${i + 1}`, 1, 999, i + 1)!, place: f.optionalId(`place_${u.id}`) ?? quiz }));
  let position = 0;
  for (const r of rows.sort((a, b) => a.rank - b.rank)) { // le tri garde l'ordre actuel quand deux rangs sont égaux
    let id = r.u.id;
    if (r.points !== r.u.points || r.difficulty !== r.u.difficulty) id = await replaceQuestion(run, user, v, quiz, id, { ...r.u, points: r.points, difficulty: r.difficulty }, r.u.status === "draft");
    if (r.place === quiz) { await run("update quiz_questions set position = $3 where quiz_id = $1 and question_id = $2", [quiz, id, ++position]); continue; }
    const to = all.find((z) => z.id === r.place);
    if (!to) throw new UserError("Ce questionnaire est introuvable. Rechargez la page.");
    if (to.kind === "quiz" && isWritten(r.u.kind)) throw new UserError("Une réponse rédigée va seulement dans l'examen final.");
    if (await one("select 1 from quiz_questions where quiz_id = $1 and question_id = $2", [to.id, id], run)) throw new UserError(`« ${r.u.body.slice(0, 80)} » est déjà dans « ${to.title} ».`);
    await detach(run, quiz, id);
    await link(run, v, to.id, id);
  }
  await log(run, user, v.course_id, "questions et points répartis", { title: from.title, points: rows.reduce((n, r) => n + (r.place === quiz ? r.points : 0), 0), déplacées: rows.filter((r) => r.place !== quiz).length });
}
async function detach(run: Q, quiz: number, question: number) {
  await run("delete from quiz_questions where quiz_id = $1 and question_id = $2", [quiz, question]);
  await run("update quizzes set question_count = greatest(1, least(question_count, (select count(*) from quiz_questions where quiz_id = $1)::int)) where id = $1", [quiz]);
}
export async function unlinkQuestion(run: Q, user: User, quiz: number, question: number) {
  const v = await draftOf(run, "quizzes", quiz);
  await detach(run, quiz, question);
  await log(run, user, v.course_id, "question retirée du questionnaire", { question });
}
export async function deleteQuestion(run: Q, user: User, id: number) {
  const u = await one<{ course_id: number; body: string }>("delete from questions u where id = $1 and not exists (select 1 from quiz_questions where question_id = u.id) and not exists (select 1 from attempt_answers where question_id = u.id) returning course_id, body", [id], run);
  if (!u) throw new UserError("Cette question sert encore dans un questionnaire. Elle ne se supprime pas.");
  await log(run, user, u.course_id, "question supprimée", null, { question: u.body.slice(0, 150) });
}
