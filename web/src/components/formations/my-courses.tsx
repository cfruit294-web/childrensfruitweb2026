import { counted, speak } from "@/lib/lang";
import { getLang, getSay } from "@/lib/lang-server";
import Link from "@/components/link";
import { Bar, Cover, percentOf } from "@/components/formations/course-card";
import { formatMinutes } from "@/lib/course-types";
import { markText } from "@/lib/learn-text";
import { myOverview, myProgress } from "@/lib/students";

export async function CourseTabs({ results = false }: { results?: boolean }) {
  const say = await getSay();
  return <nav className="f-tabs" aria-label={say("Mes formations", "My courses")}><Link href="/espace/formations" aria-current={results ? undefined : "page"}>{say("Ma progression", "My progress")}</Link><Link href="/espace/formations/resultats" aria-current={results ? "page" : undefined}>{say("Mes résultats", "My results")}</Link></nav>;
}
export async function MyOverview({ user }: { user: number }) {
  const lang = await getLang(), say = speak(lang);
  const o = await myOverview(user);
  if (!o.total) return null;
  return <><dl className="tiles">{([[say("Mes formations", "My courses"), o.total], [say("En cours", "In progress"), o.active], [say("Terminées", "Completed"), o.completed], [say("Moyenne aux examens", "Exam average"), o.average === null ? say("Pas encore", "Not yet") : `${markText(lang, Math.round(o.average * 10) / 10)} ${say("sur", "out of")} 100`], [say("Temps d'apprentissage", "Learning time"), formatMinutes(o.minutes)]] as const).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
    <p className="meta">{say("Le temps compte les vidéos regardées, les examens à durée limitée et une lecture estimée des textes lus.", "The time counts videos watched, timed exams and an estimated reading time for the texts read.")}</p></>;
}
export async function MyCourses({ user, title }: { user: number; title?: string }) {
  const lang = await getLang(), say = speak(lang);
  const items = await myProgress(user);
  return (
    <section><div className="head"><h2>{title ?? say(say("Mes formations", "My courses"), "My courses")}</h2><Link href="/formations" className="btn btn-outline btn-sm">{say("Toutes les formations", "All courses")}</Link></div>
      {items.length ? <div className="f-grid">{items.map((c) => { const ended = c.enrolled === "completed", here = `/formations/${c.slug}`; return (
        <article key={c.id} className="f-card"><Cover course={c} /><div className="f-body"><h3 lang={c.language}>{c.title}</h3><Bar value={ended ? 100 : percentOf(c)} label={say(`Progression : ${c.title}`, `Progress: ${c.title}`)} />
          <ul className="f-facts f-text"><li>{counted(lang)(c.chaptersDone, "chapitre", "chapter")} {c.chaptersDone > 1 ? say("terminés", "completed") : say("terminé", "completed")}, {c.chapters - c.chaptersDone} {say("à faire", "to do")}</li>{c.examLeft && <li>{say("Examen final à passer", "Final exam to take")}</li>}{c.last && <li>{say("Dernière leçon :", "Last lesson:")} <span lang={c.language}>{c.last}</span></li>}</ul>
          {c.allowed ? <Link className="btn btn-green btn-sm" href={here + (c.next ?? "")} aria-label={say(`${ended ? "Revoir" : "Continuer"} « ${c.title} »`, `${ended ? "Review" : "Continue"} “${c.title}”`)}>{ended ? say("Revoir", "Review") : c.last ? say("Continuer", "Continue") : say("Commencer", "Start")}</Link> : <p className="note note-warn">{say("Accès suspendu.", "Access suspended.")} <Link href={here}>{say("Voir pourquoi", "See why")}</Link></p>}</div></article>); })}</div> : <p className="panel">{say("Vous ne suivez pas encore de formation.", "You are not taking a course yet.")}</p>}</section>
  );
}
