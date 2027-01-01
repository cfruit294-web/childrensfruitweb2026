import "server-only";
import { audit } from "@/lib/audit";
import { LEVELS, minutesOf, readPages, type Chapter, type Course, type Lesson, type Level, type Resource, type Version } from "@/lib/course-types";
import { one, q, type Q } from "@/lib/db";
import { UserError } from "@/lib/errors";
import type { reader } from "@/lib/form";
import type { User } from "@/lib/permissions";
import type { Quiz } from "@/lib/quiz-types";
import { getQuizzes, missingQuestions } from "@/lib/quizzes";
import { slugify, youtubeId } from "@/lib/video";
import { findVideo } from "@/lib/youtube";

type Form = ReturnType<typeof reader>;
const VERSION = "v.id, v.course_id, v.number, v.status, v.title, v.summary, v.description, v.objectives, v.level, v.minutes, v.cover, v.certified, v.sequential, v.language, v.published_at, v.xmin::text rev";
const CHANGED = "Cet élément a changé entre-temps. Rechargez la page pour voir la dernière version.";

// ─── Lecture ───
export const getCourse = (id: number) => one<Course>("select id, slug, category_id, status, created_at from courses where id = $1", [id]);
/** De la plus récente à la plus ancienne. */
export const getVersions = (course: number, run: Q = q) => run<Version>(`select ${VERSION} from course_versions v where v.course_id = $1 order by v.number desc`, [course]);
export async function getTree(version: number, run: Q = q): Promise<Chapter[]> {
  const chapters = await run<Chapter>("select id, title, summary, position, xmin::text rev from chapters where version_id = $1 order by position", [version]);
  const lessons = await run<Lesson>("select id, chapter_id, title, summary, position, required, xmin::text rev from lessons where version_id = $1 order by position", [version]);
  const resources = await run<Resource>("select r.id, r.lesson_id, r.kind, r.title, r.position, r.required, r.video_id, r.body, r.transcript, r.seconds, r.pages, r.complete_percent, r.xmin::text rev, r.media_id, r.required_pages, m.name file_name, m.size, m.poster from resources r left join media_objects m on m.id = r.media_id where r.version_id = $1 order by r.position", [version]);
  return chapters.map((c) => ({ ...c, lessons: lessons.filter((l) => l.chapter_id === c.id).map((l) => ({ ...l, resources: resources.filter((r) => r.lesson_id === l.id) })) }));
}
/** Sans couverture choisie : la miniature de la première vidéo. */
export const coverOf = (cover: string, video: string | null | undefined) => cover || (video ? `https://i.ytimg.com/vi/${video}/hqdefault.jpg` : "");

// ─── Écriture ───
export type Draft = { id: number; course_id: number; number: number; title: string; language: "fr" | "en" };
/** Une seule personne à la fois modifie un brouillon. */
export async function lockDraft(run: Q, version: number): Promise<Draft> {
  const v = await one<Draft & { status: string }>("select id, course_id, number, title, language, status from course_versions where id = $1 for update", [version], run);
  if (!v) throw new UserError("Cette version est introuvable.");
  if (v.status !== "draft") throw new UserError("Cette version est publiée : elle ne change plus. Créez une nouvelle version.");
  return v;
}
export async function draftOf(run: Q, table: "chapters" | "lessons" | "resources" | "quizzes", id: number): Promise<Draft> {
  const row = await one<{ version_id: number }>(`select version_id from ${table} where id = $1`, [id], run);
  if (!row) throw new UserError("Cet élément est introuvable. Rechargez la page.");
  return lockDraft(run, row.version_id);
}
const lockCourse = async (run: Q, id: number) => {
  const c = await one<Course>("select id, slug, category_id, status, created_at from courses where id = $1 for update", [id], run);
  if (!c) throw new UserError("Cette formation est introuvable.");
  return c;
};
export const log = (run: Q, user: User, course: number, action: string, after: object | null = null, before: object | null = null) => audit(run, user, `Formation : ${action}`, "course", course, before, after);

async function insertCourse(run: Q, user: User, title: string, category: number | null): Promise<number> {
  const base = slugify(title) || "formation";
  for (let i = 1; i < 200; i++) {
    const row = await one<{ id: number }>("insert into courses (slug, category_id, created_by) values ($1, $2, $3) on conflict (slug) do nothing returning id", [i === 1 ? base : `${base}-${i}`, category, user.id], run);
    if (row) return row.id;
  }
  throw new UserError("Changez le titre : trop de formations portent déjà ce nom.");
}
export async function createCourse(run: Q, user: User, f: Form): Promise<number> {
  const title = f.text("title", "Titre", { max: 150, required: true }), id = await insertCourse(run, user, title, f.optionalId("category_id"));
  await run("insert into course_versions (course_id, number, title, created_by) values ($1, 1, $2, $3)", [id, title, user.id]);
  await log(run, user, id, "créée", { title });
  return id;
}
async function readCover(run: Q, version: number, f: Form): Promise<string> {
  const video = f.raw("cover_video");
  if (video) {
    if (await one("select 1 from resources where version_id = $1 and video_id = $2", [version, video], run)) return `https://i.ytimg.com/vi/${video}/hqdefault.jpg`;
    throw new UserError("Cette vidéo n'est plus dans la formation. Choisissez une autre couverture.");
  }
  const v = f.raw("cover"), id = /^\/media\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/.exec(v)?.[1];
  if (!v || f.checked("no_cover")) return "";
  if (id && (await one("select 1 from files where id = $1::uuid and kind = 'media'", [id], run))) return v;
  throw new UserError("Choisissez de nouveau la photo de couverture.");
}
export async function saveVersion(run: Q, user: User, version: number, rev: string, f: Form) {
  const v = await lockDraft(run, version), minutes = f.raw("minutes");
  if (minutes && !/^\d{1,5}$/.test(minutes)) throw new UserError("Durée : écrivez un nombre de minutes.");
  const title = f.text("title", "Titre", { max: 150, required: true });
  const saved = await one(
    `update course_versions set title = $3, summary = $4, description = $5, objectives = $6, level = $7, minutes = $8, cover = $9, certified = $10, sequential = $11, language = $12 where id = $1 and xmin::text = $2 returning id`,
    [version, rev, title, f.text("summary", "Résumé", { max: 300 }), f.text("description", "Présentation", { max: 20_000 }), f.text("objectives", "Objectifs", { max: 2000 }), f.pick("level", "Niveau", Object.keys(LEVELS) as Level[]), Number(minutes || 0), await readCover(run, version, f), f.checked("certified"), f.checked("sequential"), f.raw("language") === "en" ? "en" : "fr"], run);
  if (!saved) throw new UserError(CHANGED);
  await run("update courses set category_id = $2 where id = $1", [v.course_id, f.optionalId("category_id")]);
  await log(run, user, v.course_id, "présentation modifiée", { title });
}

export async function addChapter(run: Q, user: User, version: number, f: Form) {
  const v = await lockDraft(run, version), title = f.text("title", "Titre du chapitre", { max: 150, required: true });
  await run("insert into chapters (version_id, title, summary, position) select $1::bigint, $2, $3, coalesce(max(position), 0) + 1 from chapters where version_id = $1::bigint", [version, title, f.text("summary", "Résumé", { max: 300 })]);
  await log(run, user, v.course_id, "chapitre ajouté", { title });
}
export async function saveChapter(run: Q, user: User, id: number, rev: string, f: Form) {
  const v = await draftOf(run, "chapters", id), title = f.text("title", "Titre du chapitre", { max: 150, required: true });
  if (!(await one("update chapters set title = $3, summary = $4 where id = $1 and xmin::text = $2 returning id", [id, rev, title, f.text("summary", "Résumé", { max: 300 })], run))) throw new UserError(CHANGED);
  await log(run, user, v.course_id, "chapitre modifié", { title });
}
export async function addLesson(run: Q, user: User, chapter: number, f: Form): Promise<{ course: number; lesson: number }> {
  const v = await draftOf(run, "chapters", chapter), title = f.text("title", "Titre de la leçon", { max: 150, required: true });
  const row = await one<{ id: number }>("insert into lessons (version_id, chapter_id, title, position) select $1, $2::bigint, $3, coalesce(max(position), 0) + 1 from lessons where chapter_id = $2::bigint returning id", [v.id, chapter, title], run);
  await log(run, user, v.course_id, "leçon ajoutée", { title });
  return { course: v.course_id, lesson: row!.id };
}
export async function saveLesson(run: Q, user: User, id: number, rev: string, f: Form) {
  const v = await draftOf(run, "lessons", id), title = f.text("title", "Titre de la leçon", { max: 150, required: true }), chapter = f.id("chapter_id", "Chapitre");
  if (!(await one("select 1 from chapters where id = $1 and version_id = $2", [chapter, v.id], run))) throw new UserError("Chapitre : choisissez une option de la liste.");
  const saved = await one(
    `update lessons set title = $3, summary = $4, required = $5, chapter_id = $6::bigint, position = case when chapter_id = $6::bigint then position else (select coalesce(max(o.position), 0) + 1 from lessons o where o.chapter_id = $6::bigint) end
     where id = $1 and xmin::text = $2 returning id`, [id, rev, title, f.text("summary", "Résumé", { max: 500 }), f.checked("required"), chapter], run);
  if (!saved) throw new UserError(CHANGED);
  await log(run, user, v.course_id, "leçon modifiée", { title });
}

/** Lit la vidéo chez YouTube : une vidéo privée, en direct ou interdite d'affichage ne peut pas servir à une leçon. */
export async function readYoutube(link: string) {
  const id = youtubeId(link);
  if (!id) throw new UserError("Collez le lien d'une vidéo YouTube, par exemple https://youtu.be/…");
  const v = await findVideo(id).catch((e: Error) => { console.error("[youtube]", e.message); throw new UserError("YouTube ne répond pas. Réessayez dans quelques minutes."); });
  if (!v) throw new UserError("Cette vidéo est introuvable ou privée. Sur YouTube, choisissez « Publique » ou « Non répertoriée ».");
  if (!v.embeddable) throw new UserError("Le propriétaire de cette vidéo interdit de l'afficher sur un autre site.");
  if (!v.seconds || v.live !== "none") throw new UserError("Un direct ne peut pas servir de leçon. Attendez la fin, puis ajoutez son enregistrement.");
  return v;
}
type YoutubeVideo = Awaited<ReturnType<typeof readYoutube>>;
const percent = (f: Form) => {
  const n = Number(f.raw("complete_percent") || 90);
  if (!Number.isInteger(n) || n < 1 || n > 100) throw new UserError("Part à regarder : écrivez un nombre entre 1 et 100.");
  return n;
};
const NEXT = "select $1, $2::bigint, coalesce(max(position), 0) + 1";
export async function addYoutube(run: Q, user: User, lesson: number, video: YoutubeVideo, f: Form) {
  const v = await draftOf(run, "lessons", lesson), title = f.text("title", "Titre", { max: 150 }) || video.title.slice(0, 150);
  await run(`insert into resources (version_id, lesson_id, position, kind, title, video_id, seconds, required) ${NEXT}, 'youtube', $3, $4, $5, $6 from resources where lesson_id = $2::bigint`, [v.id, lesson, title, video.id, video.seconds, f.checked("required")]);
  await log(run, user, v.course_id, "vidéo ajoutée", { title, video: video.id });
}
export async function addText(run: Q, user: User, lesson: number, f: Form) {
  const v = await draftOf(run, "lessons", lesson), title = f.text("title", "Titre", { max: 150, required: true });
  await run(`insert into resources (version_id, lesson_id, position, kind, title, body, required) ${NEXT}, 'text', $3, $4, $5 from resources where lesson_id = $2::bigint`, [v.id, lesson, title, f.text("body", "Texte", { max: 60_000, required: true }), f.checked("required")]);
  await log(run, user, v.course_id, "texte ajouté", { title });
}
/** video : la nouvelle vidéo, si le lien a changé. */
export async function saveResource(run: Q, user: User, id: number, rev: string, video: YoutubeVideo | null, f: Form) {
  const v = await draftOf(run, "resources", id), r = await one<{ kind: string; pages: number | null }>("select kind, pages from resources where id = $1", [id], run), title = f.text("title", "Titre", { max: 150, required: true });
  const saved = r!.kind === "pdf" ? await savePdf(run, id, rev, title, r!.pages!, f)
    : r!.kind === "text"
    ? await one("update resources set title = $3, required = $4, body = $5 where id = $1 and xmin::text = $2 returning id", [id, rev, title, f.checked("required"), f.text("body", "Texte", { max: 60_000, required: true })], run)
    : await one("update resources set title = $3, required = $4, complete_percent = $5, transcript = $6, video_id = coalesce($7, video_id), seconds = coalesce($8, seconds) where id = $1 and xmin::text = $2 returning id", [id, rev, title, f.checked("required"), percent(f), f.text("transcript", "Transcription", { max: 100_000 }), video?.id ?? null, video?.seconds ?? null], run);
  if (!saved) throw new UserError(CHANGED);
  await log(run, user, v.course_id, "ressource modifiée", { title });
}
async function savePdf(run: Q, id: number, rev: string, title: string, pages: number, f: Form) {
  const list = readPages(f.text("required_pages", "Pages à lire", { max: 500 }), pages);
  if (!list) throw new UserError(`Pages à lire : écrivez par exemple « 1-3, 7 ». Ce document a ${pages} page${pages > 1 ? "s" : ""}.`);
  return one("update resources set title = $3, required = $4, required_pages = $5::int[] where id = $1 and xmin::text = $2 returning id", [id, rev, title, f.checked("required"), list.length ? `{${list.join()}}` : null], run);
}
export const videoOf = async (id: number) => (await one<{ video_id: string | null }>("select video_id from resources where id = $1", [id]))?.video_id ?? null;

const PARENT = { chapters: "version_id", lessons: "chapter_id", resources: "lesson_id" } as const;
export type Part = keyof typeof PARENT;
export const isPart = (s: string): s is Part => Object.hasOwn(PARENT, s);
export async function movePart(run: Q, part: Part, id: number, up: boolean) {
  await draftOf(run, part, id);
  const parent = PARENT[part];
  // Échange avec le voisin. Les positions sont contrôlées à la fin de la transaction.
  await run(`with me as (select id, ${parent} p, position n from ${part} where id = $1), other as (select t.id, t.position n from ${part} t, me where t.${parent} = me.p and ${up ? "t.position < me.n order by t.position desc" : "t.position > me.n order by t.position"} limit 1)
    update ${part} t set position = case t.id when me.id then other.n else me.n end from me, other where t.id in (me.id, other.id)`, [id]);
}
export async function removePart(run: Q, user: User, part: Part, id: number) {
  const v = await draftOf(run, part, id), row = await one<{ title: string }>(`delete from ${part} where id = $1 returning title`, [id], run);
  await log(run, user, v.course_id, { chapters: "chapitre supprimé", lessons: "leçon supprimée", resources: "ressource supprimée" }[part], { title: row!.title });
}

// ─── Publication et versions ───
/** Ce qui manque encore pour publier. La base refait ces contrôles. */
export function missing(v: Pick<Version, "summary" | "certified">, tree: Chapter[], exam: boolean, quizzes: Quiz[] = []): string[] {
  const lessons = tree.flatMap((c) => c.lessons), empty = lessons.filter((l) => !l.resources.length), out: string[] = [];
  if (!v.summary) out.push("Écrivez le résumé : il paraît sur la carte de la formation.");
  if (!lessons.some((l) => l.required)) out.push("Ajoutez au moins une leçon obligatoire.");
  for (const c of tree.filter((x) => !x.lessons.length)) out.push(`Le chapitre « ${c.title} » n'a pas de leçon.`);
  for (const l of empty) out.push(`La leçon « ${l.title} » est vide : ajoutez une vidéo, un PDF ou un texte.`);
  out.push(...missingQuestions(quizzes));
  if (v.certified && !exam) out.push("Une formation avec certificat demande un examen final.");
  return out;
}
export const hasExam = async (version: number, run: Q = q) => Boolean(await one("select 1 from quizzes where version_id = $1 and kind = 'exam'", [version], run));
export async function publishVersion(run: Q, user: User, version: number) {
  const v = await lockDraft(run, version), tree = await getTree(version, run);
  const [row] = await run<Version>(`select ${VERSION} from course_versions v where v.id = $1`, [version]), todo = missing(row, tree, await hasExam(version, run), await getQuizzes(version, run));
  if (todo.length) throw new UserError(todo.join("\n"));
  const minutes = row.minutes || minutesOf(tree.flatMap((c) => c.lessons.flatMap((l) => l.resources)));
  await run("update course_versions set status = 'published', published_by = $2, published_at = now(), minutes = $3 where id = $1", [version, user.id, minutes]);
  await run("update courses set status = 'published' where id = $1", [v.course_id]);
  await log(run, user, v.course_id, "publiée", { title: v.title, version: v.number });
}
/** fresh : une autre formation, sans lien avec la première. Sinon les clés restent, pour suivre une leçon d'une version à l'autre. */
async function copyTree(run: Q, from: number, to: number, fresh: boolean) {
  const key = fresh ? "gen_random_uuid()" : "key", chapters = new Map<number, number>();
  for (const c of await run<{ id: number }>("select id from chapters where version_id = $1 order by position", [from])) {
    const chapter = (await one<{ id: number }>(`insert into chapters (version_id, key, title, summary, position) select $2, ${key}, title, summary, position from chapters where id = $1 returning id`, [c.id, to], run))!.id;
    chapters.set(c.id, chapter);
    for (const l of await run<{ id: number }>("select id from lessons where chapter_id = $1 order by position", [c.id])) {
      const lesson = (await one<{ id: number }>(`insert into lessons (version_id, chapter_id, key, title, summary, position, required) select $2, $3, ${key}, title, summary, position, required from lessons where id = $1 returning id`, [l.id, to, chapter], run))!.id;
      await run(`insert into resources (version_id, lesson_id, key, kind, title, position, required, video_id, media_id, body, transcript, seconds, pages, complete_percent, required_pages)
        select $2, $3, ${key}, kind, title, position, required, video_id, media_id, body, transcript, seconds, pages, complete_percent, required_pages from resources where lesson_id = $1`, [l.id, to, lesson]);
    }
  }
  if (fresh) return; // les questions appartiennent à une seule formation
  for (const z of await run<{ id: number; chapter_id: number | null }>("select id, chapter_id from quizzes where version_id = $1", [from])) {
    const quiz = (await one<{ id: number }>(`insert into quizzes (version_id, chapter_id, kind, title, required, question_count, pass_score, minutes, max_attempts, wait_hours, shuffle)
      select $2, $3::bigint, kind, title, required, question_count, pass_score, minutes, max_attempts, wait_hours, shuffle from quizzes where id = $1 returning id`, [z.id, to, z.chapter_id && chapters.get(z.chapter_id)!], run))!.id;
    await run("insert into quiz_questions (quiz_id, version_id, question_id, position) select $2, $3, question_id, position from quiz_questions where quiz_id = $1", [z.id, quiz, to]);
  }
}
const copyVersion = async (run: Q, user: User, from: number, course: number, number: number, title: string, certified: boolean) =>
  (await one<{ id: number }>(`insert into course_versions (course_id, number, title, summary, description, objectives, level, minutes, cover, certified, sequential, language, created_by)
    select $2, $3, $4, summary, description, objectives, level, minutes, cover, $5, sequential, language, $6 from course_versions where id = $1 returning id`, [from, course, number, title, certified, user.id], run))!.id;
export async function newVersion(run: Q, user: User, course: number) {
  await lockCourse(run, course);
  const [last] = await getVersions(course, run);
  if (last.status === "draft") throw new UserError("Une nouvelle version est déjà en préparation. Rechargez la page.");
  await copyTree(run, last.id, await copyVersion(run, user, last.id, course, last.number + 1, last.title, last.certified), false);
  await log(run, user, course, "nouvelle version ouverte", { version: last.number + 1 });
}
export async function duplicateCourse(run: Q, user: User, course: number): Promise<number> {
  const c = await lockCourse(run, course), [last] = await getVersions(course, run), title = `${last.title.slice(0, 140)} (copie)`, id = await insertCourse(run, user, title, c.category_id);
  // Sans questionnaire ni examen : la copie n'est donc pas encore certifiante.
  await copyTree(run, last.id, await copyVersion(run, user, last.id, id, 1, title, false), true);
  await log(run, user, id, "copiée", { title, from: last.title });
  return id;
}
/** Abandonne la modification en cours. La version en ligne reste. */
export async function dropDraft(run: Q, user: User, version: number) {
  const v = await lockDraft(run, version);
  if (v.number === 1) throw new UserError("Cette formation n'a jamais été publiée : supprimez-la en entier.");
  await run("delete from course_versions where id = $1", [version]);
  await log(run, user, v.course_id, "brouillon abandonné", { version: v.number });
}
export async function deleteCourse(run: Q, user: User, course: number) {
  await lockCourse(run, course);
  const versions = await getVersions(course, run);
  if (versions.some((v) => v.status === "published")) throw new UserError("Cette formation a déjà été publiée : elle s'archive, mais ne se supprime pas.");
  await run("delete from course_versions where course_id = $1", [course]);
  await run("delete from questions where course_id = $1", [course]); // jamais publiée : aucune copie d'étudiant
  await run("delete from courses where id = $1", [course]);
  await log(run, user, course, "supprimée", null, { title: versions[0]?.title });
}
const MOVES = { withdraw: ["published", "draft", "retirée du site"], restore: ["draft", "published", "remise en ligne"], archive: ["draft", "archived", "archivée"], reopen: ["archived", "draft", "sortie des archives"] } as const;
export type Move = keyof typeof MOVES;
export const isMove = (s: string): s is Move => Object.hasOwn(MOVES, s);
export async function moveCourse(run: Q, user: User, course: number, move: Move) {
  const c = await lockCourse(run, course), [from, to, label] = MOVES[move];
  if (c.status !== from) throw new UserError("Cette formation a déjà changé d'état. Rechargez la page.");
  if (move === "restore" && !(await one("select 1 from course_versions where course_id = $1 and status = 'published'", [course], run))) throw new UserError("Publiez d'abord une première version.");
  await run("update courses set status = $2 where id = $1", [course, to]);
  await log(run, user, course, label);
}

// ─── Catégories ───
export type Category = { id: number; name: string; courses: number };
export const getCategories = () => q<Category>("select c.id, c.name, (select count(*) from courses where category_id = c.id)::int courses from course_categories c order by c.name");
export async function saveCategory(run: Q, user: User, id: number | null, f: Form) {
  const name = f.text("name", "Nom de la catégorie", { max: 60, required: true });
  if (await one("select 1 from course_categories where lower(name) = lower($1) and id is distinct from $2::bigint", [name, id], run)) throw new UserError("Cette catégorie existe déjà.");
  if (id === null) await run("insert into course_categories (name) values ($1)", [name]);
  else if (!(await one("update course_categories set name = $2 where id = $1 returning id", [id, name], run))) throw new UserError("Cette catégorie est introuvable.");
  await audit(run, user, id === null ? "Catégorie de formation ajoutée" : "Catégorie de formation renommée", "course_category", id ?? name, null, { name });
}
export async function deleteCategory(run: Q, user: User, id: number) {
  if (await one("select 1 from courses where category_id = $1", [id], run)) throw new UserError("Des formations utilisent cette catégorie. Changez d'abord leur catégorie.");
  const row = await one<{ name: string }>("delete from course_categories where id = $1 returning name", [id], run);
  if (row) await audit(run, user, "Catégorie de formation supprimée", "course_category", id, row);
}
