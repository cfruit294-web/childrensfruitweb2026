import { getSay } from "@/lib/lang-server";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { endLesson, readText } from "@/app/[lang]/(site)/formations/actions";
import { ActionForm } from "@/components/dons/action-form";
import { LessonPdf } from "@/components/formations/lesson-pdf";
import { LessonMovie, LessonStart, LessonVideo } from "@/components/formations/lesson-video";
import { courseLang, openRoom, Room } from "@/components/formations/room";
import { renderSafe } from "@/lib/articles";
import { lessonItems } from "@/lib/learning";
import { speak } from "@/lib/learn-text";

export async function generateMetadata(): Promise<Metadata> {
  const say = await getSay();
  return { title: say("Salle de cours", "Classroom"), robots: { index: false, follow: false } };
}
export default async function Page({ params }: { params: Promise<{ slug: string; lecon: string }> }) {
  const { slug, lecon } = await params;
  if (!/^\d{1,15}$/.test(lecon)) notFound();
  const room = await openRoom(slug, `/${lecon}`), id = Number(lecon), { state } = room.step, lang = await courseLang(room.course), say = speak(lang);
  // Le contenu d'un chapitre verrouillé n'est même pas lu.
  const items = state === "locked" ? [] : await lessonItems(id, room.enrollment);
  return (
    <Room room={room}>
      <LessonStart key={id} lesson={id} />
      {items.map((r) => <section key={r.id} className="panel" aria-labelledby={`r-${r.id}`}><h2 id={`r-${r.id}`}>{r.title}{!r.required && <small className="meta"> {say("Facultatif", "Optional")}</small>}</h2>
        {r.kind === "youtube" && <LessonVideo resource={r.id} video={r.video_id!} title={r.title} seconds={r.seconds!} start={r.position} percent={r.percent} goal={r.complete_percent} done={r.done} lang={lang} />}
        {r.kind === "mp4" && <LessonMovie resource={r.id} poster={Boolean(r.poster)} title={r.title} seconds={r.seconds!} start={r.position} percent={r.percent} goal={r.complete_percent} done={r.done} lang={lang} />}
        {r.kind === "pdf" && <LessonPdf resource={r.id} title={r.title} pages={r.pages!} required={r.required_pages} seen={r.seen_pages} start={r.position} done={r.done} lang={lang} />}
        {r.kind === "text" && <><div className="prose f-prose" dangerouslySetInnerHTML={{ __html: renderSafe(r.body) }} />{r.done ? <p className="meta">{say("Texte lu.", "Text read.")}</p> : <ActionForm action={readText.bind(null, r.id)} submit={say("J'ai lu ce texte", "I have read this text")} lang={lang} className="" button="btn btn-green btn-sm" />}</>}
        {r.transcript && <details><summary>{say("Transcription", "Transcript")}</summary><p className="e-text">{r.transcript}</p></details>}</section>)}
      {state !== "done" && !items.some((r) => r.required) && <ActionForm action={endLesson.bind(null, id)} submit={say("Terminer cette leçon", "Complete this lesson")} lang={lang} className="" />}
      {state === "done" && <p className="note note-ok" role="status">{room.ended ? say("Bravo, vous avez terminé cette formation.", "Well done, you have completed this course.") : say("Leçon terminée.", "Lesson completed.")}</p>}
    </Room>
  );
}
