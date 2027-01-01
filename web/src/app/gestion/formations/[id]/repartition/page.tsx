import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ActionForm } from "@/components/dons/action-form";
import { ShareForm } from "@/components/gestion/share-form";
import { DataTable, Fold } from "@/components/gestion/ui";
import { requirePermission } from "@/lib/auth";
import { getCourse, getTree, getVersions } from "@/lib/courses";
import { checkQuiz, totalPoints } from "@/lib/quiz-check";
import { getQuestions, getQuizzes, shareState } from "@/lib/quizzes";
import { plural } from "@/lib/video";
import { sendQuestions } from "../../actions";

export const metadata: Metadata = { title: "Questions et points" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("courses.manage");
  const { id } = await params, course = /^\d{1,12}$/.test(id) ? await getCourse(Number(id)) : undefined;
  if (!course) notFound();
  const [v] = await getVersions(course.id), here = `/gestion/formations/${course.id}`;
  if (v.status !== "draft") redirect(here);
  const [tree, quizzes] = await Promise.all([getTree(v.id), getQuizzes(v.id)]), order = (chapter: number | null) => (chapter ? tree.findIndex((c) => c.id === chapter) : tree.length);
  const list = await Promise.all(quizzes.toSorted((a, b) => order(a.chapter_id) - order(b.chapter_id)).map(async (z) => { const questions = await getQuestions(z.id); return { z, questions, notices: checkQuiz(z, questions).length }; }));
  const places = list.map(({ z }) => [z.id, z.title] as [number, string]);
  return (
    <><p><Link href={here}>← {v.title}</Link></p><h1>Questions et points</h1>
      <p className="meta">La note est sur 100 : chaque question compte selon sa part des points. Une question reprise dans l&apos;examen garde partout les mêmes points et la même difficulté.</p>
      <DataTable label="Vue d'ensemble" empty="Aucun questionnaire. Importez un fichier Excel, ou ajoutez-en un depuis un chapitre." head={["Questionnaire", "Questions posées", "Points", "Faciles, moyennes, difficiles", "Pour réussir", "Contrôle"]} rows={list.map(({ z, questions, notices }) => ({ key: z.id, cells: [
        <a key="t" href={`#quiz-${z.id}`}>{z.title}</a>, `${Math.min(z.question_count, questions.length)} sur ${questions.length}`, totalPoints(questions), [1, 2, 3].map((d) => questions.filter((u) => u.difficulty === d).length).join(", "), `${z.pass_score} sur 100`,
        <Link key="v" href={`${here}/questionnaires/${z.id}#verification`}>{!questions.length ? "Vide" : notices ? plural(notices, "remarque") : "Rien à signaler"}</Link>] }))} />
      <Fold title="Importer des questions depuis Excel" open={!list.some((x) => x.questions.length)}>
        {tree.length ? <><p>Téléchargez le modèle, écrivez une question par ligne, puis envoyez le fichier. Le questionnaire d&apos;un chapitre et l&apos;examen se créent tout seuls. Rien ne paraît sur le site avant la publication.</p>
          <p><a className="btn btn-outline btn-sm" href={`${here}/modele`} download>Télécharger le modèle Excel</a></p>
          <ActionForm action={sendQuestions.bind(null, v.id)} submit="Importer les questions" clear><label>Fichier Excel (.xlsx)<input type="file" name="file" accept=".xlsx" required /><small>4 Mo et 500 questions au maximum.</small></label></ActionForm></>
          : <p className="note note-warn">Ajoutez d&apos;abord les chapitres de la formation.</p>}</Fold>
      {list.map(({ z, questions }) => <section className="panel" key={z.id} id={`quiz-${z.id}`}><div className="k-row"><h2>{z.title}</h2><Link className="btn btn-outline btn-sm" href={`${here}/questionnaires/${z.id}`}>Questions et réponses</Link></div>
        {questions.length ? <ShareForm quiz={z.id} state={shareState(questions)} here={here} questions={questions.map(({ id, kind, body, difficulty, points, status }) => ({ id, kind, body, difficulty, points, status }))} places={places} /> : <p className="meta">Aucune question pour l&apos;instant.</p>}</section>)}</>
  );
}
