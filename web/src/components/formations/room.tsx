import { getLang, go } from "@/lib/lang-server";
import Image from "next/image";
import Link from "@/components/link";
import { notFound } from "next/navigation";
import { Bar, percentOf } from "@/components/formations/course-card";
import { StateMark } from "@/components/formations/state-mark";
import { getUser } from "@/lib/auth";
import { speak, type Lang } from "@/lib/learn-text";
import { findCourse, getOutline, stepsOf, type Step } from "@/lib/learning";

/** Sur le site anglais, tout est en anglais. Sur le site français, une formation en anglais garde ses boutons en anglais. */
export const courseLang = async (c: { language: Lang }): Promise<Lang> => ((await getLang()) === "en" ? "en" : c.language);
/** Vérifie l'accès à une étape de la formation, puis donne son contexte. path : « /12 » ou « /questionnaire/3 ». */
export async function openRoom(slug: string, path: string) {
  if (!/^[a-z0-9-]{1,80}$/.test(slug)) notFound();
  const user = await getUser(), here = `/formations/${slug}`;
  if (!user) return go(`/connexion?retour=${encodeURIComponent(here + path)}`);
  const c = await findCourse(slug, user.id);
  if (!c) notFound();
  if (!c.enrollment || !c.allowed) return go(here);
  const outline = await getOutline(c.version_id, c.enrollment), steps = outline.flatMap(stepsOf), i = steps.findIndex((s) => s.path === path);
  if (i < 0) notFound();
  return { course: c, enrollment: c.enrollment, outline, here, step: steps[i], before: steps[i - 1], after: steps[i + 1], chapter: outline.find((h) => stepsOf(h).some((s) => s.path === path))!, ended: c.enrolled === "completed" };
}

/** Salle de cours : en-tête, étape ouverte et programme. */
export async function Room({ room, children }: { room: Awaited<ReturnType<typeof openRoom>>; children: React.ReactNode }) {
  const { course: c, outline, here, step, before, after, chapter, ended } = room, locked = step.state === "locked", lang = await courseLang(c), say = speak(lang);
  const kind = (s: Step, before: boolean) => (s.exam ? say("Examen final", "Final exam") : s.quiz ? (before ? say("Questionnaire précédent", "Previous quiz") : say("Questionnaire suivant", "Next quiz")) : before ? say("Leçon précédente", "Previous lesson") : say("Leçon suivante", "Next lesson"));
  return (
    <div className="don f-room" lang={lang}>
      <header className="f-top"><Link href="/" aria-label={say("Children's Fruit, accueil", "Children's Fruit, home")}><Image src="/logo.webp" alt="" width={126} height={36} priority /></Link>
        <div className="f-now"><Link href={here}>{c.title}</Link><Bar value={ended ? 100 : percentOf(c)} label={say("Ma progression", "My progress")} /></div>
        <nav aria-label={say("Salle de cours", "Classroom")}><Link href="/formations">{say("Bibliothèque", "All courses")}</Link><Link href="/espace/formations">{say("Mes formations", "My courses")}</Link></nav></header>
      <div className="f-class">
        <main id="contenu">
          <p className="meta">{step.exam ? say("Fin de la formation", "End of the course") : chapter.title}</p><h1>{step.title}</h1>
          {locked ? <section className="panel"><h2>{step.exam ? say("Examen verrouillé", "Exam locked") : say("Chapitre verrouillé", "Chapter locked")}</h2><p>{step.exam ? say("Terminez d'abord les leçons et les questionnaires obligatoires de la formation.", "First complete the required lessons and quizzes of the course.") : say("Terminez d'abord les leçons et les questionnaires obligatoires des chapitres précédents.", "First complete the required lessons and quizzes of the previous chapters.")}</p><Link className="btn btn-green" href={here}>{say("Voir le programme", "See the course outline")}</Link></section> : children}
          <nav className="f-steps" aria-label={say("Étapes voisines", "Previous and next steps")}>{before && <Link className="btn btn-outline" href={here + before.path}>{kind(before, true)}</Link>}{after && after.state !== "locked" && <Link className="btn btn-green" href={here + after.path}>{kind(after, false)}</Link>}{after?.state === "locked" && !locked && <span className="meta">{after.exam ? say("Terminez les leçons et les questionnaires obligatoires pour ouvrir l'examen.", "Complete the required lessons and quizzes to open the exam.") : say("Terminez ce chapitre pour ouvrir le suivant.", "Complete this chapter to open the next one.")}</span>}</nav>
        </main>
        <aside className="f-side" aria-label={say("Programme de la formation", "Course outline")}>{outline.map((h, n) => <section key={h.id}><h2>{h.exam ? "" : `${n + 1}. `}{h.title}</h2>
          <ul lang={c.language}>{stepsOf(h).map((x) => <li key={x.path}><StateMark state={x.state} lang={lang} />{x.state === "locked" ? <span>{x.title}</span> : <Link href={here + x.path} aria-current={x.path === step.path ? "page" : undefined}>{x.title}</Link>}</li>)}</ul></section>)}</aside>
      </div>
    </div>
  );
}
