import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Fragment } from "react";
import { ActionForm } from "@/components/dons/action-form";
import { Check, Field } from "@/components/dons/fields";
import { QuestionFields } from "@/components/gestion/question-fields";
import { requirePermission } from "@/lib/auth";
import { getCourse, getVersions } from "@/lib/courses";
import { answerText, DIFFICULTIES, isWritten, QUESTION_KINDS, type Question } from "@/lib/quiz-types";
import { getBank, getQuestions, getQuizzes } from "@/lib/quizzes";
import { checkQuiz } from "@/lib/quiz-check";
import { plural } from "@/lib/video";
import { dropQuiz, fillFinal, editQuestion, editQuiz, eraseQuestion, leaveQuestion, newQuestion, takeQuestion, validateQuestion } from "../../../actions";

export const metadata: Metadata = { title: "Questionnaire" };
const Line = ({ u }: { u: Question }) => <><p className="meta">{QUESTION_KINDS[u.kind]}, {DIFFICULTIES[u.difficulty].toLowerCase()}, {plural(u.points, "point")}</p><p>{isWritten(u.kind) ? "Corrigée par une personne." : `Réponse : ${answerText(u.choices, u.answer)}`}</p></>;
export default async function Page({ params }: { params: Promise<{ id: string; quiz: string }> }) {
  await requirePermission("courses.manage");
  const { id, quiz } = await params, course = /^\d{1,12}$/.test(id) ? await getCourse(Number(id)) : undefined;
  if (!course) notFound();
  const [v] = await getVersions(course.id), here = `/gestion/formations/${course.id}`;
  if (v.status !== "draft") redirect(here);
  const z = (await getQuizzes(v.id)).find((x) => String(x.id) === quiz);
  if (!z) notFound();
  const [questions, bank] = await Promise.all([getQuestions(z.id), getBank(course.id, z.id, z.kind === "exam")]), notices = checkQuiz(z, questions), exam = z.kind === "exam", english = v.language === "en";
  return (
    <><p><Link href={here}>← {v.title}</Link></p><h1>{z.title}</h1>
      <p className="meta">{plural(questions.length, "question")}. L&apos;étudiant en reçoit {Math.min(z.question_count, questions.length)}. Il faut {z.pass_score} sur 100 pour réussir.{z.minutes ? ` Durée : ${z.minutes} min.` : ""}</p>
      {exam && <p className="meta">L&apos;examen s&apos;ouvre quand toutes les leçons et tous les questionnaires obligatoires sont terminés.</p>}
      <p><Link className="btn btn-outline btn-sm" href={`${here}/repartition#quiz-${z.id}`}>Répartir les questions et les points</Link></p>
      {questions.length > 0 && <section className="panel" id="verification"><h2>Contrôle automatique</h2>
        {notices.length ? <ul>{notices.map((n) => <li key={n.text}>{n.question ? <a href={`#qu-${n.question}`}>{n.text}</a> : n.text}</li>)}</ul> : <p className="meta">Rien à signaler.</p>}</section>}
      <h2>Questions</h2>
      {z.pending > 0 && <p className="panel">{plural(z.pending, "question")} à valider. Une IA {z.pending > 1 ? "les a proposées" : "l'a proposée"} : relisez, corrigez si besoin, puis validez. La formation ne se publie pas avant.</p>}
      {!questions.length && <p className="panel meta">Aucune question pour l&apos;instant.</p>}
      {exam && <ActionForm action={fillFinal.bind(null, z.id)} submit="Reprendre les questions des questionnaires" className="" button="btn btn-outline btn-sm" />}
      {questions.map((u, i) => <section className="panel" key={u.id} aria-labelledby={`qu-${u.id}`}><h3 id={`qu-${u.id}`}>{i + 1}. {u.body}</h3>{u.status === "draft" && <p><span className="badge">À valider</span></p>}<Line u={u} />{u.explanation && <p className="meta">{isWritten(u.kind) ? "Éléments attendus" : "Explication"} : {u.explanation}</p>}{u.source && <p className="meta">Source : {u.source}</p>}
        {u.status === "draft" && <ActionForm action={validateQuestion.bind(null, z.id, u.id, u.rev)} submit="Valider" className="" button="btn btn-green btn-sm" label={`Valider « ${u.body} »`} />}
        <details><summary>Modifier</summary><ActionForm action={editQuestion.bind(null, z.id, u.id, u.rev)} submit="Enregistrer" button="btn btn-green btn-sm"><Fragment key={u.rev}><QuestionFields question={u} exam={exam} english={english} /></Fragment></ActionForm></details>
        <ActionForm action={leaveQuestion.bind(null, z.id, u.id)} submit={exam ? "Retirer de l'examen" : "Retirer du questionnaire"} className="" button="btn btn-outline btn-sm" confirm="Retirer cette question ? Elle reste dans la réserve de la formation." /></section>)}
      <details className="panel fold" open={!questions.length}><summary>Ajouter une question</summary><ActionForm action={newQuestion.bind(null, z.id)} submit="Ajouter la question" clear><QuestionFields exam={exam} english={english} /></ActionForm></details>
      {bank.length > 0 && <details className="panel fold"><summary>Réserve de questions ({bank.length})</summary><p className="meta">Les autres questions de cette formation.</p>
        {bank.map((u) => <section key={u.id} className="k-bank"><h3>{u.body}</h3><Line u={u} /><div className="actions"><ActionForm action={takeQuestion.bind(null, z.id, u.id)} submit="Reprendre ici" className="" button="btn btn-green btn-sm" label={`Reprendre ici « ${u.body} »`} />
          {!u.used && <ActionForm action={eraseQuestion.bind(null, u.id)} submit="Supprimer" className="" button="btn btn-outline btn-sm" label={`Supprimer « ${u.body} »`} confirm="Supprimer définitivement cette question ?" />}</div></section>)}</details>}
      <details className="panel fold"><summary>Réglages {exam ? "de l'examen" : "du questionnaire"}</summary><ActionForm action={editQuiz.bind(null, z.id, z.rev)} submit="Enregistrer les réglages"><Fragment key={z.rev}>
        <Field label="Titre" name="title" required maxLength={150} defaultValue={z.title} />
        <Field label="Nombre de questions posées" name="question_count" type="number" min={1} max={Math.max(1, z.total)} required defaultValue={z.question_count} hint="Avec moins de questions que la liste et l'ordre au hasard, chaque essai est différent." />
        <Field label="Note pour réussir, sur 100" name="pass_score" type="number" min={1} max={100} required defaultValue={z.pass_score} />
        <Field label="Durée en minutes" name="minutes" type="number" min={1} max={600} defaultValue={z.minutes ?? ""} hint="Vide : sans limite de temps. À la fin du temps, la copie est rendue toute seule." />
        <Field label="Nombre d'essais" name="max_attempts" type="number" min={1} max={100} defaultValue={z.max_attempts ?? ""} hint="Vide : sans limite. Un étudiant qui épuise ses essais reste bloqué, sauf si l'équipe lui en accorde un de plus depuis la page des résultats." />
        <Field label="Attente entre deux essais, en heures" name="wait_hours" type="number" min={0} max={720} defaultValue={z.wait_hours} />
        <Check label="Questions et choix dans un ordre au hasard" name="shuffle" defaultChecked={z.shuffle} />{!exam && <Check label="Obligatoire pour terminer la formation" name="required" defaultChecked={z.required} />}</Fragment></ActionForm>
        <ActionForm action={dropQuiz.bind(null, z.id)} submit={exam ? "Supprimer cet examen" : "Supprimer ce questionnaire"} className="" button="btn btn-outline btn-sm" confirm={`Supprimer « ${z.title} » ? Ses questions restent dans la réserve.`} /></details></>
  );
}
