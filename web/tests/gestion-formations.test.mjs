// Gestion des formations : le vrai code de src/lib/courses.ts, sur une base jetable. npm test
import assert from "node:assert/strict";
import { before, test } from "node:test";
import { fields, openBase } from "./site.mjs";

const lib = await import("../src/lib/courses.ts");
const { reader } = await import("../src/lib/form.ts");
const { youtubeId } = await import("../src/lib/video.ts");

let user, q, tx;
const form = (o) => fields(reader, o);
const video = (id = "abcdefghijk", seconds = 600) => ({ id, seconds, title: "Vidéo", embeddable: true, live: "none" });
const details = (o = {}) => form({ title: "Foi", summary: "Résumé", level: "beginner", sequential: "on", ...o });
const latest = async (course) => (await lib.getVersions(course, q))[0];
const refuse = (fn, why) => assert.rejects(tx(fn), why);
/** Une formation prête à publier : deux chapitres, une leçon dans chacun. */
async function ready(title = "Foi") {
  const course = await tx((r) => lib.createCourse(r, user, form({ title }))), v = await latest(course);
  await tx((r) => lib.saveVersion(r, user, v.id, v.rev, details({ title })));
  for (const t of ["Un", "Deux"]) await tx((r) => lib.addChapter(r, user, v.id, form({ title: t })));
  const [a, b] = await lib.getTree(v.id, q);
  const one = await tx((r) => lib.addLesson(r, user, a.id, form({ title: "Leçon A" }))), two = await tx((r) => lib.addLesson(r, user, b.id, form({ title: "Leçon B" })));
  await tx((r) => lib.addYoutube(r, user, one.lesson, video(), form({ required: "on" })));
  await tx((r) => lib.addText(r, user, two.lesson, form({ title: "Texte", body: "mot ".repeat(400), required: "on" })));
  return { course, version: v.id };
}
const publish = (version) => tx((r) => lib.publishVersion(r, user, version));

before(async () => {
  ({ q, tx } = await openBase());
  const [u] = await q("insert into users (email, name, password_hash, role, email_verified_at) values ('a@b.test', 'A', 'x', 'super_admin', now()) returning id, name, role");
  user = u;
});

test("Liens YouTube : tous les formats, rien d'autre", () => {
  for (const l of ["https://youtu.be/abcdefghijk?si=x", "https://www.youtube.com/watch?list=P&v=abcdefghijk", "youtube.com/shorts/abcdefghijk", " https://m.youtube.com/live/abcdefghijk "]) assert.equal(youtubeId(l), "abcdefghijk");
  for (const l of ["", "https://exemple.com/watch?v=abcdefghijk", "https://youtu.be/court", "https://youtu.be.exemple.com/abcdefghijk"]) assert.equal(youtubeId(l), null);
});

test("Publication : refusée tant qu'il manque quelque chose, avec la liste", async () => {
  const course = await tx((r) => lib.createCourse(r, user, form({ title: "Vide" }))), v = await latest(course);
  await refuse((r) => lib.publishVersion(r, user, v.id), /résumé[\s\S]*leçon obligatoire/);
  await tx((r) => lib.addChapter(r, user, v.id, form({ title: "C" })));
  const [c] = await lib.getTree(v.id, q);
  await tx((r) => lib.addLesson(r, user, c.id, form({ title: "L" })));
  await refuse((r) => lib.publishVersion(r, user, v.id), /« L » est vide/);
});

test("Formation avec certificat : pas de publication sans examen", async () => {
  const { version, course } = await ready("Certifiante"), v = await latest(course);
  await tx((r) => lib.saveVersion(r, user, version, v.rev, details({ certified: "on" })));
  await refuse((r) => lib.publishVersion(r, user, version), /examen final/);
});

test("Publiée : durée calculée, contenu figé", async () => {
  const { course, version } = await ready();
  await publish(version);
  const v = await latest(course);
  assert.equal(v.minutes, 12); // 10 min de vidéo, 400 mots
  assert.equal(v.status, "published");
  await refuse((r) => lib.addChapter(r, user, version, form({ title: "X" })), /publiée/);
  const [c] = await lib.getTree(version, q);
  await refuse((r) => lib.removePart(r, user, "lessons", c.lessons[0].id), /publiée/);
  await refuse((r) => lib.movePart(r, "resources", c.lessons[0].resources[0].id, true), /publiée/);
  await refuse((r) => lib.deleteCourse(r, user, course), /archive/);
});

test("Ordre : monter, descendre, sans effet au bord", async () => {
  const { version } = await ready(), titles = async () => (await lib.getTree(version, q)).map((c) => c.title).join();
  const [a, b] = await lib.getTree(version, q);
  await tx((r) => lib.movePart(r, "chapters", b.id, true)); assert.equal(await titles(), "Deux,Un");
  await tx((r) => lib.movePart(r, "chapters", b.id, true)); assert.equal(await titles(), "Deux,Un");
  await tx((r) => lib.movePart(r, "chapters", b.id, false)); assert.equal(await titles(), "Un,Deux");
  // Après une suppression, il reste un trou : l'échange marche encore.
  await tx((r) => lib.addChapter(r, user, version, form({ title: "Trois" })));
  await tx((r) => lib.removePart(r, user, "chapters", b.id));
  await tx((r) => lib.movePart(r, "chapters", a.id, false)); assert.equal(await titles(), "Trois,Un");
});

test("Leçon : change de chapitre, jamais de formation", async () => {
  const { version } = await ready(), other = await ready("Autre"), [a, b] = await lib.getTree(version, q), [x] = await lib.getTree(other.version, q), l = a.lessons[0];
  await refuse((r) => lib.saveLesson(r, user, l.id, l.rev, form({ title: "L", chapter_id: String(x.id) })), /Chapitre/);
  await tx((r) => lib.saveLesson(r, user, l.id, l.rev, form({ title: "L", chapter_id: String(b.id), required: "on" })));
  assert.deepEqual((await lib.getTree(version, q)).map((c) => c.lessons.length), [0, 2]);
});

test("Deux personnes : la seconde n'écrase pas la première", async () => {
  const { course, version } = await ready(), v = await latest(course);
  await tx((r) => lib.saveVersion(r, user, version, v.rev, details({ title: "Premier" })));
  await refuse((r) => lib.saveVersion(r, user, version, v.rev, details({ title: "Second" })), /changé entre-temps/);
  assert.equal((await latest(course)).title, "Premier");
});

test("Nouvelle version : mêmes clés, l'ancienne reste intacte", async () => {
  const { course, version } = await ready();
  await publish(version);
  await tx((r) => lib.newVersion(r, user, course));
  const v = await latest(course), keys = (id) => q("select 'c' t, key, title from chapters where version_id = $1 union all select 'l', key, title from lessons where version_id = $1 union all select 'r', key, title from resources where version_id = $1 order by 1, 2", [id]);
  assert.equal(v.number, 2);
  assert.deepEqual(await keys(v.id), await keys(version));
  await refuse((r) => lib.newVersion(r, user, course), /déjà en préparation/);
  const [c] = await lib.getTree(v.id, q);
  await tx((r) => lib.removePart(r, user, "chapters", c.id));
  assert.equal((await lib.getTree(version, q)).length, 2);
  await tx((r) => lib.dropDraft(r, user, v.id));
  assert.equal((await latest(course)).id, version);
});

test("Nouvelle version : questionnaire et examen repris", async () => {
  const { course, version } = await ready(), [c] = await lib.getTree(version, q);
  const [x] = await q(`insert into questions (course_id, kind, body, choices, answer, status, created_by, approved_by, approved_at) values ($1, 'boolean', 'Q', '[{"id":"a","text":"Vrai"},{"id":"b","text":"Faux"}]', '"a"', 'approved', $2, $2, now()) returning id`, [course, user.id]);
  for (const [kind, chapter] of [["quiz", c.id], ["exam", null]]) {
    const [z] = await q("insert into quizzes (version_id, chapter_id, kind, title, question_count, minutes) values ($1, $2, $3, 'Z', 1, 30) returning id", [version, chapter, kind]);
    await q("insert into quiz_questions (quiz_id, version_id, question_id) values ($1, $2, $3)", [z.id, version, x.id]);
  }
  await publish(version);
  await tx((r) => lib.newVersion(r, user, course));
  const v = await latest(course), [n] = await q("select count(*)::int n, count(z.chapter_id)::int linked, (select count(*)::int from quiz_questions where version_id = $1) questions from quizzes z where z.version_id = $1", [v.id]);
  assert.deepEqual(n, { n: 2, linked: 1, questions: 2 });
  await publish(v.id);
});

test("Copie : autre adresse, autres clés, en brouillon", async () => {
  const { course, version } = await ready("Prière"), copy = await tx((r) => lib.duplicateCourse(r, user, course)), v = await latest(copy);
  assert.equal(v.title, "Prière (copie)");
  assert.equal(v.status, "draft");
  const [n] = await q("select count(*)::int n from lessons a join lessons b on a.key = b.key where a.version_id = $1 and b.version_id = $2", [version, v.id]);
  assert.equal(n.n, 0);
  assert.equal((await lib.getTree(v.id, q)).flatMap((c) => c.lessons.flatMap((l) => l.resources)).length, 2);
  const slugs = await q("select slug from courses where id in ($1, $2)", [course, copy]);
  assert.equal(new Set(slugs.map((s) => s.slug)).size, 2);
});

test("États : en ligne, retirée, archivée ; aucun raccourci", async () => {
  const { course, version } = await ready(), move = (m) => tx((r) => lib.moveCourse(r, user, course, m)), state = async () => (await q("select status from courses where id = $1", [course]))[0].status;
  await assert.rejects(move("restore"), /Publiez/);
  await publish(version);
  await assert.rejects(move("archive"), /changé d'état/);
  await move("withdraw"); assert.equal(await state(), "draft");
  await move("restore"); assert.equal(await state(), "published");
  await move("withdraw"); await move("archive"); assert.equal(await state(), "archived");
  await move("reopen"); assert.equal(await state(), "draft");
});

test("Couverture : une photo du site ou une vidéo de la formation", async () => {
  const { course, version } = await ready();
  const save = async (o) => { const v = await latest(course); return tx((r) => lib.saveVersion(r, user, version, v.rev, details(o))); };
  await assert.rejects(save({ cover: "https://exemple.com/a.jpg" }), /photo de couverture/);
  await assert.rejects(save({ cover: "/media/00000000-0000-0000-0000-000000000000" }), /photo de couverture/);
  await assert.rejects(save({ cover_video: "zzzzzzzzzzz" }), /n'est plus dans la formation/);
  await save({ cover_video: "abcdefghijk" });
  assert.match((await latest(course)).cover, /abcdefghijk/);
});

test("Suppression : seulement une formation jamais publiée ; catégorie utilisée gardée", async () => {
  await tx((r) => lib.saveCategory(r, user, null, form({ name: "Bible" })));
  await refuse((r) => lib.saveCategory(r, user, null, form({ name: "BIBLE" })), /existe déjà/);
  const [k] = await q("select id from course_categories"), course = await tx((r) => lib.createCourse(r, user, form({ title: "Jetable", category_id: String(k.id) })));
  await refuse((r) => lib.deleteCategory(r, user, k.id), /utilisent/);
  await tx((r) => lib.deleteCourse(r, user, course));
  await tx((r) => lib.deleteCategory(r, user, k.id));
  assert.equal((await q("select 1 from courses where id = $1", [course])).length, 0);
});
