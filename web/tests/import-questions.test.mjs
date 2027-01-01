// Import des questions depuis Excel : le modèle du site, rempli puis relu par le vrai code. npm test
import assert from "node:assert/strict";
import { before, test } from "node:test";
import { fields, openBase } from "./site.mjs";

const courses = await import("../src/lib/courses.ts"), quizzes = await import("../src/lib/quizzes.ts"), { importQuestions, questionTemplate } = await import("../src/lib/question-import.ts"), { toBook } = await import("../src/lib/export.ts"), { readXlsx } = await import("../src/lib/xlsx-read.ts"), { reader } = await import("../src/lib/form.ts");
const HEAD = ["Chapitre", "Type", "Question", "Choix 1", "Choix 2", "Choix 3", "Choix 4", "Choix 5", "Choix 6", "Bonne réponse", "Explication", "Difficulté", "Points"];
let q, tx, admin;
before(async () => { ({ q, tx } = await openBase()); [admin] = await q("insert into users (email, name, password_hash, role, email_verified_at) values ('a@b.test', 'A', 'x', 'super_admin', now()) returning id, name, role"); });
const form = (o) => fields(reader, o), cell = (v) => (v === "" || v === undefined ? null : { value: v, type: v.constructor });
const book = (rows, head = HEAD, sheet = "Questions") => toBook([{ sheet, data: [head, ...rows].map((r) => r.map(cell)), columns: [] }]);
const row = (o) => { const x = { c: 1, t: "Une seule bonne réponse", q: "Qui ?", a: ["Paul", "Pierre"], r: 2, e: "", d: "", p: "", ...o }; return [x.c, x.t, x.q, ...Array.from({ length: 6 }, (_, i) => x.a[i] ?? ""), x.r, x.e, x.d, x.p]; };
async function course(language = "fr") {
  const id = await tx((r) => courses.createCourse(r, admin, form({ title: "Foi" }))), [v] = await courses.getVersions(id, q);
  await tx((r) => courses.saveVersion(r, admin, v.id, v.rev, form({ title: "Foi", summary: "R", level: "beginner", language })));
  for (const t of ["La foi", "La prière"]) await tx((r) => courses.addChapter(r, admin, v.id, form({ title: t })));
  return v.id;
}
const send = async (v, rows, ...more) => { const data = await book(rows, ...more); return tx((r) => importQuestions(r, admin, v, data)); };
const all = async (v) => Promise.all((await quizzes.getQuizzes(v, q)).map(async (z) => ({ kind: z.kind, asked: z.question_count, list: await quizzes.getQuestions(z.id, q) })));

test("Tous les types : questionnaires et examen créés, réponses, difficulté et points exacts", async () => {
  const v = await course(), r = await send(v, [row({ d: "Difficile", p: 5, e: "Car" }), row({ c: "la  PRIERE", t: "plusieurs bonnes réponses", q: "Lesquels ?", a: ["Un", "Deux", "Trois"], r: "1 ; C" }), row({ t: "Vrai ou faux", q: "Vrai ?", a: [], r: false }), row({ t: "Réponse courte", q: "Mot ?", a: [], r: "Jésus ; Le Christ" }), row({ c: "Examen", t: "Question ouverte", q: "Pourquoi ?", a: [], r: "", e: "Attendu", p: 10 }), Array(13).fill("")]);
  assert.deepEqual(r, { added: 5, known: 0 });
  const [a, b, x] = await all(v);
  assert.deepEqual([a.asked, b.asked, x.kind, x.asked], [3, 1, "exam", 1]);
  assert.deepEqual(a.list.map((u) => [u.kind, u.answer, u.points, u.difficulty, u.status, u.origin]), [["single", "b", 5, 3, "approved", "human"], ["boolean", "b", 1, 1, "approved", "human"], ["short", ["Jésus", "Le Christ"], 1, 1, "approved", "human"]]);
  assert.deepEqual([b.list[0].answer, x.list[0].points, x.list[0].explanation], [["a", "c"], 10, "Attendu"]);
});
test("Deux imports du même fichier : aucun doublon", async () => {
  const v = await course(), rows = [row(), row({ q: "Autre ?" })];
  await send(v, rows);
  assert.deepEqual(await send(v, [...rows, row({ q: "Trois ?" })]), { added: 1, known: 2 });
  assert.equal((await all(v))[0].list.length, 3);
});
test("Une seule erreur : rien n'est ajouté, et chaque ligne fausse est nommée", async () => {
  const v = await course(), bad = [[{ c: 9 }, /Ligne 3 : le chapitre « 9 »/], [{ c: "" }, /chapitre est vide/], [{ t: "Dessin" }, /type « Dessin »/], [{ r: 5 }, /aucun choix/], [{ r: "" }, /bonne réponse est vide/], [{ a: ["Paul"], r: 1 }, /deux choix/], [{ a: ["2", "Pierre"], r: 2 }, /deux choix\. Écrivez sa lettre/], [{ p: 21 }, /entre 1 et 20/], [{ p: 1.5 }, /entre 1 et 20/], [{ d: "Dure" }, /difficulté/], [{ t: "Question ouverte", a: [], e: "x" }, /seulement dans l'examen/], [{ c: "Examen", t: "Cas pratique", a: [], r: "" }, /Éléments attendus/], [{ t: "Vrai ou faux", a: [], r: "Oui" }, /Vrai ou Faux/], [{ t: "Vrai ou faux" }, /pas de choix/], [{ q: "Bonne ?" }, /même question qu'à la ligne 2/], [{ q: "" }, /obligatoire/], [{ q: "x".repeat(1001) }, /1000 caractères/]];
  for (const [o, m] of bad) await assert.rejects(send(v, [row({ q: "Bonne ?" }), row(o)]), m);
  assert.equal((await all(v)).length, 0);
  await assert.rejects(send(v, Array.from({ length: 20 }, (_, i) => row({ q: `Q${i}`, c: 9 }))), /20 lignes[^]*Et 5 autres/);
});
test("Fichier inattendu : refus clair", async () => {
  const v = await course(), raw = (d) => tx((r) => importQuestions(r, admin, v, d));
  await assert.rejects(raw(new Uint8Array([0x50, 0x4b, 3, 4, 0, 0])), /ne se lit pas/);
  await assert.rejects(send(v, [], HEAD, "Autre"), /introuvable/);
  await assert.rejects(send(v, [row()], HEAD.slice(0, 12)), /Il manque une colonne : Points/);
  await assert.rejects(send(v, []), /est vide/);
  await assert.rejects(send(v, Array.from({ length: 501 }, (_, i) => row({ q: `Q${i}` }))), /500 au plus/);
});
test("Le modèle du site se relit : ses exemples s'importent, et une version publiée est refusée", async () => {
  const v = await course("en"), file = readXlsx(await questionTemplate(await courses.getTree(v, q), true)), samples = file.sheet("Exemples").slice(1).map((r) => Array.from({ length: 13 }, (_, i) => r.cells[i] ?? ""));
  assert.deepEqual(file.sheet("Questions")[0].cells, HEAD);
  assert.equal(file.sheet("Chapitres")[2].cells[1], "La prière");
  await assert.rejects(tx(async (r) => importQuestions(r, admin, v, await questionTemplate([], true))), /est vide/);
  assert.equal((await send(v, samples)).added, 5);
  assert.deepEqual((await all(v))[0].list.find((u) => u.kind === "boolean").choices.map((c) => c.text), ["True", "False"]);
  for (const c of await courses.getTree(v, q)) { const { lesson } = await tx((r) => courses.addLesson(r, admin, c.id, form({ title: "L" }))); await tx((r) => courses.addText(r, admin, lesson, form({ title: "T", body: "mot", required: "on" }))); }
  await tx((r) => courses.publishVersion(r, admin, v));
  await assert.rejects(send(v, samples), /publiée/);
});
