import "server-only";
import { getResults, type Result } from "@/lib/attempts";
import { one, q, type Q } from "@/lib/db";
import { csvText, toBook, type Sheet, type XCell } from "@/lib/export";
import { getOutline, listCourses, nextStep, stepsOf, type CourseCard } from "@/lib/learning";
import type { Lang } from "@/lib/learn-text";

// ─── Espace de l'étudiant ───
export type MyCourse = CourseCard & { chaptersDone: number; last: string | null; next: string | null; /** Un examen final reste à réussir. */ examLeft: boolean; allowed: boolean };
/** Un chapitre est terminé quand tout son obligatoire l'est. L'examen final n'est pas un chapitre. */
export async function myProgress(user: number, run: Q = q): Promise<MyCourse[]> {
  const { items } = await listCourses(user, { mine: true, perPage: 100 }, run);
  const seats = await run<{ course_id: number; id: number; allowed: boolean; last: string | null }>(
    `select e.course_id, e.id, may_study(e.id) allowed, (select l.title from lesson_progress p join lessons l on l.id = p.lesson_id where p.enrollment_id = e.id
       order by greatest(p.started_at, p.completed_at, (select max(r.updated_at) from resource_progress r join resources x on x.id = r.resource_id where r.enrollment_id = e.id and x.lesson_id = l.id)) desc, l.id desc limit 1) "last"
     from enrollments e where e.user_id = $1 and e.status <> 'withdrawn'`, [user]);
  return Promise.all(items.map(async (c) => {
    const e = seats.find((s) => s.course_id === c.id)!, outline = await getOutline(c.version_id, e.id, run);
    return { ...c, allowed: e.allowed, last: e.last, next: nextStep(outline)?.path ?? null, examLeft: outline.some((h) => h.exam && h.quizzes.some((z) => z.state !== "done")), chaptersDone: outline.filter((h) => !h.exam && stepsOf(h).every((s) => !s.required || s.state === "done")).length };
  }));
}
export type Overview = { total: number; active: number; completed: number; average: number | null; minutes: number };
/** Temps : durée réelle des vidéos regardées et des examens, et lecture estimée (200 mots par minute) des textes marqués comme lus. */
export const myOverview = async (user: number, run: Q = q) => (await one<Overview>(
  `with mine as (select id, status from enrollments where user_id = $1 and status <> 'withdrawn')
   select count(*)::int total, count(*) filter (where status = 'active')::int active, count(*) filter (where status = 'completed')::int completed,
    (select avg(best)::float from (select max(a.score) best from quiz_attempts a join quizzes z on z.id = a.quiz_id where a.enrollment_id in (select id from mine) and z.kind = 'exam' and a.status = 'graded' group by a.enrollment_id) b) average,
    (coalesce((select sum(seconds_spent) from resource_progress where enrollment_id in (select id from mine)), 0) / 60.0
     + coalesce((select sum(array_length(regexp_split_to_array(btrim(r.body), '\\s+'), 1)) from resource_progress p join resources r on r.id = p.resource_id where p.enrollment_id in (select id from mine) and p.completed_at is not null and r.kind = 'text'), 0) / 200.0
     + coalesce((select sum(extract(epoch from submitted_at - started_at)) from quiz_attempts a join quizzes z on z.id = a.quiz_id where a.enrollment_id in (select id from mine) and z.kind = 'exam' and submitted_at is not null and deadline_at is not null), 0) / 60.0)::int minutes from mine`, [user], run))!;
export type MyResult = { id: number; quiz_id: number; slug: string; course: string; language: Lang; title: string; kind: "quiz" | "exam"; number: number; status: "in_progress" | "submitted" | "graded"; score: number | null; passed: boolean | null; started_at: Date; submitted_at: Date | null; pass_score: number };
/** Tous les essais, les examens d'abord. */
export const myResults = (user: number, run: Q = q) => run<MyResult>(
  `select a.id, a.quiz_id, c.slug, v.title course, v.language, z.title, z.kind, a.number, a.status, a.score::float score, a.passed, a.started_at, a.submitted_at, z.pass_score
   from quiz_attempts a join enrollments e on e.id = a.enrollment_id join courses c on c.id = e.course_id join course_versions v on v.id = e.version_id join quizzes z on z.id = a.quiz_id
   where e.user_id = $1 and e.status <> 'withdrawn' order by a.id desc limit 500`, [user]);

// ─── Équipe : chiffres, étudiants et fiches ───
export type Stats = { students: number; active: number; courses: number; enrollments: number; completed: number; exams: number; waiting: number; average: number | null; passed: number; sat: number; asked: number; issued: number };
/** Un étudiant : une personne inscrite à une formation, ou un compte étudiant. average et passed : la meilleure note de chaque étudiant à chaque examen. */
export const getStats = async (run: Q = q) => (await one<Stats>(
  `with best as (select a.enrollment_id, max(a.score) score, bool_or(a.passed) passed from quiz_attempts a join quizzes z on z.id = a.quiz_id where z.kind = 'exam' and a.status = 'graded' group by a.enrollment_id)
   select (select count(*) from users u where role = 'student' or exists (select 1 from enrollments where user_id = u.id))::int students,
    (select count(distinct e.user_id) from enrollments e where e.enrolled_at > now() - interval '30 days' or exists (select 1 from lesson_progress where enrollment_id = e.id and greatest(started_at, completed_at) > now() - interval '30 days')
      or exists (select 1 from resource_progress where enrollment_id = e.id and updated_at > now() - interval '30 days') or exists (select 1 from quiz_attempts where enrollment_id = e.id and started_at > now() - interval '30 days'))::int active,
    (select count(*) from courses where status = 'published')::int courses, (select count(*) from enrollments where status <> 'withdrawn')::int enrollments, (select count(*) from enrollments where status = 'completed')::int completed,
    (select count(*) from quiz_attempts a join quizzes z on z.id = a.quiz_id where z.kind = 'exam' and a.status <> 'in_progress')::int exams, (select count(*) from quiz_attempts where status = 'submitted')::int waiting,
    (select avg(score)::float from best) average, (select count(*) from best where passed)::int passed, (select count(*) from best)::int sat,
    (select count(*) from certificates where status in ('pending_founder','pending_president','approved','correction'))::int asked, (select count(*) from certificates where status = 'issued')::int issued`, [], run))!;

export const STUDENT_STATES = { inscrits: "Suivent une formation", termine: "Ont terminé une formation", aucun: "Sans formation", accord: "Accord parental manquant" } as const;
export type Student = { id: number; name: string; email: string; phone: string; city: string; country: string; active: boolean; verified: boolean; created_at: Date; birth: boolean; minor: boolean; consent: boolean; courses: number; completed: number; average: number | null; total: number };
const CONSENT = "exists (select 1 from guardian_consents where user_id = u.id and granted_at is not null and withdrawn_at is null)", MINOR = "coalesce(u.birth_date > current_date - interval '18 years', false)";
const STUDENT = `select u.id, u.name, u.email, u.phone, u.city, u.country, u.active, u.email_verified_at is not null verified, u.created_at, u.birth_date is not null birth, ${MINOR} minor, ${CONSENT} consent,
    (select count(*) from enrollments where user_id = u.id and status <> 'withdrawn')::int courses, (select count(*) from enrollments where user_id = u.id and status = 'completed')::int completed,
    (select avg(best)::float from (select max(a.score) best from quiz_attempts a join quizzes z on z.id = a.quiz_id join enrollments e on e.id = a.enrollment_id where e.user_id = u.id and z.kind = 'exam' and a.status = 'graded' group by a.enrollment_id) b) average, count(*) over ()::int total
  from users u where (u.role = 'student' or exists (select 1 from enrollments where user_id = u.id))`;
export const getStudents = ({ search = "", state = "", page = 1, size = 30 }, run: Q = q) => run<Student>(
  `${STUDENT} and ($1 = '' or concat_ws(' ', u.name, u.email, u.phone) ilike '%' || $1 || '%') and case $2 when 'inscrits' then exists (select 1 from enrollments where user_id = u.id and status = 'active') when 'termine' then exists (select 1 from enrollments where user_id = u.id and status = 'completed')
    when 'aucun' then not exists (select 1 from enrollments where user_id = u.id and status <> 'withdrawn') when 'accord' then ${MINOR} and not ${CONSENT} else true end order by u.id desc limit ${size} offset ${(page - 1) * size}`, [search.replace(/[\\%_]/g, "\\$&"), state]);
export const getStudent = (id: number, run: Q = q) => one<Student>(`${STUDENT} and u.id = $1`, [id], run);
/** Ce que l'étudiant a fait et ce que l'équipe a fait pour lui, dans les formations seulement. */
export const getHistory = (user: number, run: Q = q) => run<{ id: number; actor: string; action: string; created_at: Date; before: Record<string, unknown> | null; after: Record<string, unknown> | null }>(
  `select id, actor, action, created_at, before, after from audit_logs where (record_type = 'enrollment' and record_id in (select id::text from enrollments where user_id = $1)) or (record_type = 'certificate' and record_id in (select id::text from certificates where user_id = $1)) or (record_type = 'user' and record_id = $1::text and (action like 'Accord parental%' or action like 'Nom officiel%' or action = 'Date de naissance enregistrée')) order by id desc limit 100`, [user]);

// ─── Exports ───
export const EXPORT_MAX = 20_000;
const percent = (r: Result) => (r.status === "completed" ? 100 : r.required ? Math.floor((r.done / r.required) * 100) : 0);
const STATUS = { active: "En cours", completed: "Terminée", withdrawn: "Désinscrit" };
type Col = [label: string, width: number];
const RESULT_COLS: Col[] = [["Étudiant", 28], ["E-mail", 30], ["Formation", 40], ["Version", 10], ["Inscription", 14], ["État", 14], ["Progression (%)", 16], ["Meilleure note à l'examen (sur 100)", 34], ["Essais à l'examen", 18], ["Examen", 16], ["Formation terminée le", 22]];
const PAPER_COLS: Col[] = [["Étudiant", 28], ["E-mail", 30], ["Formation", 40], ["Épreuve", 30], ["Type", 16], ["Essai", 8], ["Commencée", 14], ["Rendue", 14], ["Note (sur 100)", 16], ["Seuil", 8], ["Résultat", 16]];
type Value = string | number | Date | null;
const rowOf = (r: Result): Value[] => [r.name, r.email, r.course, r.version, r.enrolled_at, STATUS[r.status], percent(r), r.best, r.attempts, !r.exam ? "Pas d'examen" : r.passed ? "Réussi" : r.waiting ? "À corriger" : r.attempts ? "Non réussi" : "Pas passé", r.completed_at];
type Scope = { course?: number | null; user?: number | null; search?: string; state?: string };
export async function exportResults(format: "csv" | "xlsx", scope: Scope, run: Q = q): Promise<{ body: Uint8Array; rows: number }> {
  const results = await getResults(scope.course ?? null, { ...scope, page: 1, size: EXPORT_MAX }, run), rows = results.map(rowOf);
  const day = (d: Date) => new Date(d).toISOString().slice(0, 10);
  if (format === "csv") return { rows: rows.length, body: new TextEncoder().encode(csvText([RESULT_COLS.map((c) => c[0]), ...rows.map((r) => r.map((v) => (v === null ? "" : v instanceof Date ? day(v) : typeof v === "number" ? String(v).replace(".", ",") : v)))])) };
  // Deuxième feuille : chaque copie de ces mêmes inscriptions.
  const papers = await run<{ name: string; email: string; course: string; title: string; kind: string; number: number; started_at: Date; submitted_at: Date | null; score: number | null; pass_score: number; status: string; passed: boolean | null }>(
    `select u.name, u.email, v.title course, z.title, z.kind, a.number, a.started_at, a.submitted_at, a.score::float score, z.pass_score, a.status, a.passed from quiz_attempts a join enrollments e on e.id = a.enrollment_id join users u on u.id = e.user_id join course_versions v on v.id = e.version_id join quizzes z on z.id = a.quiz_id
     where e.id = any($1::bigint[]) order by a.id desc limit ${EXPORT_MAX}`, [`{${results.map((r) => r.id).join()}}`]);
  const cell = (v: Value): XCell => (v === null || v === "" ? null : v instanceof Date ? { value: new Date(v), type: Date, format: "dd/mm/yyyy" } : typeof v === "number" ? { value: v, type: Number, format: Number.isInteger(v) ? "0" : "0.00" } : { value: v, type: String });
  const sheet = (name: string, cols: Col[], list: Value[][]): Sheet => ({ sheet: name, stickyRowsCount: 1, columns: cols.map((c) => ({ width: c[1] })), data: [cols.map((c) => ({ value: c[0], type: String, fontWeight: "bold" as const, backgroundColor: "#DFF3E8" })), ...list.map((r) => r.map(cell))] });
  return { rows: rows.length, body: await toBook([sheet("Résultats", RESULT_COLS, rows), sheet("Copies", PAPER_COLS, papers.map((p) => [p.name, p.email, p.course, p.title, p.kind === "exam" ? "Examen" : "Questionnaire", p.number, p.started_at, p.submitted_at, p.score, p.pass_score, p.status === "graded" ? (p.passed ? "Réussi" : "Non réussi") : p.status === "submitted" ? "À corriger" : "En cours"]))]) };
}
