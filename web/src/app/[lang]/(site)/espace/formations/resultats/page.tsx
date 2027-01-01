import { type Say, speak } from "@/lib/lang";
import { getLang, getSay } from "@/lib/lang-server";
import type { Metadata } from "next";
import Link from "@/components/link";
import { after } from "next/server";
import { Badge } from "@/components/dons/fields";
import { CourseTabs } from "@/components/formations/my-courses";
import { DataTable, stamp } from "@/components/gestion/ui";
import { closeLate } from "@/lib/attempts";
import { requireUser } from "@/lib/auth";
import { tx } from "@/lib/db";
import { markText } from "@/lib/learn-text";
import { flushMail } from "@/lib/notify";
import { myResults, type MyResult } from "@/lib/students";

export async function generateMetadata(): Promise<Metadata> {
  const say = await getSay();
  return { title: say("Mes résultats", "My results") };
}
const State = ({ a, say }: { a: MyResult; say: Say }) => (a.status === "graded" ? <Badge status={a.passed ? "verified" : "rejected"}>{a.passed ? say("Réussi", "Passed") : say("Non réussi", "Not passed")}</Badge> : <Badge status={a.status === "submitted" ? "submitted" : "draft"}>{a.status === "submitted" ? say("En correction", "Being marked") : say("En cours", "In progress")}</Badge>);
export default async function Page() {
  const lang = await getLang(), say = speak(lang);
  const user = await requireUser();
  if (await tx((run) => closeLate(run, { user: user.id }))) after(flushMail);
  const all = await myResults(user.id);
  const table = (kind: MyResult["kind"], label: string, empty: string) => <div className="f-results"><DataTable label={label} head={[say("Formation", "Course"), say("Épreuve", "Test"), say("Essai", "Attempt"), "Date", say("Note", "Mark"), say("Résultat", "Result")]} empty={empty}
    rows={all.filter((a) => a.kind === kind).map((a) => ({ key: a.id, cells: [<span key="c" lang={a.language}>{a.course}</span>, <Link key="t" lang={a.language} href={`/formations/${a.slug}/questionnaire/${a.quiz_id}`}>{a.title}</Link>, a.number, stamp(a.submitted_at ?? a.started_at, lang), a.score === null ? "" : <>{markText(lang, a.score)} {say("sur", "out of")} 100<small>{say("Il faut", "You need")} {a.pass_score}</small></>, <State key="s" a={a} say={say} />] }))} /></div>;
  return <><h1>{say("Mes résultats", "My results")}</h1><CourseTabs results /><h2>{say("Examens", "Exams")}</h2>{table("exam", say("Mes examens", "My exams"), say("Vous n'avez pas encore passé d'examen.", "You have not taken an exam yet."))}<h2>{say("Questionnaires", "Quizzes")}</h2>{table("quiz", say("Mes questionnaires", "My quizzes"), say("Vous n'avez pas encore répondu à un questionnaire.", "You have not answered a quiz yet."))}</>;
}
