// Certificats : du nom officiel à la vérification publique. Le vrai code, sur une base jetable. npm test
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { fields } from "./site.mjs";

process.env.DATABASE_URL = ""; // la délivrance utilise la base du code : ici, un dossier jetable
const dir = (process.env.PGLITE_DIR = mkdtempSync(path.join(tmpdir(), "cf-certificats-")));
after(() => { try { rmSync(dir, { recursive: true, force: true }); } catch {} }); // Windows garde parfois un fichier ouvert
const { q, tx } = await import("../src/lib/db.ts"), certificates = await import("../src/lib/certificates.ts"), pdf = await import("../src/lib/certificate-pdf.ts"), courses = await import("../src/lib/courses.ts"), quizzes = await import("../src/lib/quizzes.ts"), learning = await import("../src/lib/learning.ts"), attempts = await import("../src/lib/attempts.ts"), { reader } = await import("../src/lib/form.ts"), { fileResponse } = await import("../src/lib/files.ts");
const form = (o) => fields(reader, o), U = {}, png = { name: "s.png", mime: "image/png", data: new Uint8Array(readFileSync(new URL("../src/assets/logo.png", import.meta.url))) };
const user = async (name, role) => (await q("insert into users (email, name, password_hash, role, email_verified_at, birth_date) values ($1, $2, 'x', $3, now(), '1990-01-01') returning id, name, email, role", [`${name.toLowerCase()}@essai.test`, name, role]))[0];
const give = (u, f) => q("insert into user_functions (user_id, function, granted_by) values ($1, $2, $3)", [u.id, f, U.admin.id]);
const NAME = { first_names: "Awa Marie", last_name: "Koné", official_name: "Awa Marie Koné", sure: "on" };
const mine = async (u) => certificates.listCertificates({ user: u.id }, q), notes = async (u) => (await q("select title from notifications where user_id = $1 order by id", [u.id])).map((n) => n.title);
const decide = (u, c, step, decision = "approve", comment = "", revision = 1) => tx((r) => certificates.decide(r, u, c, revision, form({ step, decision, comment })));
let course;

async function makeCourse(title, certified, language = "fr", exam = true) {
  const id = await tx((r) => courses.createCourse(r, U.admin, form({ title }))), [v] = await courses.getVersions(id, q);
  await tx((r) => courses.saveVersion(r, U.admin, v.id, v.rev, form({ title, summary: "S", level: "beginner", language, ...(certified && { certified: "on" }) })));
  await tx((r) => courses.addChapter(r, U.admin, v.id, form({ title: "Un" })));
  const [h] = await courses.getTree(v.id, q), { lesson } = await tx((r) => courses.addLesson(r, U.admin, h.id, form({ title: "L" })));
  await tx((r) => courses.addText(r, U.admin, lesson, form({ title: "T", body: "mot", required: "on" })));
  const { quiz } = exam ? await tx((r) => quizzes.addExam(r, U.admin, v.id)) : {};
  if (exam) await tx((r) => quizzes.addQuestion(r, U.admin, quiz, form({ kind: "boolean", body: "?", right: "a" })));
  await tx((r) => courses.publishVersion(r, U.admin, v.id));
  return { id, quiz, slug: (await q("select slug from courses where id = $1", [id]))[0].slug, text: (await q("select id from resources where version_id = $1", [v.id]))[0].id };
}
async function pass(u, c) {
  await tx((r) => learning.enroll(r, u, c.slug)); await tx((r) => learning.finishText(r, u, c.text)); await tx((r) => attempts.startQuiz(r, u, c.quiz));
  const [a] = await q("select a.id from quiz_attempts a join enrollments e on e.id = a.enrollment_id where e.user_id = $1 and a.quiz_id = $2 order by a.id desc limit 1", [u.id, c.quiz]);
  return tx((r) => attempts.submitQuiz(r, u, a.id, new Map([[1, "a"]])));
}

before(async () => {
  U.admin = await user("Admin", "super_admin");
  for (const [k, role] of [["founder", "team"], ["child", "team"], ["awa", "student"], ["bob", "student"]]) U[k] = await user(k, role);
  course = await makeCourse("La foi", true);
});

test("Nom officiel : confirmé par l'étudiant, puis demande automatique", async () => {
  assert.equal((await pass(U.awa, course)).course, true);
  assert.equal((await mine(U.awa)).length, 0); // pas de certificat à un nom non vérifié
  assert.ok((await notes(U.awa)).includes("Confirmez votre nom pour votre certificat"));
  const save = (o) => tx((r) => certificates.confirmName(r, U.awa, form(o)));
  await assert.rejects(save({ ...NAME, sure: "" }), /Cochez/);
  for (const bad of ["Awa <b>", "Awa 2", "-", "Авa"]) await assert.rejects(save({ ...NAME, official_name: bad }), /lettres/);
  assert.equal(await save({ ...NAME, official_name: "Awa Mari Koné" }), 1);
  const [c] = await mine(U.awa);
  assert.deepEqual([c.name, c.course_title, c.score, c.status, c.number], ["Awa Mari Koné", "La foi", 100, "pending_founder", null]);
  await assert.rejects(save(NAME), /contactez notre équipe/);
  assert.equal(await tx((r) => certificates.requestCertificate(r, U.awa, c.enrollment_id)), null); // une seule demande
  // Sans certificat prévu : même progression jusqu'au bout, avec ou sans examen, et rien n'est demandé.
  assert.equal((await pass(U.awa, await makeCourse("Simple", false))).course, true);
  const free = await makeCourse("Sans examen", false, "fr", false);
  await tx((r) => learning.enroll(r, U.awa, free.slug)); await tx((r) => learning.finishText(r, U.awa, free.text));
  assert.deepEqual((await q("select status from enrollments where user_id = $1", [U.awa.id])).map((e) => e.status), ["completed", "completed", "completed"]);
  assert.equal((await mine(U.awa)).length, 1);
});

test("Fondateur, puis Vice-président, même s'il est super administrateur", async () => {
  const [c] = await mine(U.awa);
  assert.equal((await certificates.getMissing(q)).length, 4);
  await assert.rejects(decide(U.admin, c.id, "founder"), /fonction incorrecte/);
  await give(U.founder, "founder"); await give(U.child, "child_protection"); await give(U.admin, "administrator");
  await assert.rejects(decide(U.founder, c.id, "founder", "correct"), /Expliquez/);
  assert.equal(await decide(U.founder, c.id, "founder", "correct", "Nom : Marie, pas Mari"), "correction");
  // Correction par l'étudiant, puis renvoi par l'équipe : nouvelle version, accords à redonner.
  await tx((r) => certificates.confirmName(r, U.awa, form(NAME)));
  await tx((r) => certificates.resubmit(r, U.admin, c.id, form({ note: "Nom corrigé" })));
  assert.deepEqual((({ name, revision, status }) => ({ name, revision, status }))((await mine(U.awa))[0]), { name: "Awa Marie Koné", revision: 2, status: "pending_founder" });
  await assert.rejects(decide(U.founder, c.id, "founder", "approve", "", 1), /a changé/);
  assert.equal(await decide(U.founder, c.id, "founder", "approve", "", 2), "pending_president");
  await assert.rejects(decide(U.admin, c.id, "president", "approve", "", 2), /fonction incorrecte/);
  await give(U.admin, "vice_president");
  assert.equal(await certificates.certificatesWaiting(false, true, U.admin.id, q), 1);
  assert.equal(await decide(U.admin, c.id, "president", "approve", "", 2), "approved");
  assert.deepEqual((await certificates.getDecisions(c.id, q)).map((d) => [d.capacity, d.decision, d.revision]), [["Fondateur", "correct", 1], ["Fondateur", "approve", 2], ["Vice-président", "approve", 2]]);
});

test("Signatures : chacun la sienne ; sans les trois, rien n'est délivré", async () => {
  const [c] = await mine(U.awa), sign = (u, slot, o = { consent: "on" }) => tx((r) => certificates.authorizeSignature(r, u, slot, png, form(o)));
  await assert.rejects(sign(U.founder, "founder", {}), /Cochez/);
  await assert.rejects(sign(U.admin, "founder"), /fonction/);
  await sign(U.founder, "founder"); await sign(U.admin, "administrator");
  assert.equal(await pdf.issueReady(U.admin), 0);
  await assert.rejects(pdf.issueCertificate(c.id, U.admin), /trois signatures/);
  assert.equal((await mine(U.awa))[0].status, "approved"); // l'échec n'a rien laissé
  await sign(U.child, "child_protection");
  await assert.rejects(tx((r) => certificates.withdrawSignature(r, U.admin, "child_protection")), /plus active/);
  assert.deepEqual(await certificates.getMissing(q), []);
  assert.equal(await pdf.issueReady(U.admin), 1);
  const [done] = await mine(U.awa);
  assert.match(done.number, /^CF-CERT-\d{4}-000001$/);
  assert.deepEqual((await certificates.getSigned(c.id, q)).map((s) => s.name).sort(), ["Admin", "child", "founder"]);
  const [f] = await q("select mime, data, kind from files where id = $1", [done.file_id]);
  assert.equal(f.kind, "certificate"); assert.equal(Buffer.from(f.data).subarray(0, 5).toString(), "%PDF-");
  assert.match(fileResponse({ name: "x.pdf", mime: f.mime, data: f.data }).headers.get("cache-control"), /no-store/);
  assert.ok((await notes(U.awa)).includes("Votre certificat est prêt"));
  await assert.rejects(pdf.issueCertificate(c.id, U.admin), /pas prêt/);
});

test("Vérification publique, révocation avec motif et nouveau dossier", async () => {
  const [c] = await mine(U.awa), check = () => certificates.checkCertificate("public_id", c.public_id, q);
  assert.deepEqual(Object.keys(await check()).sort(), ["achieved_on", "code", "course", "issued_at", "language", "name", "number", "revoked_at", "status"]); // ni note, ni e-mail
  assert.equal((await certificates.checkCertificate("number", c.number, q)).status, "issued");
  assert.equal(await certificates.checkCertificate("number", "CF-CERT-2026-999999", q), undefined);
  // Le numéro de vérification : unique, tiré au hasard, impossible à changer, recopié comme on veut.
  assert.match(c.code, /^[0-9A-F]{4}(-[0-9A-F]{4}){3}$/);
  assert.equal(certificates.readCode(` ${c.code.toLowerCase().replaceAll("-", " ").replaceAll("0", "o").replaceAll("1", "l")} `), c.code);
  for (const bad of ["", c.number, "A1B2", c.code + "0", "GGGG-GGGG-GGGG-GGGG"]) assert.equal(certificates.readCode(bad), null);
  assert.equal(await certificates.findByCode(c.code, q), c.public_id);
  assert.equal(await certificates.publicFile(c.public_id, q), c.file_id);
  await assert.rejects(q("update certificates set code = '0000-0000-0000-0000' where id = $1", [c.id]), /définitif/);
  await tx((r) => certificates.changeName(r, U.admin, U.awa.id, form({ ...NAME, official_name: "Awa Koné", reason: "Pièce d'identité" })));
  assert.equal((await check()).name, "Awa Marie Koné"); // le nom délivré est figé
  const revoke = (u, comment) => tx((r) => certificates.revoke(r, u, c.id, form({ comment })));
  await assert.rejects(revoke(U.admin, ""), /obligatoire/); await assert.rejects(revoke(U.child, "Erreur de nom"), /fonction/);
  await revoke(U.admin, "Erreur de nom"); // le Vice-président ; le Fondateur le peut aussi
  assert.equal((await check()).status, "revoked"); assert.ok((await check()).revoked_at);
  assert.equal(await certificates.publicFile(c.public_id, q), undefined); // le PDF ne se montre plus
  assert.equal(await certificates.findByCode(c.code, q), c.public_id); // mais la page dit qu'il est révoqué
  assert.equal(await tx((r) => certificates.requestCertificate(r, U.awa, c.enrollment_id)), null); // ne revient pas tout seul
  const next = await tx((r) => certificates.reopen(r, U.admin, c.id)), fresh = await certificates.getCertificate(next, q);
  assert.notEqual(fresh.code, c.code); assert.equal(await certificates.findByCode(fresh.code, q), undefined); // pas encore délivré
  await decide(U.founder, next, "founder"); await decide(U.admin, next, "president");
  assert.match(await pdf.issueCertificate(next, U.founder), /000002$/);
  await tx((r) => certificates.revoke(r, U.founder, next, form({ comment: "Essai du Fondateur" })));
  assert.equal((await certificates.getDecisions(next, q)).at(-1).capacity, "Fondateur");
});

test("Un nom ou un titre très long tient sur la page ; une lettre inconnue est refusée", async () => {
  const m = (await q("select value from settings where key = 'certificate'"))[0].value;
  for (const language of ["fr", "en"]) assert.ok((await pdf.drawCertificate({ language, name: "Marie-Antoinette ".repeat(6).trim(), course: "Une formation au titre vraiment très long ".repeat(3).trim(), achieved_on: "2026-12-31", issued_at: null, number: null, public_id: null, signed: [] }, m, "Children's Fruit")).length > 1000);
  assert.equal(await pdf.printable("Awa Marie Koné N'Guessan"), true); assert.equal(await pdf.printable("Ɖɔ"), false);
});
