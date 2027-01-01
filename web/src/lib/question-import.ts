import "server-only";
import type { Chapter } from "@/lib/course-types";
import { getTree, lockDraft, log } from "@/lib/courses";
import type { Q } from "@/lib/db";
import { UserError } from "@/lib/errors";
import { toBook, type XCell } from "@/lib/export";
import { reader } from "@/lib/form";
import type { User } from "@/lib/permissions";
import { isWritten, MAX_CHOICES, plainAnswer, QUESTION_KINDS, type QuestionKind } from "@/lib/quiz-types";
import { addExam, addQuestion, addQuiz, getQuestions, getQuizzes, readQuestion } from "@/lib/quizzes";
import { normalize } from "@/lib/video";
import { readXlsx, type CellValue, type Row } from "@/lib/xlsx-read";

const SHEET = "Questions", HEAD = ["Chapitre", "Type", "Question", ...Array.from({ length: MAX_CHOICES }, (_, i) => `Choix ${i + 1}`), "Bonne réponse", "Explication", "Difficulté", "Points"], MAX = 500, SHOWN = 15;
const simple = (s: string) => normalize(s).replace(/[’`]/g, "'").replace(/\s+/g, " ").trim();
const KINDS: Record<string, QuestionKind> = { "choix unique": "single", "choix multiple": "multiple", "choix multiples": "multiple", "vrai/faux": "boolean", "vrai faux": "boolean", ...Object.fromEntries(Object.entries(QUESTION_KINDS).map(([k, t]) => [simple(t), k as QuestionKind])) };
const LEVELS: Record<string, string> = { "": "1", facile: "1", moyenne: "2", moyen: "2", difficile: "3", 1: "1", 2: "2", 3: "3" };
const EXAM = new Set(["examen", "examen final", "exam", "final exam"]);

/** Le modèle à remplir, avec la liste des chapitres de cette formation. */
export function questionTemplate(tree: Pick<Chapter, "title">[], english: boolean): Promise<Uint8Array> {
  const t = (value: string, more: object = {}): XCell => (value ? { value, type: String, ...more } : null), n = (value: number): XCell => ({ value, type: Number }), head = (l: string[]) => l.map((h) => t(h, { fontWeight: "bold", backgroundColor: "#DFF3E8" }));
  const sample = (kind: QuestionKind, body: string, choices: string[], answer: string, why: string, level: string, points: number, place = "1") => [t(place), t(QUESTION_KINDS[kind]), t(body), ...Array.from({ length: MAX_CHOICES }, (_, i) => t(choices[i] ?? "")), t(answer), t(why), t(level), n(points)];
  const guide: [string, string][] = [
    ["Où écrire", `Dans la feuille « ${SHEET} », une question par ligne. La feuille « Exemples » montre chaque type.`],
    ["Chapitre", "Le numéro ou le titre exact du chapitre (voir la feuille « Chapitres »). Écrivez « Examen » pour une question de l'examen final. Les chapitres doivent déjà exister sur le site."],
    ["Type", `${Object.values(QUESTION_KINDS).join(", ")}. Les deux derniers vont seulement dans l'examen : une personne les corrige.`],
    ["Choix 1 à 6", "Pour « Une seule bonne réponse » et « Plusieurs bonnes réponses » : deux choix au moins. Laissez vide pour les autres types."],
    ["Bonne réponse", "Le numéro du choix, par exemple 2. Pour plusieurs réponses : 1 ; 3. Pour vrai ou faux : Vrai, ou Faux. Pour une réponse courte : les réponses acceptées, séparées par un point-virgule."],
    ["Explication", "Facultative. Pour une question ouverte ou un cas pratique, écrivez ici les éléments attendus : c'est obligatoire."],
    ["Difficulté", "Facile, Moyenne ou Difficile. Vide : Facile."], ["Points", "De 1 à 20. Vide : 1."],
    ["À la fin", "Enregistrez au format .xlsx, puis importez le fichier. S'il y a une erreur, rien n'est ajouté et le site indique les lignes à corriger. Une question déjà présente n'est pas ajoutée deux fois."],
    ["Langue", english ? "Cette formation est en anglais : écrivez les questions et les réponses en anglais." : "Cette formation est en français."],
  ];
  const widths = [12, 26, 50, ...Array.from({ length: MAX_CHOICES }, () => 24), 18, 44, 13, 9].map((width) => ({ width }));
  return toBook([
    { sheet: SHEET, data: [head(HEAD)], columns: widths, stickyRowsCount: 1 },
    { sheet: "Lisez-moi", data: guide.map(([a, b]) => [t(a, { fontWeight: "bold", wrap: true }), t(b, { wrap: true })]), columns: [{ width: 20 }, { width: 110 }] },
    { sheet: "Exemples", data: [head(HEAD), sample("single", "Qui est appelé le père de la foi ?", ["Moïse", "Abraham", "David"], "2", "Voir Romains 4.", "Facile", 1), sample("multiple", "Lesquels sont des Évangiles ?", ["Matthieu", "Genèse", "Jean"], "1 ; 3", "", "Moyenne", 2), sample("boolean", "Jonas est un livre de la Bible.", [], "Vrai", "", "Facile", 1), sample("short", "Dans quelle ville Jésus est-il né ?", [], "Bethléem ; Bethléhem", "", "Moyenne", 2), sample("open", "Expliquez ce que veut dire croire.", [], "", "L'étudiant parle de confiance et donne un exemple.", "Difficile", 5, "Examen")], columns: widths, stickyRowsCount: 1 },
    { sheet: "Chapitres", data: [head(["Numéro", "Titre"]), ...tree.map((c, i) => [n(i + 1), t(c.title)]), [t("Examen"), t("Examen final")]], columns: [{ width: 12 }, { width: 80 }], stickyRowsCount: 1 },
  ]);
}

type Line = { row: number; place: number | "exam"; form: FormData; key: string };
/** Un choix désigné par son numéro, sa lettre ou son texte. Un doute est une erreur, jamais une supposition. */
function choiceOf(word: string, choices: string[]): number {
  const w = simple(word), found = new Set<number>();
  if (/^[1-6]$/.test(w) && choices[Number(w) - 1]) found.add(Number(w) - 1);
  if (/^[a-f]$/.test(w) && choices[w.charCodeAt(0) - 97]) found.add(w.charCodeAt(0) - 97);
  choices.forEach((c, i) => { if (c && simple(c) === w) found.add(i); });
  if (found.size > 1) throw new UserError(`la bonne réponse « ${word} » peut désigner deux choix. Écrivez sa lettre, de A à F, ou son texte.`);
  if (!found.size) throw new UserError(`la bonne réponse « ${word} » ne correspond à aucun choix rempli.`);
  return [...found][0];
}
function readLine(cells: CellValue[], at: (name: string) => number, tree: Pick<Chapter, "title">[], english: boolean): Omit<Line, "row"> {
  const get = (name: string) => { const v = cells[at(name)]; return v === true ? (english ? "True" : "Vrai") : v === false ? (english ? "False" : "Faux") : String(v ?? "").replace(/\u0000/g, "").trim(); };
  const where = simple(get("Chapitre")), number = /^\d{1,3}$/.test(where) ? Number(where) - 1 : -1, titles = tree.flatMap((c, i) => (simple(c.title) === where ? [i] : []));
  if (!where) throw new UserError("le chapitre est vide.");
  if (titles.length > 1) throw new UserError("deux chapitres portent ce titre. Écrivez le numéro du chapitre.");
  const place = EXAM.has(where) ? "exam" as const : tree[number] ? number : titles[0];
  if (place === undefined) throw new UserError(`le chapitre « ${get("Chapitre").slice(0, 60)} » n'existe pas dans cette formation.`);
  const kind = KINDS[simple(get("Type"))], f = new FormData(), choices = Array.from({ length: MAX_CHOICES }, (_, i) => get(`Choix ${i + 1}`)), answer = get("Bonne réponse"), level = LEVELS[simple(get("Difficulté"))];
  if (!kind) throw new UserError(`le type « ${get("Type").slice(0, 40)} » n'est pas dans la liste.`);
  if (isWritten(kind) && place !== "exam") throw new UserError("une question ouverte ou un cas pratique va seulement dans l'examen.");
  if (!level) throw new UserError("la difficulté doit être Facile, Moyenne ou Difficile.");
  f.set("kind", kind); f.set("body", get("Question")); f.set("explanation", get("Explication")); f.set("difficulty", level); f.set("points", get("Points") || "1");
  if (kind !== "single" && kind !== "multiple" && choices.some(Boolean)) throw new UserError("ce type de question n'a pas de choix. Videz les colonnes « Choix ».");
  if (!isWritten(kind) && !answer) throw new UserError("la bonne réponse est vide.");
  if (kind === "single" || kind === "multiple") {
    choices.forEach((c, i) => f.set(`choice_${i}`, c));
    if (kind === "single") f.set("right", "abcdef"[choiceOf(answer, choices)]);
    else for (const w of answer.split(/[;,]/).map((s) => s.trim()).filter(Boolean)) f.set(`right_${"abcdef"[choiceOf(w, choices)]}`, "on");
  } else if (kind === "boolean") {
    const yes = ["vrai", "true", "v"].includes(simple(answer));
    if (!yes && !["faux", "false", "f"].includes(simple(answer))) throw new UserError("la bonne réponse doit être Vrai ou Faux.");
    f.set("right", yes ? "a" : "b");
  } else if (kind === "short") f.set("accepted", answer.split(";").map((s) => s.trim()).filter(Boolean).join("\n"));
  return { place, form: f, key: `${place}|${plainAnswer(readQuestion(reader(f), { exam: place === "exam", language: english ? "en" : "fr" }).body)}` };
}
/** Tout ou rien. Toutes les erreurs sont dites en une fois, avec leur ligne Excel. */
export async function importQuestions(run: Q, user: User, version: number, data: Uint8Array): Promise<{ added: number; known: number }> {
  let rows: Row[] | null;
  try { rows = readXlsx(data).sheet(SHEET); } catch { throw new UserError("Ce fichier ne se lit pas. Enregistrez-le au format Excel .xlsx, sans mot de passe, puis réessayez."); }
  if (!rows) throw new UserError(`La feuille « ${SHEET} » est introuvable. Utilisez le modèle du site.`);
  const v = await lockDraft(run, version), tree = await getTree(version, run), names = (rows[0]?.cells ?? []).map((c) => simple(String(c ?? ""))), at = (name: string) => names.indexOf(simple(name)), lost = HEAD.filter((h) => at(h) < 0);
  if (lost.length) throw new UserError(`Il manque une colonne : ${lost.join(", ")}. Utilisez le modèle du site, sans changer la première ligne.`);
  const full = rows.slice(1).filter((r) => HEAD.some((h) => String(r.cells[at(h)] ?? "").trim())), errors: string[] = [], lines: Line[] = [], seen = new Map<string, number>();
  if (!full.length) throw new UserError(`La feuille « ${SHEET} » est vide.`);
  if (full.length > MAX) throw new UserError(`Ce fichier a ${full.length} questions. Importez-en ${MAX} au plus à la fois.`);
  for (const r of full) try {
    const line = { row: r.n, ...readLine(r.cells, at, tree, v.language === "en") }, twin = seen.get(line.key);
    if (twin) throw new UserError(`même question qu'à la ligne ${twin}.`);
    seen.set(line.key, r.n); lines.push(line);
  } catch (e) { if (!(e instanceof UserError)) throw e; errors.push(`Ligne ${r.n} : ${e.message}`); }
  if (errors.length) throw new UserError([`Rien n'a été ajouté. ${errors.length > 1 ? `${errors.length} lignes sont` : "Une ligne est"} à corriger dans le fichier :`, ...errors.slice(0, SHOWN), ...(errors.length > SHOWN ? [`Et ${errors.length - SHOWN} autres.`] : [])].join("\n"));

  const quizzes = await getQuizzes(version, run), places = new Map<Line["place"], number>(), known = new Set<string>();
  for (const place of new Set(lines.map((l) => l.place))) {
    const z = quizzes.find((x) => (place === "exam" ? x.kind === "exam" : x.chapter_id === tree[place].id));
    for (const u of z ? await getQuestions(z.id, run) : []) known.add(`${place}|${plainAnswer(u.body)}`);
    if (z) places.set(place, z.id);
  }
  const fresh = lines.filter((l) => !known.has(l.key));
  for (const l of fresh) {
    if (!places.has(l.place)) places.set(l.place, (l.place === "exam" ? await addExam(run, user, version) : await addQuiz(run, user, tree[l.place].id)).quiz);
    await addQuestion(run, user, places.get(l.place)!, reader(l.form));
  }
  if (fresh.length) await log(run, user, v.course_id, "questions importées depuis Excel", { ajoutées: fresh.length, "déjà présentes": lines.length - fresh.length });
  return { added: fresh.length, known: lines.length - fresh.length };
}
