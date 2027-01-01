import "server-only";
import { audit } from "@/lib/audit";
import { requestCertificate } from "@/lib/certificates";
import type { CourseStatus, Level, ResourceKind } from "@/lib/course-types";
import { one, q, type Q } from "@/lib/db";
import { UserError } from "@/lib/errors";
import type { Lang } from "@/lib/learn-text";
import type { reader } from "@/lib/form";
import { inCourse, notifyMember } from "@/lib/notify";
import type { User } from "@/lib/permissions";

type Form = ReturnType<typeof reader>;
type Me = Pick<User, "id" | "name" | "email">;

// ─── Bibliothèque ───
const FIRST_VIDEO = "(select r.video_id from resources r join lessons l on l.id = r.lesson_id join chapters h on h.id = l.chapter_id where r.version_id = v.id and r.video_id is not null order by h.position, l.position, r.position limit 1)";
export type CourseCard = {
  id: number; slug: string; status: CourseStatus; version_id: number; title: string; summary: string; level: Level; minutes: number; cover: string; video: string | null; certified: boolean; language: "fr" | "en"; category: string | null;
  chapters: number; required: number; done: number; enrolled: "active" | "completed" | null;
};
export const DURATIONS = { court: "Moins d'une heure", moyen: "Une à trois heures", long: "Plus de trois heures" } as const;
export const STATES = { commencee: "Commencées", terminee: "Terminées" } as const;
export type Filter = { search?: string; category?: string; level?: string; duration?: string; state?: string; certified?: boolean; language?: "fr" | "en"; /** Les formations de la personne, même retirées du site. */ mine?: boolean; page?: number; perPage?: number };
/** Une personne inscrite voit la version qu'elle suit ; les autres voient la dernière version publiée. Jamais de brouillon. */
export async function listCourses(user: number | null, f: Filter = {}, run: Q = q): Promise<{ items: CourseCard[]; total: number }> {
  const size = f.perPage ?? 12, rows = await run<CourseCard & { total: number }>(
    `select c.id, c.slug, c.status, v.id version_id, v.title, v.summary, v.level, v.minutes, v.cover, ${FIRST_VIDEO} video, v.certified, v.language, k.name category, e.status enrolled,
      (select count(*) from chapters where version_id = v.id)::int chapters, ((select count(*) from lessons where version_id = v.id and required) + (select count(*) from quizzes where version_id = v.id and required))::int required,
      ((select count(*) from lesson_progress p join lessons l on l.id = p.lesson_id where p.enrollment_id = e.id and l.required and p.completed_at is not null) + (select count(*) from quizzes z where z.version_id = v.id and z.required and quiz_passed(e.id, z.id)))::int done, count(*) over ()::int total
     from courses c left join enrollments e on e.course_id = c.id and e.user_id = $1::bigint and e.status <> 'withdrawn'
     join course_versions v on v.id = coalesce(e.version_id, (select id from course_versions where course_id = c.id and status = 'published' order by number desc limit 1)) left join course_categories k on k.id = c.category_id
     where (case when $2::boolean then e.id is not null else c.status = 'published' end) and ($3 = '' or concat_ws(' ', v.title, v.summary) ilike '%' || $3 || '%') and ($4 = '' or c.category_id::text = $4) and ($5 = '' or v.level = $5)
      and ($6 = '' or case $6 when 'court' then v.minutes < 60 when 'moyen' then v.minutes between 60 and 180 else v.minutes > 180 end) and ($7 = '' or e.status = case $7 when 'terminee' then 'completed' else 'active' end) and (not $8::boolean or v.certified) and ($9 = '' or v.language = $9)
     order by ${f.mine ? "e.enrolled_at" : "v.published_at"} desc, c.id desc limit ${size} offset ${((f.page ?? 1) - 1) * size}`,
    [user, f.mine ?? false, (f.search ?? "").replace(/[\\%_]/g, "\\$&"), f.category ?? "", f.level ?? "", f.duration ?? "", f.state ?? "", f.certified ?? false, f.language ?? ""]);
  return { items: rows, total: rows[0]?.total ?? 0 };
}
export const publicCategories = () => q<{ id: number; name: string }>("select k.id, k.name from course_categories k where exists (select 1 from courses where category_id = k.id and status = 'published') order by k.name");

// ─── Une formation, vue par une personne ───
export type Detail = CourseCard & { description: string; objectives: string; sequential: boolean; enrollment: number | null; completed_at: Date | null; allowed: boolean };
/** Rien si la formation n'est pas en ligne, sauf pour une personne déjà inscrite. */
export const findCourse = (slug: string, user: number | null) => one<Detail>(
  `select c.id, c.slug, c.status, v.id version_id, v.title, v.summary, v.description, v.objectives, v.level, v.minutes, v.cover, ${FIRST_VIDEO} video, v.certified, v.language, v.sequential, k.name category,
    e.id enrollment, e.status enrolled, e.completed_at, coalesce(may_study(e.id), false) allowed,
    (select count(*) from chapters where version_id = v.id)::int chapters, ((select count(*) from lessons where version_id = v.id and required) + (select count(*) from quizzes where version_id = v.id and required))::int required,
    ((select count(*) from lesson_progress p join lessons l on l.id = p.lesson_id where p.enrollment_id = e.id and l.required and p.completed_at is not null) + (select count(*) from quizzes z where z.version_id = v.id and z.required and quiz_passed(e.id, z.id)))::int done
   from courses c left join enrollments e on e.course_id = c.id and e.user_id = $2::bigint and e.status <> 'withdrawn'
   join course_versions v on v.id = coalesce(e.version_id, (select id from course_versions where course_id = c.id and status = 'published' order by number desc limit 1)) left join course_categories k on k.id = c.category_id
   where c.slug = $1 and (c.status = 'published' or e.id is not null)`, [slug, user]);

export type LessonState = "locked" | "new" | "started" | "done";
export type OutlineLesson = { id: number; chapter_id: number; title: string; required: boolean; state: LessonState; kinds: ResourceKind[]; seconds: number };
export type OutlineQuiz = { id: number; chapter_id: number | null; title: string; required: boolean; state: LessonState; questions: number };
/** « exam » : l'examen final, montré comme un dernier chapitre. */
export type OutlineChapter = { exam?: true; id: number; title: string; summary: string; open: boolean; lessons: OutlineLesson[]; quizzes: OutlineQuiz[] };
/** Le plan, sans le contenu des leçons. L'ouverture d'un chapitre est décidée par la base. */
export async function getOutline(version: number, enrollment: number | null, run: Q = q): Promise<OutlineChapter[]> {
  const chapters = await run<Omit<OutlineChapter, "lessons" | "quizzes">>("select id, title, summary, $2::bigint is not null and chapter_open($2::bigint, id) open from chapters where version_id = $1 order by position", [version, enrollment]);
  const lessons = await run<Omit<OutlineLesson, "state"> & { started: boolean; done: boolean }>(
    `select l.id, l.chapter_id, l.title, l.required, p.lesson_id is not null started, p.completed_at is not null done, array(select r.kind from resources r where r.lesson_id = l.id order by r.position) kinds,
      (select coalesce(sum(r.seconds), 0) from resources r where r.lesson_id = l.id)::int seconds from lessons l left join lesson_progress p on p.lesson_id = l.id and p.enrollment_id = $2::bigint where l.version_id = $1 order by l.position`, [version, enrollment]);
  const quizzes = await run<Omit<OutlineQuiz, "state"> & { started: boolean; done: boolean }>("select z.id, z.chapter_id, z.title, z.required, z.question_count questions, exists (select 1 from quiz_attempts where quiz_id = z.id and enrollment_id = $2::bigint) started, quiz_passed($2::bigint, z.id) done from quizzes z where z.version_id = $1 order by z.id", [version, enrollment]), exam = quizzes.find((z) => z.chapter_id === null);
  const mark = (open: boolean, done: boolean, started: boolean): LessonState => (!open ? "locked" : done ? "done" : started ? "started" : "new");
  if (exam) chapters.push({ exam: true, id: 0, title: exam.title, summary: "", open: Boolean(enrollment && (await one<{ open: boolean }>("select lessons_done($1) open", [enrollment], run))!.open) });
  return chapters.map((c) => ({ ...c, quizzes: quizzes.filter((z) => (c.exam ? z === exam : z.chapter_id === c.id)).map(({ started, done, ...z }) => ({ ...z, state: mark(c.open, done, started) })), lessons: lessons.filter((l) => l.chapter_id === c.id).map(({ started, done, ...l }) => ({ ...l, state: mark(c.open, done, started) })) }));
}
/** Leçons et questionnaires, dans l'ordre du parcours. path : la fin de l'adresse, après celle de la formation. */
export type Step = { path: string; title: string; required: boolean; state: LessonState; quiz: boolean; exam?: true };
export const stepsOf = (c: OutlineChapter): Step[] => [...c.lessons.map((l) => ({ path: `/${l.id}`, title: l.title, required: l.required, state: l.state, quiz: false })), ...c.quizzes.map((z) => ({ path: `/questionnaire/${z.id}`, title: z.title, required: z.required, state: z.state, quiz: true, exam: c.exam }))];
/** L'étape à ouvrir : celle qui est commencée, sinon la première qui reste, sinon la première. */
export function nextStep(outline: OutlineChapter[]): Step | undefined {
  const open = outline.flatMap(stepsOf).filter((s) => s.state !== "locked");
  return open.find((s) => s.state === "started") ?? open.find((s) => s.state === "new" && s.required) ?? open.find((s) => s.state === "new") ?? open[0];
}
export type Item = { id: number; kind: ResourceKind; title: string; required: boolean; video_id: string | null; body: string; transcript: string; seconds: number | null; complete_percent: number; percent: number; position: number; done: boolean; pages: number | null; required_pages: number[] | null; seen_pages: number[]; poster: string | null };
/** À n'appeler qu'après avoir vérifié que le chapitre est ouvert. */
export const lessonItems = (lesson: number, enrollment: number) => q<Item>(
  `select r.id, r.kind, r.title, r.required, r.video_id, r.body, r.transcript, r.seconds, r.complete_percent, coalesce(p.percent, 0) percent, coalesce(p.position, 0) "position", p.completed_at is not null done, r.pages, r.required_pages, coalesce(p.seen_pages, '{}') seen_pages, m.poster
   from resources r left join media_objects m on m.id = r.media_id left join resource_progress p on p.resource_id = r.id and p.enrollment_id = $2 where r.lesson_id = $1 order by r.position`, [lesson, enrollment]);

// ─── Inscription ───
export async function enroll(run: Q, user: Me, slug: string) {
  const c = await one<{ id: number; version: number | null }>("select c.id, (select id from course_versions where course_id = c.id and status = 'published' order by number desc limit 1) version from courses c where c.slug = $1 and c.status = 'published'", [slug], run);
  if (!c?.version) throw new UserError("Cette formation n'est pas ouverte aux inscriptions.");
  if (!(await one("select 1 where may_learn($1)", [user.id], run))) throw new UserError("Terminez d'abord les étapes demandées. Rechargez la page.");
  // Un double clic ne crée qu'une inscription.
  const row = await one<{ id: number }>("insert into enrollments (user_id, course_id, version_id) values ($1, $2, $3) on conflict (user_id, course_id) where status <> 'withdrawn' do nothing returning id", [user.id, c.id, c.version], run);
  if (row) await audit(run, user, "Inscription à une formation", "enrollment", row.id, null, { formation: slug });
}

// ─── Avancement ───
type Place = { enrollment: number; version: number; lesson: number; seconds: number | null; complete_percent: number; pages: number | null; required_pages: number[] | null };
const PLACE = "select e.id enrollment, r.version_id version, r.lesson_id lesson, r.seconds, r.complete_percent, r.pages, r.required_pages from resources r join enrollments e on e.version_id = r.version_id and e.user_id = $1 and e.status <> 'withdrawn' where r.id = $2 and r.kind = any($3::text[])";
async function place(run: Q, user: Me, resource: number, ...kinds: ResourceKind[]): Promise<Place> {
  const p = await one<Place>(PLACE, [user.id, resource, `{${kinds.join()}}`], run);
  if (!p) throw new UserError("Vous n'êtes pas inscrit à cette formation.");
  return p;
}
export type Progress = { percent: number; done: boolean; lesson: boolean; course: boolean };

/** La leçon passe à « en cours ». La base refuse un chapitre verrouillé. */
export async function startLesson(run: Q, user: Me, lesson: number) {
  const e = await one<{ id: number; version: number }>("select e.id, l.version_id version from lessons l join enrollments e on e.version_id = l.version_id and e.user_id = $1 and e.status <> 'withdrawn' where l.id = $2", [user.id, lesson], run);
  if (!e) throw new UserError("Vous n'êtes pas inscrit à cette formation.");
  await run("insert into lesson_progress (enrollment_id, version_id, lesson_id) values ($1, $2, $3) on conflict do nothing", [e.id, e.version, lesson]);
  return e;
}
/** Leçon terminée quand tout l'obligatoire est vu, puis formation terminée quand tout l'est. */
async function closeLesson(run: Q, user: Me, enrollment: number, lesson: number, asked = false): Promise<Pick<Progress, "lesson" | "course">> {
  const left = (await one<{ required: number; missing: number }>("select count(*)::int required, count(*) filter (where p.completed_at is null)::int missing from resources r left join resource_progress p on p.resource_id = r.id and p.enrollment_id = $1 where r.lesson_id = $2 and r.required", [enrollment, lesson], run))!;
  // Une leçon sans rien d'obligatoire se termine seulement à la demande de l'étudiant.
  if (left.missing || (!left.required && !asked)) return { lesson: false, course: false };
  await run("update lesson_progress set completed_at = now() where enrollment_id = $1 and lesson_id = $2 and completed_at is null", [enrollment, lesson]);
  return { lesson: true, course: await closeCourse(run, user, enrollment) };
}
/** La base vérifie que toutes les leçons et tous les questionnaires obligatoires sont faits. */
export async function closeCourse(run: Q, user: Me, enrollment: number): Promise<boolean> {
  const ended = await one<{ title: string; slug: string; language: Lang }>("update enrollments e set status = 'completed' from course_versions v join courses c on c.id = v.course_id where e.id = $1 and v.id = e.version_id and e.status = 'active' and course_done(e.id) returning v.title, c.slug, v.language", [enrollment], run);
  if (ended) {
    await audit(run, user, "Formation terminée", "enrollment", enrollment, null, { formation: ended.slug });
    await notifyMember(run, user, inCourse(ended.language, (say) => ({ title: say("Formation terminée", "Course completed"), body: say(`Vous avez terminé « ${ended.title} ». Bravo !`, `You have completed “${ended.title}”. Well done!`), link: `/formations/${ended.slug}` })));
    await requestCertificate(run, user, enrollment); // rien si la formation ne donne pas de certificat
  }
  return Boolean(ended);
}
export async function finishLesson(run: Q, user: Me, lesson: number) {
  const e = await startLesson(run, user, lesson), r = await closeLesson(run, user, e.id, lesson, true);
  if (!r.lesson) throw new UserError("Il reste une partie obligatoire dans cette leçon.");
  return r;
}
export async function finishText(run: Q, user: Me, resource: number): Promise<Progress> {
  const p = await place(run, user, resource, "text");
  await startLesson(run, user, p.lesson);
  await run("insert into resource_progress (enrollment_id, version_id, resource_id) values ($1, $2, $3) on conflict do nothing", [p.enrollment, p.version, resource]);
  await run("update resource_progress set percent = 100, completed_at = now() where enrollment_id = $1 and resource_id = $2 and completed_at is null", [p.enrollment, resource]);
  return { percent: 100, done: true, ...(await closeLesson(run, user, p.enrollment, p.lesson)) };
}
/**
 * Le navigateur annonce le temps de lecture et la position. Le serveur ne garde jamais plus que le temps réellement écoulé,
 * et une avance rapide ne compte pas : au plus deux secondes de vidéo par seconde passée.
 */
export async function watch(run: Q, user: Me, resource: number, seconds: number, position: number): Promise<Progress> {
  const p = await place(run, user, resource, "youtube", "mp4"), key = [p.enrollment, resource] as const;
  await startLesson(run, user, p.lesson);
  await run("insert into resource_progress (enrollment_id, version_id, resource_id) values ($1, $2, $3) on conflict do nothing", [p.enrollment, p.version, resource]);
  const spent = "seconds_spent + greatest(0, least($3::int, floor(extract(epoch from clock_timestamp() - updated_at))::int, floor(extract(epoch from clock_timestamp() - started_at))::int - seconds_spent))";
  const now = (await one<{ percent: number; done: boolean }>(
    `update resource_progress set seconds_spent = ${spent}, position = least($4::int, $5::int), percent = greatest(percent, least(100, floor(least($4::int, $5::int, 2 * (${spent})) * 100.0 / $5::int)::int))
     where enrollment_id = $1 and resource_id = $2 returning percent, completed_at is not null done`, [...key, Math.max(0, Math.trunc(seconds)), Math.max(0, Math.trunc(position)), p.seconds!], run))!;
  if (!now.done && now.percent >= p.complete_percent)
    now.done = Boolean(await one("update resource_progress set completed_at = now() where enrollment_id = $1 and resource_id = $2 and seconds_spent * 2 >= $3::int * $4::int / 100.0 returning 1", [...key, p.seconds!, p.complete_percent], run));
  return { ...now, ...(now.done ? await closeLesson(run, user, p.enrollment, p.lesson) : { lesson: false, course: false }) };
}
/**
 * Pages d'un PDF restées à l'écran. Le serveur n'accepte pas plus d'une nouvelle page toutes les deux secondes :
 * ouvrir le document ou le faire défiler d'un coup ne suffit pas.
 */
export async function readDocument(run: Q, user: Me, resource: number, seconds: number, page: number, pages: number[]): Promise<Progress & { seen: number[] }> {
  const p = await place(run, user, resource, "pdf"), key = [p.enrollment, resource] as const, total = p.pages!;
  await startLesson(run, user, p.lesson);
  await run("insert into resource_progress (enrollment_id, version_id, resource_id) values ($1, $2, $3) on conflict do nothing", [p.enrollment, p.version, resource]);
  const old = (await one<{ seen: number[]; elapsed: number; done: boolean }>("select seen_pages seen, extract(epoch from clock_timestamp() - updated_at)::float8 elapsed, completed_at is not null done from resource_progress where enrollment_id = $1 and resource_id = $2 for update", [...key], run))!;
  const fresh = [...new Set(pages)].filter((n) => Number.isInteger(n) && n >= 1 && n <= total && !old.seen.includes(n)).slice(0, Math.floor(old.elapsed / 2)), seen = [...old.seen, ...fresh].sort((a, b) => a - b);
  const needed = p.required_pages ?? Array.from({ length: total }, (_, i) => i + 1), left = needed.filter((n) => !seen.includes(n)).length, percent = Math.floor(((needed.length - left) / needed.length) * 100), done = old.done || !left;
  await run(`update resource_progress set seconds_spent = seconds_spent + least($3::int, $4::int), position = $5, percent = greatest(percent, $6::int), seen_pages = $7::int[], completed_at = case when $8::boolean then coalesce(completed_at, now()) end where enrollment_id = $1 and resource_id = $2`,
    [...key, Math.max(0, Math.trunc(seconds)), Math.max(0, Math.floor(old.elapsed)), Math.min(total, Math.max(1, Math.trunc(page))), percent, `{${seen.join()}}`, done]);
  return { percent, seen, done, ...(done ? await closeLesson(run, user, p.enrollment, p.lesson) : { lesson: false, course: false }) };
}

// ─── Droit de suivre une formation : date de naissance et accord parental ───
export type Learner = { ready: boolean; birth: string | null; minor: boolean; young: boolean; consent: "granted" | "pending" | null; guardian: string | null };
export const getLearner = async (user: number, run: Q = q) => (await one<Learner>(
  `select may_learn(u.id) ready, u.birth_date birth, coalesce(u.birth_date > current_date - interval '18 years', false) minor, coalesce(u.birth_date > current_date - interval '10 years', false) young, case when g.granted_at is not null then 'granted' when g.id is not null then 'pending' end consent, g.email guardian
   from users u left join lateral (select id, email, granted_at from guardian_consents where user_id = u.id and withdrawn_at is null and (granted_at is not null or expires_at > now()) order by granted_at nulls last, id desc limit 1) g on true where u.id = $1`, [user], run))!;
/** La base a la même règle : may_learn(). */
export const MIN_AGE = 10;
export function readBirth(f: Form): string {
  const v = f.raw("birth_date"), today = new Date().toISOString().slice(0, 10);
  if (!/^\d{4}-\d\d-\d\d$/.test(v) || Number.isNaN(Date.parse(v)) || new Date(v).toISOString().slice(0, 10) !== v || v < "1900-01-02" || v > today) throw new UserError("Date de naissance : indiquez une date valide.");
  if (v > `${Number(today.slice(0, 4)) - MIN_AGE}${today.slice(4)}`) throw new UserError("Les formations sont ouvertes à partir de 10 ans.");
  return v;
}
/** Une seule fois : ensuite, seule l'équipe corrige, pour qu'un mineur ne se déclare pas majeur. */
export async function setBirth(run: Q, user: Me, birth: string) {
  if (!(await one("update users set birth_date = $2 where id = $1 and birth_date is null returning id", [user.id, birth], run))) throw new UserError("Votre date de naissance est déjà enregistrée. Pour la corriger, contactez notre équipe.");
  await audit(run, user, "Date de naissance enregistrée", "user", user.id);
}
export const RELATIONS = { parent: "Son père ou sa mère", guardian: "Son tuteur légal" } as const;
/** Le texte accepté par le parent est gardé tel qu'il l'a lu, dans sa langue. */
export const consentText = (student: string, lang: Lang = "fr") => lang === "en" ? `I authorise ${student} to take the online courses of Children's Fruit. Children's Fruit records their name, e-mail address, date of birth, progress and results, and keeps them with no time limit. I can withdraw my consent at any time with the same link.` : `J'autorise ${student} à suivre les formations en ligne de Children's Fruit. Children's Fruit enregistre son nom, son adresse e-mail, sa date de naissance, sa progression et ses résultats, et les garde sans limite de durée. Je peux retirer mon accord à tout moment avec le même lien.`;
export const CONSENT_DAYS = 14;
/** hash : empreinte du lien secret. Une nouvelle demande annule la précédente. */
export async function askConsent(run: Q, user: Me, hash: string, f: Form, lang: Lang = "fr"): Promise<{ id: number; email: string }> {
  const me = await getLearner(user.id, run), email = f.email();
  if (!me.minor) throw new UserError("Vous n'avez pas besoin d'un accord parental.");
  if (me.consent === "granted") throw new UserError("L'accord est déjà donné. Rechargez la page.");
  if (!(await one("select 1 from users where id = $1 and email_verified_at is not null", [user.id], run))) throw new UserError("Confirmez d'abord votre adresse e-mail.");
  if (email === user.email) throw new UserError("Écrivez l'adresse de votre parent ou tuteur, pas la vôtre.");
  await run("update guardian_consents set withdrawn_at = now() where user_id = $1 and granted_at is null and withdrawn_at is null", [user.id]);
  const row = (await one<{ id: number }>("insert into guardian_consents (user_id, guardian_name, relation, email, phone, statement, token_hash, expires_at) values ($1, $2, $3, $4, $5, $6, $7, now() + $8::int * interval '1 day') returning id",
    [user.id, f.text("guardian_name", "Nom du parent ou tuteur", { max: 120, required: true }), f.pick("relation", "Lien", Object.keys(RELATIONS)), email, f.text("phone", "Téléphone", { max: 30 }), consentText(user.name, lang), hash, CONSENT_DAYS], run))!;
  await audit(run, user, "Accord parental demandé", "user", user.id);
  return { id: row.id, email };
}
export type Consent = { id: number; user_id: number; student: string; student_email: string; guardian_name: string; statement: string; granted_at: Date | null; withdrawn_at: Date | null; expired: boolean };
export const findConsent = (hash: string, run: Q = q) => one<Consent>("select g.id, g.user_id, u.name student, u.email student_email, g.guardian_name, g.statement, g.granted_at, g.withdrawn_at, g.expires_at < now() expired from guardian_consents g join users u on u.id = g.user_id where g.token_hash = $1", [hash], run);
/** Le lien secret reçu par le parent permet d'accepter, de refuser, puis de retirer l'accord. */
export async function answerConsent(run: Q, hash: string, yes: boolean) {
  const c = await findConsent(hash, run);
  if (!c || c.withdrawn_at || (!c.granted_at && c.expired) || (yes && c.granted_at)) throw new UserError("Ce lien n'est plus valable. Rechargez la page.");
  await run(`update guardian_consents set ${yes ? "granted_at" : "withdrawn_at"} = now() where id = $1`, [c.id]);
  const what = yes ? "Accord parental donné" : c.granted_at ? "Accord parental retiré" : "Accord parental refusé";
  await audit(run, { id: c.user_id, name: `Parent ou tuteur de ${c.student}` }, what, "user", c.user_id);
  await notifyMember(run, { id: c.user_id, email: c.student_email }, (say) => ({ title: say(what, yes ? "Parental consent given" : c.granted_at ? "Parental consent withdrawn" : "Parental consent refused"), body: yes ? say("Vous pouvez maintenant vous inscrire aux formations.", "You can now enrol in courses.") : say("Vos formations sont fermées tant qu'un parent ou tuteur n'a pas donné son accord.", "Your courses are closed until a parent or guardian gives consent."), link: "/espace/formations" }));
}
