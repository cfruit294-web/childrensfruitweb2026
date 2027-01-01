import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { after } from "next/server";
import { ActionForm } from "@/components/dons/action-form";
import { Area, Badge, Field } from "@/components/dons/fields";
import { DataTable, Facts, stamp, text, type Search } from "@/components/gestion/ui";
import { closeLate, getAttempts, getGrants, getQuiz, getResult, getStaffPaper, type StaffAttempt } from "@/lib/attempts";
import { requirePermission } from "@/lib/auth";
import { getCourse } from "@/lib/courses";
import { one, tx } from "@/lib/db";
import { flushMail } from "@/lib/notify";
import { answerText, isWritten } from "@/lib/quiz-types";
import { getQuizzes } from "@/lib/quizzes";
import { giveAttempt, gradePaper } from "../../../actions";

export const metadata: Metadata = { title: "Résultats d'un étudiant" };
const mark = (n: number) => n.toLocaleString("fr-FR", { maximumFractionDigits: 2 });
const State = ({ a }: { a: StaffAttempt }) => a.status === "graded" ? <Badge status={a.passed ? "verified" : "rejected"}>{a.passed ? "Réussi" : "Non réussi"}</Badge> : a.status === "submitted" ? <Badge status="submitted">À corriger</Badge> : <Badge status="draft">En cours</Badge>;
export default async function Page({ params, searchParams }: { params: Promise<{ id: string; inscription: string }>; searchParams: Promise<Search> }) {
  const user = await requirePermission("courses.manage");
  const { id, inscription } = await params, course = /^\d{1,12}$/.test(id) && /^\d{1,15}$/.test(inscription) ? await getCourse(Number(id)) : undefined, enrollment = Number(inscription);
  if (!course || !(await getResult(course.id, enrollment))) notFound();
  if (await tx((run) => closeLate(run, { enrollment }))) after(flushMail);
  const [r, attempts, grants, seat] = await Promise.all([getResult(course.id, enrollment), getAttempts(enrollment), getGrants(enrollment), one<{ version_id: number; user_id: number }>("select version_id, user_id from enrollments where id = $1", [enrollment])]);
  const quizzes = await getQuizzes(seat!.version_id), title = (quiz: number) => quizzes.find((z) => z.id === quiz)?.title ?? "", here = `/gestion/formations/${course.id}/resultats`, copy = text(await searchParams, "copie"), open = attempts.find((a) => String(a.id) === copy);
  const lines = open && open.status !== "in_progress" ? await getStaffPaper(enrollment, open.id) : [], self = seat!.user_id === user.id, grading = open?.status === "submitted" && !self;
  const views = r!.status === "active" && !self ? (await Promise.all(quizzes.map((z) => getQuiz(enrollment, z.id)))).filter((z) => z && !z.passed && z.left === 0 && z.attempts[0]?.status === "graded") : [];
  const paper = lines.map((l) => <section className="panel" key={l.position}><h3>{l.position}. {l.question.body}</h3><p className="e-text">Réponse : {answerText(l.question.choices, l.answer)}</p>
    {!isWritten(l.kind) && <p className="meta">Bonne réponse : {answerText(l.question.choices, l.correction.answer)}</p>}{l.correction.explanation && <p className="meta e-text">{isWritten(l.kind) ? "Éléments attendus" : "Explication"} : {l.correction.explanation}</p>}
    {grading && isWritten(l.kind) ? <><Field label={`Points, de 0 à ${l.points}`} name={`p${l.position}`} type="number" min={0} max={l.points} step="0.25" required /><Area label="Commentaire pour l'étudiant (facultatif)" name={`c${l.position}`} rows={2} /></>
      : l.awarded !== null && <p><strong>{mark(l.awarded)} sur {l.points}</strong></p>}{!grading && l.comment && <p className="e-text">Commentaire : {l.comment}</p>}</section>);
  return (
    <><p><Link href={here}>← Étudiants et résultats</Link></p><div className="head"><h1>{r!.name}</h1><Link className="btn btn-outline btn-sm" href={`/gestion/formations/etudiants/${r!.user_id}`}>Fiche de l&apos;étudiant</Link></div>
      <section className="panel"><Facts rows={[["E-mail", r!.email], ["Inscription", stamp(r!.enrolled_at)], ["Version suivie", String(r!.version)], ["Étapes obligatoires terminées", `${r!.done} sur ${r!.required}`], ["Formation terminée", r!.completed_at && stamp(r!.completed_at)], ["Meilleure note à l'examen", r!.best !== null && `${mark(r!.best)} sur 100`]]} /></section>
      <h2>Copies</h2>
      <DataTable label="Copies" head={["Épreuve", "Essai", "Rendue", "Note", "État", ""]} empty="Aucune copie pour l'instant." rows={attempts.map((a) => ({ key: a.id, cells: [title(a.quiz_id), a.number, a.submitted_at ? stamp(a.submitted_at) : "", a.score === null ? "" : `${mark(a.score)} sur 100`, <State key="e" a={a} />, a.status !== "in_progress" && <Link key="v" href={`${here}/${enrollment}?copie=${a.id}#copie`} aria-label={`Voir la copie : ${title(a.quiz_id)}, essai ${a.number}`}>{a.status === "submitted" && !self ? "Corriger" : "Voir"}</Link>] }))} />
      {open && lines.length > 0 && <div id="copie"><h2>{title(open.quiz_id)}, essai {open.number}</h2>{open.grader && <p className="meta">Corrigé par {open.grader}, le {stamp(open.graded_at!)}.</p>}
        {open.status === "submitted" && self && <p className="note note-warn">C&apos;est votre propre copie : une autre personne doit la corriger.</p>}
        {grading ? <ActionForm key={open.id} action={gradePaper.bind(null, open.id)} submit="Enregistrer la correction" confirm="Enregistrer cette correction ? Elle est définitive, et l'étudiant est prévenu.">{paper}</ActionForm> : paper}</div>}
      {views.map((z) => <section className="panel" key={z!.id}><h2>Accorder un essai de plus</h2><p>{r!.name} a utilisé tous ses essais pour « {z!.title} ».</p><ActionForm key={z!.attempts.length} action={giveAttempt.bind(null, enrollment, z!.id)} submit="Accorder un essai" confirm="Accorder un essai de plus ? L'étudiant est prévenu."><Area label="Raison" name="reason" rows={2} maxLength={300} required /></ActionForm></section>)}
      {grants.length > 0 && <section className="panel"><h2>Essais accordés</h2><ul>{grants.map((g) => <li key={g.id}>{title(g.quiz_id)}, par {g.by}, le {stamp(g.created_at)}. Raison : {g.reason}</li>)}</ul></section>}</>
  );
}
