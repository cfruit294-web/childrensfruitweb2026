import { getSay } from "@/lib/lang-server";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { after } from "next/server";
import { beginQuiz } from "@/app/[lang]/(site)/formations/actions";
import { ActionForm } from "@/components/dons/action-form";
import { QuizPaper } from "@/components/formations/quiz-paper";
import { courseLang, openRoom, Room } from "@/components/formations/room";
import { closeLate, getPaper, getQuiz } from "@/lib/attempts";
import { formatMinutes } from "@/lib/course-types";
import { tx } from "@/lib/db";
import { flushMail } from "@/lib/notify";
import { answerText, isWritten } from "@/lib/quiz-types";
import { counted, markText, speak, whenText } from "@/lib/learn-text";

export async function generateMetadata(): Promise<Metadata> {
  const say = await getSay();
  return { title: say("Questionnaire", "Quiz"), robots: { index: false, follow: false } };
}
export default async function Page({ params }: { params: Promise<{ slug: string; quiz: string }> }) {
  const { slug, quiz } = await params, path = `/questionnaire/${quiz}`;
  if (!/^\d{1,15}$/.test(quiz)) notFound();
  let room = await openRoom(slug, path);
  if (room.step.state === "locked") return <Room room={room}>{null}</Room>;
  // Une copie dont le temps est écoulé est rendue avant l'affichage.
  if (await tx((run) => closeLate(run, { enrollment: room.enrollment }))) { after(flushMail); room = await openRoom(slug, path); }
  const z = await getQuiz(room.enrollment, Number(quiz));
  if (!z) notFound();
  const lang = await courseLang(room.course), say = speak(lang), count = counted(lang), mark = (n: number) => markText(lang, n), when = (d: Date) => whenText(lang, d), answered = (choices: Parameters<typeof answerText>[0], a: Parameters<typeof answerText>[1]) => (a === null ? say("Pas de réponse", "No answer") : answerText(choices, a, say(" ou ", " or ")));
  const exam = z.kind === "exam", current = z.attempts.find((a) => a.status === "in_progress"), shown = current ?? z.attempts.find((a) => a.passed) ?? z.attempts[0], pending = shown?.status === "submitted", lines = shown ? await getPaper(shown.id) : [];
  return (
    <Room room={room}>
      {current ? <><p className="meta">{say("Essai", "Attempt")} {current.number}. {count(lines.length, "question", "question")}. {say(`Il faut ${z.pass_score} sur 100 pour réussir.`, `You need ${z.pass_score} out of 100 to pass.`)}</p><QuizPaper key={current.id} attempt={current.id} seconds={current.seconds} lang={lang} lines={lines.map(({ position, kind, points, question, answer }) => ({ position, kind, points, question, answer }))} /></> : <>
        {shown ? <section className="panel"><h2>{say("Votre résultat", "Your result")}</h2>{pending ? <p className="note note-warn" role="status"><strong>{say("Copie rendue.", "Paper handed in.")}</strong> {say("Une personne de l'équipe corrige vos réponses rédigées. Vous recevrez une notification.", "A member of our team is marking your written answers. You will receive a notification.")}</p>
          : <p className={`note ${z.passed ? "note-ok" : "note-warn"}`} role="status"><strong>{mark(shown.score ?? 0)} {say("sur", "out of")} 100.</strong> {z.passed ? (room.ended ? say("Bravo, vous avez terminé cette formation.", "Well done, you have completed this course.") : exam ? say("Examen réussi.", "Exam passed.") : say("Questionnaire réussi.", "Quiz passed.")) : say(`Il faut ${z.pass_score} pour réussir.`, `You need ${z.pass_score} to pass.`)}</p>}</section>
          : <section className="panel"><h2>{say("Avant de commencer", "Before you start")}</h2><ul><li>{count(z.question_count, "question", "question")}</li><li>{say(`Il faut ${z.pass_score} sur 100 pour réussir.`, `You need ${z.pass_score} out of 100 to pass.`)}</li>{z.minutes && <li>{say(`Vous avez ${formatMinutes(z.minutes)}. Le temps commence dès que vous ouvrez l'épreuve et ne s'arrête pas, même si vous quittez la page.`, `You have ${formatMinutes(z.minutes)}. The time starts when you open the paper and does not stop, even if you leave the page.`)}</li>}
            <li>{z.max_attempts === null ? say("Vous pouvez recommencer autant de fois que nécessaire.", "You can try as many times as you need.") : say(`Vous avez droit à ${count(z.max_attempts, "essai", "attempt")}.`, `You have ${count(z.max_attempts, "essai", "attempt")}.`)}</li>{z.wait_hours > 0 && <li>{say(`Entre deux essais, il faut attendre ${count(z.wait_hours, "heure", "hour")}.`, `You must wait ${count(z.wait_hours, "heure", "hour")} between two attempts.`)}</li>}<li>{say("Vos réponses s'enregistrent au fur et à mesure. Si la connexion coupe, revenez sur cette page pour continuer.", "Your answers are saved as you go. If the connection drops, come back to this page to continue.")}</li><li>{exam ? say("Cet examen termine la formation.", "This exam completes the course.") : z.required ? say("Ce questionnaire est obligatoire.", "This quiz is required.") : say("Ce questionnaire est facultatif.", "This quiz is optional.")}</li></ul></section>}
        {!z.passed && !pending && (z.left === 0 ? <p className="note note-warn">{say("Vous avez utilisé tous vos essais. Contactez notre équipe.", "You have used all your attempts. Please contact our team.")}</p> : z.wait ? <p className="note note-warn">{say(`Prochain essai possible le ${when(z.wait)} (heure d'Abidjan).`, `Next attempt possible on ${when(z.wait)} (Abidjan time).`)}</p>
          : <ActionForm action={beginQuiz.bind(null, z.id)} submit={shown ? say("Faire un nouvel essai", "Try again") : exam ? say("Commencer l'examen", "Start the exam") : say("Commencer le questionnaire", "Start the quiz")} lang={lang} className="" confirm={z.minutes ? say(`Commencer maintenant ? Vous aurez ${formatMinutes(z.minutes)}, et le temps ne s'arrête pas.`, `Start now? You will have ${formatMinutes(z.minutes)}, and the time does not stop.`) : undefined} />)}
        {!z.passed && shown && !pending && z.left !== null && z.left > 0 && <p className="meta">{say(`Il vous reste ${count(z.left, "essai", "attempt")}.`, `You have ${count(z.left, "essai", "attempt")} left.`)}</p>}
        {lines.length > 0 && <section className="panel"><h2>{say("Vos réponses", "Your answers")}</h2>{!z.passed && !pending && <p className="meta">{exam ? say("Les bonnes réponses s'affichent quand l'examen est réussi.", "The correct answers are shown once you pass the exam.") : say("Les bonnes réponses s'affichent quand le questionnaire est réussi.", "The correct answers are shown once you pass the quiz.")}</p>}
          <ol className="f-review">{lines.map((l) => <li key={l.position}><strong>{l.question.body}</strong><p className="e-text">{say("Votre réponse :", "Your answer:")} {answered(l.question.choices, l.answer)}{!isWritten(l.kind) && "."} {!pending && (isWritten(l.kind) ? <strong>{mark(l.awarded ?? 0)} {say("sur", "out of")} {l.points}</strong> : <span className={l.right ? "f-good" : "f-bad"}>{l.right ? say("Juste", "Correct") : say("Faux", "Incorrect")}</span>)}</p>
            {l.comment && <p className="e-text">{say("Mot du correcteur :", "Marker's comment:")} {l.comment}</p>}
            {l.correction && <>{!l.right && !isWritten(l.kind) && <p>{say("Bonne réponse :", "Correct answer:")} {answered(l.question.choices, l.correction.answer)}.</p>}{l.correction.explanation && <p className="meta e-text">{isWritten(l.kind) && say("Éléments attendus : ", "Expected points: ")}{l.correction.explanation}</p>}</>}</li>)}</ol></section>}
        {z.attempts.length > 1 && <section className="panel"><h2>{say("Vos essais", "Your attempts")}</h2><ul>{z.attempts.map((a) => <li key={a.id}>{say(`Essai ${a.number} :`, `Attempt ${a.number}:`)} {a.score === null ? say("en correction", "being marked") : say(`${mark(a.score)} sur 100`, `${mark(a.score)} out of 100`)}{a.submitted_at && say(`, le ${when(a.submitted_at)}`, `, ${when(a.submitted_at)}`)}</li>)}</ul></section>}
      </>}
    </Room>
  );
}
