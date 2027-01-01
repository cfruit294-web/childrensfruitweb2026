"use server";

import { after } from "next/server";
import { staff } from "@/lib/action";
import * as attempts from "@/lib/attempts";
import * as courses from "@/lib/courses";
import { tx } from "@/lib/db";
import { UserError } from "@/lib/errors";
import { readExcel, readUpload } from "@/lib/files";
import * as media from "@/lib/media";
import { importQuestions } from "@/lib/question-import";
import * as quizzes from "@/lib/quizzes";
import { reader } from "@/lib/form";
import { flushMail } from "@/lib/notify";
import { youtubeId } from "@/lib/video";

const manage = (fn: Parameters<typeof staff>[1]) => staff("courses.manage", fn);
const page = (id: number) => `/gestion/formations/${id}`;

export async function newCourse(fd: FormData) {
  return manage(async (user) => ({ ok: "Formation créée.", go: page(await tx((run) => courses.createCourse(run, user, reader(fd)))) }));
}
export async function editVersion(version: number, rev: string, fd: FormData) {
  return manage(async (user) => { await tx((run) => courses.saveVersion(run, user, version, rev, reader(fd))); return "Présentation enregistrée."; });
}
export async function newChapter(version: number, fd: FormData) {
  return manage(async (user) => { await tx((run) => courses.addChapter(run, user, version, reader(fd))); return "Chapitre ajouté."; });
}
export async function editChapter(id: number, rev: string, fd: FormData) {
  return manage(async (user) => { await tx((run) => courses.saveChapter(run, user, id, rev, reader(fd))); return "Chapitre enregistré."; });
}
export async function newLesson(chapter: number, fd: FormData) {
  return manage(async (user) => { const r = await tx((run) => courses.addLesson(run, user, chapter, reader(fd))); return { ok: "Leçon ajoutée.", go: `${page(r.course)}/lecons/${r.lesson}` }; });
}
export async function editLesson(id: number, rev: string, fd: FormData) {
  return manage(async (user) => { await tx((run) => courses.saveLesson(run, user, id, rev, reader(fd))); return "Leçon enregistrée."; });
}
// YouTube est interrogé avant la transaction : une réponse lente ne bloque pas la base.
export async function newYoutube(lesson: number, fd: FormData) {
  return manage(async (user) => {
    const f = reader(fd), video = await courses.readYoutube(f.text("link", "Lien YouTube", { max: 300, required: true }));
    await tx((run) => courses.addYoutube(run, user, lesson, video, f));
    return "Vidéo ajoutée.";
  });
}
// Vidéo MP4 ou PDF : préparation, envoi direct du navigateur au stockage, puis contrôle.
export async function prepareFile(lesson: number, kind: string, name: string, size: number) {
  const out: { media?: string; urls?: string[] } = {}, state = await manage(async (user) => { Object.assign(out, await media.beginUpload(user, lesson, kind, String(name), size)); return {}; });
  return { ...state, ...out };
}
export async function finishFile(lesson: number, id: string, tags: string[], fd: FormData, replace: number | null = null) {
  return manage(async (user) => { await media.endMedia(user, lesson, id, Array.isArray(tags) ? tags.map(String) : [], reader(fd), await readUpload(fd.get("poster"), { images: true }), replace); after(media.sweepMedia); return replace === null ? "Fichier ajouté." : "Fichier remplacé."; });
}
export async function cancelFile(id: string) {
  return manage(async (user) => { await media.abandonUpload(user, String(id)); return "Envoi annulé."; });
}
export async function newText(lesson: number, fd: FormData) {
  return manage(async (user) => { await tx((run) => courses.addText(run, user, lesson, reader(fd))); return "Texte ajouté."; });
}
export async function editResource(id: number, rev: string, fd: FormData) {
  return manage(async (user) => {
    const f = reader(fd), link = f.raw("link"), before = link ? await courses.videoOf(id) : null, video = before && youtubeId(link) !== before ? await courses.readYoutube(link) : null;
    await tx((run) => courses.saveResource(run, user, id, rev, video, f));
    return "Enregistré.";
  });
}
export async function shift(part: string, id: number, up: boolean) {
  return manage(async () => {
    if (!courses.isPart(part)) throw new UserError("Élément inconnu.");
    await tx((run) => courses.movePart(run, part, id, up));
    return {};
  });
}
export async function remove(part: string, id: number, go?: string) {
  return manage(async (user) => {
    if (!courses.isPart(part)) throw new UserError("Élément inconnu.");
    await tx((run) => courses.removePart(run, user, part, id));
    after(media.sweepMedia);
    return { ok: "Supprimé.", go: go && /^\/gestion\/formations\/\d+$/.test(go) ? go : undefined };
  });
}
const quizPage = (course: number, quiz: number) => `${page(course)}/questionnaires/${quiz}`;
export async function newQuiz(chapter: number) {
  return manage(async (user) => { const r = await tx((run) => quizzes.addQuiz(run, user, chapter)); return { ok: "Questionnaire ajouté.", go: quizPage(r.course, r.quiz) }; });
}
export async function newExam(version: number) {
  return manage(async (user) => { const r = await tx((run) => quizzes.addExam(run, user, version)); return { ok: "Examen ajouté.", go: quizPage(r.course, r.quiz) }; });
}
export async function fillFinal(quiz: number) {
  return manage(async (user) => { const n = await tx((run) => quizzes.fillExam(run, user, quiz)); return n > 1 ? `${n} questions reprises.` : "Une question reprise."; });
}
export async function gradePaper(attempt: number, fd: FormData) {
  return manage(async (user) => { const r = await tx((run) => attempts.gradeAttempt(run, user, attempt, reader(fd))); after(flushMail); return `Correction enregistrée : ${r.score!.toLocaleString("fr-FR")} sur 100.`; });
}
export async function giveAttempt(enrollment: number, quiz: number, fd: FormData) {
  return manage(async (user) => { await tx((run) => attempts.grantAttempt(run, user, enrollment, quiz, reader(fd))); after(flushMail); return "Essai accordé."; });
}
export async function editQuiz(id: number, rev: string, fd: FormData) {
  return manage(async (user) => { await tx((run) => quizzes.saveQuiz(run, user, id, rev, reader(fd))); return "Réglages enregistrés."; });
}
export async function dropQuiz(id: number) {
  return manage(async (user) => ({ ok: "Supprimé.", go: page(await tx((run) => quizzes.removeQuiz(run, user, id))) }));
}
export async function newQuestion(quiz: number, fd: FormData) {
  return manage(async (user) => { await tx((run) => quizzes.addQuestion(run, user, quiz, reader(fd))); return "Question ajoutée."; });
}
export async function editQuestion(quiz: number, id: number, rev: string, fd: FormData) {
  return manage(async (user) => { await tx((run) => quizzes.saveQuestion(run, user, quiz, id, rev, reader(fd))); return "Question enregistrée."; });
}
export async function validateQuestion(quiz: number, id: number, rev: string) {
  return manage(async (user) => { await tx((run) => quizzes.approveQuestion(run, user, quiz, id, rev)); return "Question validée."; });
}
export async function takeQuestion(quiz: number, id: number) {
  return manage(async (user) => { await tx((run) => quizzes.reuseQuestion(run, user, quiz, id)); return "Question reprise."; });
}
export async function leaveQuestion(quiz: number, id: number) {
  return manage(async (user) => { await tx((run) => quizzes.unlinkQuestion(run, user, quiz, id)); return "Question retirée."; });
}
export async function eraseQuestion(id: number) {
  return manage(async (user) => { await tx((run) => quizzes.deleteQuestion(run, user, id)); return "Question supprimée."; });
}
export async function sendQuestions(version: number, fd: FormData) {
  return manage(async (user) => {
    const file = await readExcel(fd.get("file")), { added, known } = await tx((run) => importQuestions(run, user, version, file.data)), same = known ? ` ${known} déjà présente${known > 1 ? "s" : ""}, sans changement.` : "";
    return added ? `${added} question${added > 1 ? "s ajoutées" : " ajoutée"}.${same} Relisez-les, puis réglez les points si besoin.` : `Aucune nouvelle question.${same}`;
  });
}
export async function saveSharing(quiz: number, fd: FormData) {
  return manage(async (user) => { await tx((run) => quizzes.saveShare(run, user, quiz, reader(fd))); return "Répartition enregistrée."; });
}
export async function publish(version: number) {
  return manage(async (user) => { await tx((run) => courses.publishVersion(run, user, version)); return "Formation publiée."; });
}
export async function openVersion(course: number) {
  return manage(async (user) => { await tx((run) => courses.newVersion(run, user, course)); return "Nouvelle version ouverte."; });
}
export async function dropVersion(version: number) {
  return manage(async (user) => { await tx((run) => courses.dropDraft(run, user, version)); after(media.sweepMedia); return "Brouillon abandonné."; });
}
export async function duplicate(course: number) {
  return manage(async (user) => ({ ok: "Formation copiée.", go: page(await tx((run) => courses.duplicateCourse(run, user, course))) }));
}
export async function changeState(course: number, move: string) {
  return manage(async (user) => {
    if (!courses.isMove(move)) throw new UserError("Opération inconnue.");
    await tx((run) => courses.moveCourse(run, user, course, move));
    return "Formation mise à jour.";
  });
}
export async function removeCourse(course: number) {
  return manage(async (user) => { await tx((run) => courses.deleteCourse(run, user, course)); after(media.sweepMedia); return { ok: "Formation supprimée.", go: "/gestion/formations" }; });
}
export async function editCategory(id: number | null, fd: FormData) {
  return manage(async (user) => { await tx((run) => courses.saveCategory(run, user, id, reader(fd))); return "Catégorie enregistrée."; });
}
export async function removeCategory(id: number) {
  return manage(async (user) => { await tx((run) => courses.deleteCategory(run, user, id)); return "Catégorie supprimée."; });
}
