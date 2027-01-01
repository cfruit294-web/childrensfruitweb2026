import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { renderSafe } from "@/lib/articles";
import { requirePermission } from "@/lib/auth";
import { formatMinutes, LEVELS, minutesOf } from "@/lib/course-types";
import { coverOf, getCourse, getTree, getVersions } from "@/lib/courses";
import { answerText, isWritten } from "@/lib/quiz-types";
import { getQuestions, getQuizzes } from "@/lib/quizzes";

export const metadata: Metadata = { title: "Aperçu de la formation" };
const Prose = ({ body }: { body: string }) => <div className="prose" dangerouslySetInnerHTML={{ __html: renderSafe(body) }} />;
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("courses.manage");
  const { id } = await params, course = /^\d{1,12}$/.test(id) ? await getCourse(Number(id)) : undefined;
  if (!course) notFound();
  const [v] = await getVersions(course.id), tree = await getTree(v.id), resources = tree.flatMap((c) => c.lessons.flatMap((l) => l.resources));
  const quizzes = await Promise.all((await getQuizzes(v.id)).map(async (z) => ({ ...z, questions: await getQuestions(z.id) })));
  const cover = coverOf(v.cover, resources.find((r) => r.video_id)?.video_id), objectives = v.objectives.split("\n").map((s) => s.trim()).filter(Boolean);
  const paper = (z: (typeof quizzes)[number]) => <article className="panel c-view" key={z.id}><h3>{z.title}</h3>{!z.questions.length && <p className="meta">Aucune question.</p>}
    <ol>{z.questions.map((u) => <li key={u.id}><strong>{u.body}</strong>{u.choices.length > 0 && <ul>{u.choices.map((x) => <li key={x.id}>{x.text}</li>)}</ul>}<p>{isWritten(u.kind) ? "Corrigée par une personne." : `Réponse : ${answerText(u.choices, u.answer)}`}</p>{u.explanation && <p className="meta e-text">{u.explanation}</p>}</li>)}</ol></article>;
  return (
    <><p><Link href={`/gestion/formations/${course.id}`}>← Retour à la formation</Link></p>
      <p className="note note-warn">Aperçu de la version {v.number}, réservé à l&apos;équipe.</p>
      <article className="panel c-view">
        {/* eslint-disable-next-line @next/next/no-img-element -- photo privée tant qu'elle n'est pas publiée */}
        {cover && (cover.startsWith("/media/") ? <img src={cover} alt="" /> : <Image src={cover} alt="" width={480} height={360} />)}
        <h1>{v.title}</h1><p className="meta">{LEVELS[v.level]}, environ {formatMinutes(v.minutes || minutesOf(resources))}</p>
        {v.summary && <p>{v.summary}</p>}{v.description && <Prose body={v.description} />}
        {objectives.length > 0 && <><h2>Objectifs</h2><ul>{objectives.map((o, i) => <li key={i}>{o}</li>)}</ul></>}
      </article>
      {tree.map((c, i) => <section key={c.id}><h2>{i + 1}. {c.title}</h2>{c.summary && <p>{c.summary}</p>}
        {c.lessons.map((l) => <article className="panel c-view" id={`lecon-${l.id}`} key={l.id}><h3>{l.title}</h3>{l.summary && <p>{l.summary}</p>}
          {!l.resources.length && <p className="meta">Leçon vide.</p>}
          {l.resources.map((r) => <section key={r.id}><h4>{r.title}</h4>
            {r.video_id && <div className="embed"><iframe src={`https://www.youtube-nocookie.com/embed/${r.video_id}`} title={r.title} loading="lazy" allowFullScreen /></div>}
            {r.kind === "mp4" && <video src={`/api/formations/fichier/${r.id}`} poster={r.poster ? `/api/formations/fichier/${r.id}?miniature` : undefined} aria-label={r.title} controls playsInline preload="none" />}
            {r.kind === "pdf" && <p><a href={`/api/formations/fichier/${r.id}`} target="_blank" rel="noreferrer">Ouvrir le PDF, {r.pages} page{r.pages! > 1 ? "s" : ""}</a></p>}
            {r.body && <Prose body={r.body} />}{r.transcript && <details><summary>Transcription</summary><p className="e-text">{r.transcript}</p></details>}</section>)}</article>)}
        {quizzes.filter((z) => z.chapter_id === c.id).map(paper)}</section>)}
      {quizzes.filter((z) => z.kind === "exam").map(paper)}</>
  );
}
