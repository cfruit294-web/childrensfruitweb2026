// Formations, examens et certificats : ce que la base refuse. npm test
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { before, test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { can, FUNCTIONS, isStaff, ROLES, SIGNERS, STAFF } from "../src/lib/permissions.ts";

const dir = new URL("../src/db/migrations/", import.meta.url);
let db, n = 0;
const U = {}, C = {};
const row = async (sql, p) => (await db.query(sql, p)).rows[0];
const id = async (sql, p) => Number((await row(sql, p)).id);
const no = (sql, p, why) => assert.rejects(typeof sql === "string" ? db.query(sql, p) : sql, why);
const user = (name, role, birth = "1990-01-01") => id("insert into users (email, name, password_hash, role, email_verified_at, birth_date, official_name, name_confirmed_at) values ($1, $2, 'x', $3, now(), $4::date, $2, now()) returning id", [`${name.toLowerCase()}@b.c`, name, role, birth]);
const give = (u, f) => id("insert into user_functions (user_id, function, granted_by) values ($1, $2, $3) returning id", [u, f, U.admin]);

/** Deux chapitres, un questionnaire dans le premier, un examen final de deux questions. */
async function course(slug, { publish = true, exam = {} } = {}) {
  const c = { course: await id("insert into courses (slug, status, created_by) values ($1, 'published', $2) returning id", [slug, U.admin]) };
  c.version = await id("insert into course_versions (course_id, number, title, certified, created_by) values ($1, 1, $2, true, $3) returning id", [c.course, `Cours ${slug}`, U.admin]);
  c.chapters = []; c.lessons = []; c.resources = [];
  for (const i of [1, 2]) {
    c.chapters.push(await id("insert into chapters (version_id, title, position) values ($1, 'Ch', $2) returning id", [c.version, i]));
    c.lessons.push(await id("insert into lessons (version_id, chapter_id, title, position) values ($1, $2, 'L', 1) returning id", [c.version, c.chapters[i - 1]]));
  }
  c.resources.push(await id("insert into resources (version_id, lesson_id, kind, title, position, video_id, seconds) values ($1, $2, 'youtube', 'V', 1, 'abcdefghijk', 100) returning id", [c.version, c.lessons[0]]));
  const media = (await row("insert into media_objects (kind, storage_key, name, mime, size, status, uploaded_by, checked_at) values ('pdf', $1, 'x.pdf', 'application/pdf', 10, 'ready', $2, now()) returning id", [slug, U.admin])).id;
  c.resources.push(await id("insert into resources (version_id, lesson_id, kind, title, position, media_id, pages, required_pages) values ($1, $2, 'pdf', 'P', 1, $3, 5, '{1,3}') returning id", [c.version, c.lessons[1], media]));
  c.questions = [];
  for (const points of [1, 3]) c.questions.push(await id(`insert into questions (course_id, kind, body, choices, answer, points, status, created_by, approved_by, approved_at) values ($1, 'single', 'Q', '[{"id":"a","text":"A"},{"id":"b","text":"B"}]', '"a"', $2, 'approved', $3, $3, now()) returning id`, [c.course, points, U.admin]));
  c.quiz = await id("insert into quizzes (version_id, chapter_id, kind, title, question_count) values ($1, $2, 'quiz', 'Quiz', 1) returning id", [c.version, c.chapters[0]]);
  c.exam = await id("insert into quizzes (version_id, kind, title, question_count, minutes, max_attempts, wait_hours) values ($1, 'exam', 'Examen', 2, $2, $3, $4) returning id", [c.version, exam.minutes ?? 30, exam.max ?? null, exam.wait ?? 0]);
  for (const [z, q] of [[c.quiz, 0], [c.exam, 0], [c.exam, 1]]) await db.query("insert into quiz_questions (quiz_id, version_id, question_id) values ($1, $2, $3)", [z, c.version, c.questions[q]]);
  if (publish) await db.query("update course_versions set status = 'published', published_by = $2, published_at = now() where id = $1", [c.version, U.admin]);
  return c;
}
const enroll = (c, u) => id("insert into enrollments (user_id, course_id, version_id) values ($1, $2, $3) returning id", [u, c.course, c.version]);
const read = (c, e, i, extra) => i === 0
  ? db.query("insert into resource_progress (enrollment_id, version_id, resource_id, percent, seconds_spent, completed_at) values ($1, $2, $3, $4, $5, now())", [e, c.version, c.resources[0], ...(extra ?? [95, 50])])
  : db.query("insert into resource_progress (enrollment_id, version_id, resource_id, seen_pages, completed_at) values ($1, $2, $3, $4, now())", [e, c.version, c.resources[1], extra ?? "{1,2,3}"]);
const finish = (c, e, i) => db.query("insert into lesson_progress (enrollment_id, version_id, lesson_id, completed_at) values ($1, $2, $3, now())", [e, c.version, c.lessons[i]]);
const start = (c, e, z) => id("insert into quiz_attempts (enrollment_id, version_id, quiz_id) values ($1, $2, $3) returning id", [e, c.version, z]);
/** Rend la copie, puis donne à chaque question la part de points demandée. */
async function grade(a, share = 1) {
  await db.query("update quiz_attempts set status = 'submitted' where id = $1", [a]);
  await db.query("update attempt_answers set awarded = points * $2::numeric where attempt_id = $1", [a, share]);
  await db.query("update quiz_attempts set status = 'graded' where id = $1", [a]);
  return row("select score::float score, passed from quiz_attempts where id = $1", [a]);
}
async function study(c, e) {
  await read(c, e, 0); await finish(c, e, 0); await grade(await start(c, e, c.quiz));
  await read(c, e, 1); await finish(c, e, 1);
}
async function graduate(c, u) {
  const e = await enroll(c, u);
  await study(c, e); await grade(await start(c, e, c.exam));
  await db.query("update enrollments set status = 'completed' where id = $1", [e]);
  return e;
}
const request = (e) => id("insert into certificates (enrollment_id, user_id, course_id, attempt_id, name, course_title, score, achieved_on) values ($1, 1, 1, 1, 'Faux nom', 'Faux cours', 100, '2000-01-01') returning id", [e]);
const decide = (c, step, u, decision = "approve", comment = "") => db.query("insert into certificate_decisions (certificate_id, revision, step, decision, user_id, actor, capacity, comment) values ($1, 1, $2, $3, $4, 'x', 'x', $5)", [c, step, decision, u, comment]);
const state = async (c) => (await row("select status from certificates where id = $1", [c])).status;
const issue = (c) => db.query("update certificates set status = 'issued' where id = $1", [c]);

before(async () => {
  db = await PGlite.create();
  for (const f of readdirSync(dir).sort()) await db.exec(readFileSync(new URL(f, dir), "utf8"));
  for (const [k, role] of [["admin", "super_admin"], ["founder", "team"], ["president", "president"], ["protection", "team"], ["student", "student"], ["other", "student"], ["helper", "volunteer"]]) U[k] = await user(k, role);
  for (const [k, f] of [["founder", "founder"], ["protection", "child_protection"], ["admin", "administrator"]]) await give(U[k], f);
  C.main = await course("foi");
});

test("un étudiant ne fait jamais partie de l'équipe, et la base a la même liste que le code", async () => {
  assert.equal(isStaff({ role: "student" }), false);
  assert.equal(isStaff({ role: "inconnu" }), false);
  const allowed = (await row("select pg_get_constraintdef(oid) def from pg_constraint where conname = 'users_role_check'")).def.match(/'(\w+)'/g).map((s) => s.slice(1, -1));
  assert.deepEqual(allowed.sort(), Object.keys(ROLES).sort());
  for (const r of allowed) assert.equal((await row("select staff_role($1) ok", [r])).ok, STAFF.includes(r), r);
  const functions = (await row("select pg_get_constraintdef(oid) def from pg_constraint where conname = 'user_functions_function_check'")).def.match(/'(\w+)'/g).map((s) => s.slice(1, -1));
  assert.deepEqual(functions.sort(), Object.keys(FUNCTIONS).sort());
});
test("droits : personne ne valide un certificat à la place du Fondateur ou du Président", () => {
  const u = (role, functions = []) => ({ role, can_verify: false, functions });
  for (const p of ["certificates.found", "certificates.preside", "certificates.revoke", "certificates.sign", "approvals.submit", "approvals.confirm", "approvals.validate"]) assert.equal(can(u("super_admin"), p), false, p);
  assert.equal(can(u("super_admin"), "courses.manage"), true);
  // Comptabilité : chaque fonction signe une seule étape, et aucun rôle ne suffit.
  const steps = ["approvals.submit", "approvals.confirm", "approvals.validate"];
  assert.deepEqual(SIGNERS.map((f) => steps.filter((p) => can(u("team", [f]), p))), steps.map((p) => [p]));
  for (const r of ["finance", "president", "accountant"]) assert.equal(steps.some((p) => can(u(r), p)), false, r);
  assert.equal(can(u("team", ["founder"]), "certificates.found"), true);
  assert.equal(can(u("team", ["founder"]), "certificates.preside"), false);
  assert.equal(can(u("president"), "certificates.preside"), true);
  assert.equal(can(u("president"), "certificates.found"), false);
  assert.equal(can(u("team"), "certificates.view"), false);
  // Le super administrateur ne valide que si la fonction Vice-président lui est donnée.
  assert.equal(can(u("super_admin", ["vice_president"]), "certificates.preside"), true);
  assert.equal(can(u("super_admin", ["vice_president"]), "certificates.found"), false);
  assert.equal(can(u("student", ["founder"]), "certificates.found"), false, "une fonction ne sert à rien hors de l'équipe");
  assert.equal(can({ role: "editor", can_verify: false }, "content.write"), true);
});
test("fonctions : équipe seulement, un seul Fondateur, perdues en quittant l'équipe", async () => {
  await no(give(U.student, "courses"), null, /équipe/);
  await no(give(U.president, "founder"), null, /unique|duplicate/);
  const t = await user("Temporaire", "editor"), f = await give(t, "courses");
  await db.query("update users set role = 'volunteer' where id = $1", [t]);
  await db.query("update users set role = 'editor' where id = $1", [t]);
  assert.ok((await row("select revoked_at from user_functions where id = $1", [f])).revoked_at);
  await no("update user_functions set revoked_at = null where id = $1", [f], /définitif/);
  await no("delete from user_functions where id = $1", [f], /définitif/);
});
test("accord parental : exigé avant 18 ans, donné par le lien, retirable", async () => {
  const year = new Date().getFullYear(), child = await user("Enfant", "student", `${year - 12}-01-01`), blank = await user("Sansdate", "student", null);
  await no(enroll(C.main, child), null, /accord parental/);
  await no(enroll(C.main, blank), null, /date de naissance/);
  const ask = (email, granted, expires = "1 day") => id("insert into guardian_consents (user_id, guardian_name, relation, email, statement, token_hash, expires_at, granted_at) values ($1, 'P', 'parent', $2, 'J''accepte', $3, now() + $4::interval, $5::timestamptz) returning id", [child, email, `t${++n}`, expires, granted]);
  await no(ask("enfant@b.c", null), null, /différente/);
  await no(ask("parent@b.c", new Date().toISOString()), null, /lien envoyé/);
  const late = await ask("parent@b.c", null, "-1 hour");
  await no("update guardian_consents set granted_at = now() where id = $1", [late], /expiré/);
  const ok = await ask("parent@b.c", null);
  await no(enroll(C.main, child), null, /accord parental/);
  await db.query("update guardian_consents set granted_at = now() where id = $1", [ok]);
  const e = await enroll(C.main, child);
  await db.query("update guardian_consents set withdrawn_at = now() where id = $1", [ok]);
  await no(read(C.main, e, 0), null, /suspendu/);
  await no(start(C.main, e, C.main.quiz), null, /suspendu/);
});
test("une version publiée ne change plus, une version incomplète ne se publie pas", async () => {
  const { version, chapters, lessons, resources, quiz, questions } = C.main;
  await no("update course_versions set title = 'x' where id = $1", [version], /nouvelle version/);
  await no("delete from course_versions where id = $1", [version], /nouvelle version/);
  await no("update chapters set title = 'x' where id = $1", [chapters[0]], /nouvelle version/);
  await no("insert into lessons (version_id, chapter_id, title, position) values ($1, $2, 'x', 9)", [version, chapters[0]], /nouvelle version/);
  await no("update resources set required = false where id = $1", [resources[0]], /nouvelle version/);
  await no("delete from lessons where id = $1", [lessons[0]], /nouvelle version/);
  await no("update quizzes set pass_score = 1 where id = $1", [quiz], /nouvelle version/);
  await no("update questions set answer = '\"b\"' where id = $1", [questions[0]], /brouillon/);
  const publish = (v) => db.query("update course_versions set status = 'published', published_by = $2, published_at = now() where id = $1", [v, U.admin]);
  const d = await course("brouillon", { publish: false });
  await no(enroll(d, U.student), null, /non publiée/);
  await db.query("update questions set status = 'draft' where id = $1", [d.questions[1]]);
  await no(publish(d.version), null, /n'est pas validée/);
  await db.query("delete from quiz_questions where question_id = $1", [d.questions[1]]);
  await no(publish(d.version), null, /assez de questions/);
  await db.query("delete from quizzes where id = $1", [d.exam]);
  await no(publish(d.version), null, /examen final/);
  await db.query("delete from course_versions where id = $1", [d.version]);
  const empty = await id("insert into course_versions (course_id, number, title, created_by) values ($1, 1, 'x', $2) returning id", [d.course, U.admin]);
  await no(publish(empty), null, /leçon obligatoire/);
});
test("un étudiant ne débloque pas un chapitre et ne termine pas une vidéo sans la regarder", async () => {
  const c = C.main, e = await enroll(c, U.student);
  await no(enroll(c, U.student), null, /unique|duplicate/);
  await no(finish(c, e, 0), null, /Leçon non terminée/);
  await no(finish(c, e, 1), null, /verrouillé/);
  await no(read(c, e, 1), null, /verrouillé/);
  await no(read(c, e, 0, [50, 50]), null, /non terminée/);
  await no(read(c, e, 0, [100, 10]), null, /non terminée/);
  await no(read(c, e, 0, [100, 5000]), null, /impossible/);
  await db.query("insert into resource_progress (enrollment_id, version_id, resource_id, percent, seconds_spent) values ($1, $2, $3, 10, 10)", [e, c.version, c.resources[0]]);
  await no("update resource_progress set percent = 100, seconds_spent = 100, completed_at = now() where enrollment_id = $1", [e], /impossible/);
  await no(start(c, e, c.exam), null, /verrouillé/);
  await no("update enrollments set status = 'completed', completed_at = now() where id = $1", [e], /non terminée/);
  await no("update enrollments set user_id = $2 where id = $1", [e, U.other], /définitif/);
  await no("insert into lesson_progress (enrollment_id, version_id, lesson_id) values ($1, $2, $3)", [e, c.version, 99999], /verrouillé|foreign key/);
  await db.query("update enrollments set status = 'withdrawn' where id = $1", [e]);
  const again = await enroll(c, U.student);
  await read(c, again, 0); await finish(c, again, 0);
  await no(finish(c, again, 1), null, /verrouillé/, "le questionnaire du premier chapitre manque");
  assert.deepEqual(await grade(await start(c, again, c.quiz), 0), { score: 0, passed: false });
  await no(read(c, again, 1), null, /verrouillé/);
  assert.equal((await grade(await start(c, again, c.quiz))).passed, true);
  await no(read(c, again, 1, "{1,2}"), null, /Document non terminé/);
  await read(c, again, 1); await finish(c, again, 1);
  await db.query("update enrollments set status = 'withdrawn' where id = $1", [again]);
});
test("examen : note calculée par la base, copie définitive, temps et tentatives tenus", async () => {
  const c = await course("examen", { exam: { max: 2, wait: 24 } }), e = await enroll(c, U.student);
  await study(c, e);
  const a = await start(c, e, c.exam);
  await no(start(c, e, c.exam), null, /pas terminée|unique/);
  const paper = (await db.query("select * from attempt_answers where attempt_id = $1", [a])).rows;
  assert.equal(paper.length, 2);
  assert.ok(paper.every((p) => !JSON.stringify(p.question).includes("answer")), "la copie ne contient pas la réponse");
  await no("insert into attempt_answers (attempt_id, quiz_id, position, question_id, kind, points, question, correction) values ($1, $2, 9, $3, 'single', 1, '{}', '{}')", [a, c.exam, c.questions[0]], /choisies par le site/);
  await db.query("update attempt_answers set answer = '\"a\"' where attempt_id = $1", [a]);
  await no("update attempt_answers set awarded = points where attempt_id = $1", [a], /non rendue/);
  await no("update attempt_answers set points = 1 where attempt_id = $1", [a], /définitif/);
  await no("update quiz_attempts set status = 'graded', score = 100, passed = true, graded_at = now() where id = $1", [a], /ordre/);
  await no("update quiz_attempts set deadline_at = null where id = $1", [a], /définitif/);
  await db.query("update quiz_attempts set status = 'submitted' where id = $1", [a]);
  await no("update attempt_answers set answer = '\"b\"' where attempt_id = $1", [a], /déjà rendue/);
  await no("update quiz_attempts set status = 'graded' where id = $1", [a], /incomplète/);
  await no("update attempt_answers set awarded = 50 where attempt_id = $1", [a], /check/);
  await db.query("update attempt_answers set awarded = case points when 3 then 3 else 0 end where attempt_id = $1", [a]);
  await db.query("update quiz_attempts set status = 'graded', score = 100, passed = true where id = $1", [a]);
  assert.deepEqual(await row("select score::float score, passed from quiz_attempts where id = $1", [a]), { score: 75, passed: false }, "la note envoyée est ignorée");
  await no("update quiz_attempts set score = 100 where id = $1", [a], /définitif/);
  await no("update attempt_answers set awarded = points where attempt_id = $1", [a], /déjà notée/);
  await no("delete from quiz_attempts where id = $1", [a], /définitif/);
  await no(start(c, e, c.exam), null, /attente/);
  await no("update enrollments set status = 'completed' where id = $1", [e], /non terminée/);
  await no(request(e), null, /non terminée/);

  const limited = await course("limite", { exam: { max: 1 } }), x = await enroll(limited, U.student);
  await study(limited, x); await grade(await start(limited, x, limited.exam), 0);
  await no(start(limited, x, limited.exam), null, /maximum/);
});
test("certificat : Fondateur puis Président, jamais autrement", async () => {
  const e = await graduate(C.main, U.other), c = await request(e);
  const made = await row("select name, course_title, user_id, status, number from certificates where id = $1", [c]);
  assert.deepEqual({ ...made, user_id: Number(made.user_id) }, { name: "other", course_title: "Cours foi", user_id: U.other, status: "pending_founder", number: null }, "les valeurs envoyées sont ignorées");
  await no(request(e), null, /unique|duplicate/);
  for (const s of ["pending_president", "approved", "issued"]) await no("update certificates set status = $2 where id = $1", [c, s], /./);
  await no("update certificates set name = 'x' where id = $1", [c], /définitif/);
  await no("update certificates set score = 99 where id = $1", [c], /définitif/);
  await no(decide(c, "president", U.president), null, /ordre/);
  for (const u of [U.admin, U.president, U.protection, U.other]) await no(decide(c, "founder", u), null, /refusée/);
  await decide(c, "founder", U.founder);
  assert.equal(await state(c), "pending_president");
  await no("update certificates set status = 'approved' where id = $1", [c], /aucune décision/);
  for (const u of [U.admin, U.founder]) await no(decide(c, "president", u), null, /refusée/);
  await decide(c, "president", U.president);
  assert.equal(await state(c), "approved");
  await no(issue(c), null, /trois signatures/);

  const file = async (kind) => (await row("insert into files (kind, name, mime, size, sha256, data) values ($1, 'x', 'x', 1, 'x', 'x') returning id", [kind])).id;
  const sign = async (u, slot, kind = "signature") => db.query("insert into signatures (user_id, slot, title, file_id) values ($1, $2, 'T', $3)", [u, slot, await file(kind)]);
  assert.equal((await row("select capacity from certificate_decisions where certificate_id = $1 and step = 'president'", [c])).capacity, "Vice-président");
  await no(sign(U.admin, "founder"), null, /fonction/);
  await no(sign(U.founder, "founder", "media"), null, /image/);
  await sign(U.founder, "founder"); await sign(U.protection, "child_protection"); await sign(U.admin, "administrator");
  await issue(c);
  const done = await row("select number, issued_at from certificates where id = $1", [c]);
  assert.match(done.number, /^CF-CERT-\d{4}-000001$/);
  assert.equal((await db.query("select * from certificate_signatures where certificate_id = $1", [c])).rows.length, 3);
  const pdf = await file("certificate");
  await db.query("update certificates set file_id = $2 where id = $1", [c, pdf]);
  await no("update certificates set file_id = null where id = $1", [c], /définitif/);
  await no("update certificates set number = 'CF-CERT-X' where id = $1", [c], /définitif/);
  await no("update certificate_decisions set comment = 'x' where certificate_id = $1", [c], /définitif/);
  await no("delete from certificate_decisions where certificate_id = $1", [c], /définitif/);
  for (const t of ["certificates", "quiz_attempts", "certificate_decisions"]) await no(db.exec(`truncate ${t} cascade`), null, /définitif/);

  await no("update certificates set status = 'revoked' where id = $1", [c], /aucune décision/);
  await no(decide(c, "revocation", U.admin, "revoke", "Erreur de nom"), null, /fonction/);
  await no(decide(c, "revocation", U.president, "revoke"), null, /check/);
  await decide(c, "revocation", U.president, "revoke", "Erreur de nom");
  assert.equal(await state(c), "revoked");
  const next = await request(e);
  await decide(next, "founder", U.founder); await decide(next, "president", U.president); await issue(next);
  assert.match((await row("select number from certificates where id = $1", [next])).number, /000002$/, "un numéro révoqué ne sert plus");
});
test("une correction annule les accords précédents", async () => {
  const c = await request(await graduate(await course("correction"), U.other));
  await decide(c, "founder", U.founder);
  await no(decide(c, "president", U.president, "correct"), null, /check/);
  await decide(c, "president", U.president, "correct", "Nom mal écrit");
  assert.equal(await state(c), "correction");
  await no(issue(c), null, /aucune décision/);
  await db.query("update users set official_name = 'Nom Corrigé' where id = $1", [U.other]);
  await db.query("update certificates set status = 'pending_founder' where id = $1", [c]);
  const again = await row("select revision, name from certificates where id = $1", [c]);
  assert.deepEqual(again, { revision: 2, name: "Nom Corrigé" });
  await no(decide(c, "president", U.president), null, /ordre/);
  await decide(c, "founder", U.founder);
  assert.equal(await state(c), "pending_president");
});
test("personne ne décide de son propre certificat, ni deux fois", async () => {
  const own = await request(await graduate(await course("fondateur"), U.founder));
  await no(decide(own, "founder", U.founder), null, /propre certificat/);
  const c = await request(await graduate(await course("double"), U.helper));
  await decide(c, "founder", U.founder);
  await db.query("update users set role = 'president' where id = $1", [U.founder]);
  await no(decide(c, "president", U.founder), null, /deux personnes/);
  await db.query("update users set role = 'team' where id = $1", [U.founder]);
});
