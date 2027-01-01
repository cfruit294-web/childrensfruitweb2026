import "server-only";
import { audit } from "@/lib/audit";
import { one, q, type Q } from "@/lib/db";
import { UserError } from "@/lib/errors";
import type { reader } from "@/lib/form";
import { closeCourse } from "@/lib/learning";
import { markText, type Lang } from "@/lib/learn-text";
import { inCourse, notifyMember, notifyStaff } from "@/lib/notify";
import type { User } from "@/lib/permissions";
import { cleanAnswer, isRight, isWritten, type Answer, type Choice, type QuestionKind } from "@/lib/quiz-types";

type Me = Pick<User, "id" | "name" | "email">;
type Form = ReturnType<typeof reader>;
export type Attempt = { id: number; number: number; status: "in_progress" | "submitted" | "graded"; score: number | null; passed: boolean | null; started_at: Date; submitted_at: Date | null; /** Temps restant, mesuré par la base. */ seconds: number | null };
export type QuizView = {
  id: number; kind: "quiz" | "exam"; title: string; required: boolean; question_count: number; pass_score: number; minutes: number | null; max_attempts: number | null; wait_hours: number; open: boolean;
  attempts: Attempt[]; passed: boolean; /** Prochain essai possible, si un délai court encore. */ wait: Date | null; left: number | null;
};
const ATTEMPT = "id, number, status, score::float score, passed, started_at, submitted_at, greatest(0, ceil(extract(epoch from deadline_at - clock_timestamp())))::int seconds";
/** Un questionnaire ou l'examen de la version suivie par cette inscription. */
export async function getQuiz(enrollment: number, quiz: number, run: Q = q): Promise<QuizView | undefined> {
  const z = await one<Omit<QuizView, "attempts" | "passed" | "wait" | "left"> & { extra: number }>(
    `select z.id, z.kind, z.title, z.required, z.question_count, z.pass_score, z.minutes, z.max_attempts, z.wait_hours, case z.kind when 'exam' then lessons_done(e.id) else chapter_open(e.id, z.chapter_id) end open,
      (select count(*) from attempt_grants where enrollment_id = e.id and quiz_id = z.id)::int extra from quizzes z join enrollments e on e.version_id = z.version_id where e.id = $1 and z.id = $2`, [enrollment, quiz], run);
  if (!z) return;
  const { extra, ...view } = z, attempts = await run<Attempt>(`select ${ATTEMPT} from quiz_attempts where enrollment_id = $1 and quiz_id = $2 order by number desc`, [enrollment, quiz]);
  const last = attempts[0], next = last?.submitted_at && z.wait_hours ? new Date(new Date(last.submitted_at).getTime() + z.wait_hours * 3_600_000) : null;
  return { ...view, attempts, passed: attempts.some((a) => a.passed), wait: next && next > new Date() ? next : null, left: z.max_attempts === null ? null : Math.max(0, z.max_attempts + extra - attempts.length) };
}
export async function startQuiz(run: Q, user: Me, quiz: number) {
  // L'inscription est réservée le temps du départ : un double clic n'ouvre qu'une copie.
  const e = await one<{ id: number; version_id: number }>("select e.id, e.version_id from enrollments e join quizzes z on z.version_id = e.version_id where e.user_id = $1 and z.id = $2 and e.status <> 'withdrawn' for update of e", [user.id, quiz], run);
  if (!e) throw new UserError("Vous n'êtes pas inscrit à cette formation.");
  const old = await one<{ passed: boolean; open: boolean }>("select coalesce(bool_or(passed), false) passed, coalesce(bool_or(status <> 'graded'), false) open from quiz_attempts where enrollment_id = $1 and quiz_id = $2", [e.id, quiz], run);
  if (old!.open) return;
  if (old!.passed) throw new UserError("Vous avez déjà réussi cette épreuve.");
  await run("insert into quiz_attempts (enrollment_id, version_id, quiz_id) values ($1, $2, $3)", [e.id, e.version_id, quiz]);
}

export type PaperLine = {
  position: number; kind: QuestionKind; points: number; question: { body: string; choices: Choice[] }; answer: Answer | null; right: boolean | null;
  /** Points obtenus et mot du correcteur, une fois la copie notée. */ awarded: number | null; comment: string; correction: { answer: Answer | null; explanation: string } | null;
};
/** La copie. La correction ne quitte la base qu'après une réussite : avant, elle donnerait les réponses de l'essai suivant. */
export const getPaper = (attempt: number, run: Q = q) => run<PaperLine>(
  `select p.position, p.kind, p.points, p.question, p.answer, case when a.status = 'graded' then p.awarded > 0 end "right", case when a.status = 'graded' then p.awarded::float end awarded, case when a.status = 'graded' then p.comment else '' end "comment",
    case when a.status = 'graded' and a.passed then p.correction end correction
   from attempt_answers p join quiz_attempts a on a.id = p.attempt_id where p.attempt_id = $1 order by p.position`, [attempt]);

type Own = { id: number; enrollment_id: number; status: string; late: boolean };
const LATE = "coalesce(clock_timestamp() > a.deadline_at + interval '10 seconds', false) late";
async function own(run: Q, user: Me, attempt: number): Promise<Own> {
  const a = await one<Own>(`select a.id, a.enrollment_id, a.status, ${LATE} from quiz_attempts a join enrollments e on e.id = a.enrollment_id where a.id = $1 and e.user_id = $2 and may_study(e.id) for update of a`, [attempt, user.id], run);
  if (!a) throw new UserError("Cette copie est introuvable.");
  if (a.status !== "in_progress") throw new UserError("Vous avez déjà rendu cette copie. Rechargez la page.");
  return a;
}
/** given : ce que le navigateur envoie, par numéro de question. Une question absente garde sa réponse enregistrée. */
async function write(run: Q, attempt: number, given: Map<number, unknown>) {
  const lines = await run<{ position: number; kind: QuestionKind; choices: Choice[] }>("select position, kind, question->'choices' choices from attempt_answers where attempt_id = $1", [attempt]);
  for (const l of lines) if (given.has(l.position)) {
    const answer = cleanAnswer(l.kind, l.choices, given.get(l.position));
    await run("update attempt_answers set answer = $3::jsonb where attempt_id = $1 and position = $2 and answer is distinct from $3::jsonb", [attempt, l.position, answer === null ? null : JSON.stringify(answer)]);
  }
}
export async function saveAnswer(run: Q, user: Me, attempt: number, position: number, given: unknown) {
  await own(run, user, attempt);
  await write(run, attempt, new Map([[position, given]]));
}
export type Outcome = { score: number | null; passed: boolean; course: boolean };
/** Rend la copie. Le site note tout de suite ce qu'il peut ; une réponse rédigée attend une personne. */
async function finish(run: Q, student: Me, a: { id: number; enrollment_id: number }): Promise<Outcome> {
  await run("update quiz_attempts set status = 'submitted' where id = $1", [a.id]);
  const lines = await run<{ position: number; kind: QuestionKind; points: number; answer: Answer | null; expected: Answer }>("select position, kind, points, answer, correction->'answer' expected from attempt_answers where attempt_id = $1", [a.id]);
  for (const l of lines) if (!isWritten(l.kind)) await run("update attempt_answers set awarded = $3 where attempt_id = $1 and position = $2", [a.id, l.position, isRight(l.kind, l.expected, l.answer) ? l.points : 0]);
  if (lines.some((l) => isWritten(l.kind))) {
    const c = (await one<{ course_id: number; title: string }>("select e.course_id, v.title from enrollments e join course_versions v on v.id = e.version_id where e.id = $1", [a.enrollment_id], run))!;
    await notifyStaff(run, "courses.manage", { title: "Une copie à corriger", body: `${student.name} a rendu l'examen de « ${c.title} ».`, link: `/gestion/formations/${c.course_id}/resultats/${a.enrollment_id}?copie=${a.id}` }, student.id);
    return { score: null, passed: false, course: false };
  }
  const r = (await one<{ score: number; passed: boolean }>("update quiz_attempts set status = 'graded' where id = $1 returning score::float score, passed", [a.id], run))!;
  return { ...r, course: r.passed && (await closeCourse(run, student, a.enrollment_id)) };
}
/** La note est calculée ici, puis par la base. Le navigateur n'envoie que des réponses. Après l'heure, seules les réponses déjà enregistrées comptent. */
export async function submitQuiz(run: Q, user: Me, attempt: number, given: Map<number, unknown>): Promise<Outcome> {
  const a = await own(run, user, attempt);
  if (!a.late) await write(run, attempt, given);
  return finish(run, user, a);
}
/** Rend les copies dont le temps est écoulé, même si l'étudiant n'est jamais revenu. */
export async function closeLate(run: Q, scope: { enrollment: number } | { course: number } | { user: number } | { all: true }) {
  const [column, id] = "enrollment" in scope ? ["e.id", scope.enrollment] : "course" in scope ? ["e.course_id", scope.course] : "user" in scope ? ["e.user_id", scope.user] : ["1", 1];
  let n = 0;
  for (const a of await run<{ id: number; enrollment_id: number; user_id: number; name: string; email: string }>(
    `select a.id, a.enrollment_id, u.id user_id, u.name, u.email from quiz_attempts a join enrollments e on e.id = a.enrollment_id join users u on u.id = e.user_id where ${column} = $1::bigint and a.status = 'in_progress' and clock_timestamp() > a.deadline_at + interval '10 seconds' order by a.id for update of a`, [id])) { await finish(run, { id: a.user_id, name: a.name, email: a.email }, a); n++; }
  return n;
}

// ─── Côté équipe : résultats, correction et essai de plus ───
export type Result = { id: number; user_id: number; course_id: number; course: string; name: string; email: string; version: number; status: "active" | "completed" | "withdrawn"; enrolled_at: Date; completed_at: Date | null; required: number; done: number; exam: number | null; best: number | null; attempts: number; passed: boolean; waiting: number; total: number };
export const RESULT_STATES = { corriger: "Copies à corriger", active: "En cours", completed: "Terminées", withdrawn: "Désinscrits" } as const;
const RESULT = `select e.id, e.user_id, e.course_id, v.title course, u.name, u.email, v.number "version", e.status, e.enrolled_at, e.completed_at,
    ((select count(*) from lessons where version_id = v.id and required) + (select count(*) from quizzes where version_id = v.id and required))::int required,
    ((select count(*) from lesson_progress p join lessons l on l.id = p.lesson_id where p.enrollment_id = e.id and l.required and p.completed_at is not null) + (select count(*) from quizzes z where z.version_id = v.id and z.required and quiz_passed(e.id, z.id)))::int done,
    x.id exam, a.best, coalesce(a.attempts, 0)::int attempts, coalesce(a.passed, false) passed, (select count(*) from quiz_attempts where enrollment_id = e.id and status = 'submitted')::int waiting, count(*) over ()::int total
  from enrollments e join users u on u.id = e.user_id join course_versions v on v.id = e.version_id left join quizzes x on x.version_id = v.id and x.kind = 'exam'
  left join lateral (select max(score)::float best, count(*) attempts, bool_or(passed) passed from quiz_attempts where enrollment_id = e.id and quiz_id = x.id) a on true`;
type ResultFilter = { user?: number | null; search?: string; state?: string; page?: number; size?: number };
/** course : une formation, ou toutes (null). */
export const getResults = (course: number | null, { user = null, search = "", state = "", page = 1, size = 30 }: ResultFilter, run: Q = q) => run<Result>(
  `${RESULT} where ($1::bigint is null or e.course_id = $1) and ($4::bigint is null or e.user_id = $4) and ($2 = '' or concat_ws(' ', u.name, u.email) ilike '%' || $2 || '%') and case $3 when '' then true when 'corriger' then exists (select 1 from quiz_attempts where enrollment_id = e.id and status = 'submitted') else e.status = $3 end
   order by e.enrolled_at desc, e.id desc limit ${size} offset ${(page - 1) * size}`, [course, search.replace(/[\\%_]/g, "\\$&"), state, user]);
export const getResult = (course: number, enrollment: number, run: Q = q) => one<Result>(`${RESULT} where e.course_id = $1 and e.id = $2`, [course, enrollment], run);
export type StaffAttempt = Attempt & { quiz_id: number; graded_at: Date | null; grader: string | null };
export const getAttempts = (enrollment: number, run: Q = q) => run<StaffAttempt>(`select a.id, a.quiz_id, a.number, a.status, a.score::float score, a.passed, a.started_at, a.submitted_at, null::int seconds, a.graded_at, u.name grader from quiz_attempts a left join users u on u.id = a.graded_by where a.enrollment_id = $1 order by a.id desc`, [enrollment]);
export const getGrants = (enrollment: number, run: Q = q) => run<{ id: number; quiz_id: number; reason: string; created_at: Date; by: string }>(`select g.id, g.quiz_id, g.reason, g.created_at, u.name "by" from attempt_grants g join users u on u.id = g.granted_by where g.enrollment_id = $1 order by g.id desc`, [enrollment]);
export type StaffLine = Omit<PaperLine, "correction" | "right"> & { correction: { answer: Answer | null; explanation: string } };
/** Pour l'équipe seulement : avec la correction, à tout moment. */
export const getStaffPaper = (enrollment: number, attempt: number, run: Q = q) => run<StaffLine>(`select p.position, p.kind, p.points, p.question, p.answer, p.awarded::float awarded, p.comment, p.correction from attempt_answers p join quiz_attempts a on a.id = p.attempt_id where a.enrollment_id = $1 and a.id = $2 order by p.position`, [enrollment, attempt]);

type Seat = { id: number; enrollment_id: number; user_id: number; name: string; email: string; course_id: number; course: string; slug: string; quiz: string; language: Lang };
const SEAT = "e.id enrollment_id, u.id user_id, u.name, u.email, e.course_id, v.title course, c.slug, z.title quiz, v.language";
export async function gradeAttempt(run: Q, staff: User, attempt: number, f: Form): Promise<Outcome> {
  const a = await one<Seat>(`select a.id, ${SEAT} from quiz_attempts a join enrollments e on e.id = a.enrollment_id join users u on u.id = e.user_id join course_versions v on v.id = e.version_id join courses c on c.id = e.course_id join quizzes z on z.id = a.quiz_id where a.id = $1 and a.status = 'submitted' for update of a`, [attempt], run);
  if (!a) throw new UserError("Cette copie est déjà corrigée. Rechargez la page.");
  if (a.user_id === staff.id) throw new UserError("Vous ne pouvez pas corriger votre propre copie.");
  for (const l of await run<{ position: number; kind: QuestionKind; points: number }>("select position, kind, points from attempt_answers where attempt_id = $1 order by position", [attempt])) if (isWritten(l.kind)) {
    const raw = f.raw(`p${l.position}`).replace(",", "."), points = Number(raw);
    if (!/^\d{1,3}(\.\d{1,2})?$/.test(raw) || points > l.points) throw new UserError(`Question ${l.position} : donnez une note entre 0 et ${l.points}.`);
    await run(`update attempt_answers set awarded = $3, "comment" = $4 where attempt_id = $1 and position = $2`, [attempt, l.position, points, f.text(`c${l.position}`, `Question ${l.position}, commentaire`, { max: 1000 })]);
  }
  const r = (await one<{ score: number; passed: boolean }>("update quiz_attempts set status = 'graded', graded_by = $2 where id = $1 returning score::float score, passed", [attempt, staff.id], run))!, student = { id: a.user_id, name: a.name, email: a.email };
  await audit(run, staff, "Formation : copie corrigée", "enrollment", a.enrollment_id, null, { copie: attempt, note: r.score, reussi: r.passed });
  const score = markText(a.language, r.score);
  await notifyMember(run, student, inCourse(a.language, (say) => ({ title: say("Votre examen est corrigé", "Your exam has been marked"), body: say(`« ${a.course} » : ${score} sur 100. ${r.passed ? "Examen réussi." : "Le seuil n'est pas atteint."}`, `“${a.course}”: ${score} out of 100. ${r.passed ? "Exam passed." : "The pass mark was not reached."}`), link: `/formations/${a.slug}` })));
  return { ...r, course: r.passed && (await closeCourse(run, student, a.enrollment_id)) };
}
/** Un essai de plus, quand l'étudiant a utilisé tous les siens. */
export async function grantAttempt(run: Q, staff: User, enrollment: number, quiz: number, f: Form) {
  const reason = f.text("reason", "Raison", { max: 300, required: true });
  const s = await one<Seat & { version_id: number }>(`select z.id, z.version_id, ${SEAT} from enrollments e join quizzes z on z.version_id = e.version_id join users u on u.id = e.user_id join course_versions v on v.id = e.version_id join courses c on c.id = e.course_id where e.id = $1 and z.id = $2 and e.status = 'active' for update of e`, [enrollment, quiz], run);
  if (!s) throw new UserError("Cette inscription est introuvable ou terminée.");
  if (s.user_id === staff.id) throw new UserError("Vous ne pouvez pas vous accorder un essai.");
  const z = (await getQuiz(enrollment, quiz, run))!;
  if (z.passed || z.left !== 0 || z.attempts[0]?.status !== "graded") throw new UserError("Cet étudiant n'a pas besoin d'un essai de plus. Rechargez la page.");
  await run("insert into attempt_grants (enrollment_id, version_id, quiz_id, reason, granted_by) values ($1, $2, $3, $4, $5)", [enrollment, s.version_id, quiz, reason, staff.id]);
  await audit(run, staff, "Formation : essai accordé", "enrollment", enrollment, null, { epreuve: s.quiz, raison: reason });
  await notifyMember(run, { id: s.user_id, email: s.email }, inCourse(s.language, (say) => ({ title: say("Un essai de plus", "One more attempt"), body: say(`Vous pouvez repasser « ${s.quiz} » de la formation « ${s.course} ».`, `You can take “${s.quiz}” again in the course “${s.course}”.`), link: `/formations/${s.slug}` })));
}
