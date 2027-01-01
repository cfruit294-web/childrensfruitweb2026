import { getSay, getLang } from "@/lib/lang-server";
import { courseLang } from "@/components/formations/room";
import type { Metadata } from "next";
import Link from "@/components/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { Breadcrumb } from "@/components/blog/breadcrumb";
import { ActionForm } from "@/components/dons/action-form";
import { Bar, Cover, percentOf } from "@/components/formations/course-card";
import { LearnerSteps } from "@/components/formations/learner-steps";
import { StateMark } from "@/components/formations/state-mark";
import { renderSafe } from "@/lib/articles";
import { getUser } from "@/lib/auth";
import { clock, formatMinutes } from "@/lib/course-types";
import { hasDb } from "@/lib/db";
import { findCourse, getLearner, getOutline, nextStep } from "@/lib/learning";
import { clip, pageMeta } from "@/lib/seo";
import { counted, levelText, speak } from "@/lib/learn-text";
import { join } from "../actions";

type Props = { params: Promise<{ slug: string }> };
const load = cache(async (slug: string) => { const user = await getUser(); return { user, course: hasDb() && /^[a-z0-9-]{1,80}$/.test(slug) ? await findCourse(slug, user?.id ?? null) : undefined }; });
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { course: c } = await load((await params).slug);
  if (!c) return { title: (await getSay())("Formation introuvable", "Course not found") };
  return { ...pageMeta({ title: c.title, description: clip(c.summary), path: `/formations/${c.slug}`, ...(c.cover.startsWith("/media/") && { image: c.cover }) }), robots: c.status === "published" ? undefined : { index: false } };
}
export default async function Page({ params }: Props) {
  const { user, course: c } = await load((await params).slug);
  if (!c) notFound();
  const outline = await getOutline(c.version_id, c.enrollment), here = `/formations/${c.slug}`, next = nextStep(outline), quizzes = outline.filter((h) => !h.exam).flatMap((h) => h.quizzes).length, exam = outline.some((h) => h.exam), objectives = c.objectives.split("\n").map((s) => s.trim()).filter(Boolean), ended = c.enrolled === "completed";
  const site = speak(await getLang()), lang = await courseLang(c), say = speak(lang), count = counted(lang);
  const ready = user && !c.enrollment ? (await getLearner(user.id)).ready : false, back = encodeURIComponent(here);
  return (
    <>
      <header className="h-page navy"><div className="container"><h1 lang={c.language}>{c.title}</h1><p lang={c.language}>{c.summary}</p><Breadcrumb items={[{ name: site("Accueil", "Home"), href: "/" }, { name: site("Formations", "Classroom"), href: "/formations" }, { name: c.title, href: here }]} /></div></header>
      <div className="don section" lang={lang}><div className="container f-cols">
        <aside><div className="panel"><Cover course={c} priority />
          <ul className="f-facts"><li>{say("Niveau :", "Level:")} {levelText(lang, c.level)}</li><li>{say("Durée : environ", "Duration: about")} {formatMinutes(c.minutes)}</li><li>{count(c.chapters, "chapitre", "chapter")}, {count(outline.reduce((n, h) => n + h.lessons.length, 0), "leçon", "lesson")}{quizzes > 0 && `, ${count(quizzes, "questionnaire", "quiz")}`}</li>{exam && <li>{say("Examen final", "Final exam")}</li>}{(lang !== "fr" || c.language !== "fr") && <li>{c.language === "en" ? "Course in English" : "This course is in French"}</li>}{c.category && <li>{say("Catégorie :", "Category:")} {c.category}</li>}{c.certified && <li>{say("Certificat à la fin, sous conditions", "Certificate at the end, subject to conditions")}</li>}</ul>
          {c.enrollment ? <><Bar value={ended ? 100 : percentOf(c)} label={say("Ma progression", "My progress")} />{ended && <p className="note note-ok">{say("Formation terminée.", "Course completed.")}{c.certified && <> <Link href="/espace/certificats">{say("Voir mon certificat", "See my certificate")}</Link></>}</p>}
            {c.allowed && next && <Link className="btn btn-green" href={here + next.path}>{ended ? say("Revoir la formation", "Review the course") : c.done || next.state === "started" ? say("Continuer", "Continue") : say("Commencer", "Start")}</Link>}</>
            : user ? ready && <ActionForm action={join.bind(null, c.slug)} submit={say("M'inscrire gratuitement", "Enrol for free")} lang={lang} className="" />
            : <><Link className="btn btn-green" href={`/connexion/creer-un-compte?type=etudiant&retour=${back}`}>{say("Créer mon compte étudiant", "Create my student account")}</Link><p><Link href={`/connexion?retour=${back}`}>{say("J'ai déjà un compte", "I already have an account")}</Link></p></>}
        </div></aside>
        <div>
          {user && (c.enrollment ? !c.allowed : !ready) && <LearnerSteps user={user} back={here} lang={lang} />}
          {c.description && <section className="panel"><h2>{say("Présentation", "About this course")}</h2><div className="prose f-prose" lang={c.language} dangerouslySetInnerHTML={{ __html: renderSafe(c.description) }} /></section>}
          {objectives.length > 0 && <section className="panel"><h2>{say("Objectifs", "What you will learn")}</h2><ul lang={c.language}>{objectives.map((o, i) => <li key={i}>{o}</li>)}</ul></section>}
          <section className="panel"><h2>{say("Programme", "Course outline")}</h2>{c.sequential && <p className="meta">{say("Chaque chapitre s'ouvre quand le précédent est terminé.", "Each chapter opens when the previous one is completed.")}</p>}
            <ol className="f-plan">{outline.map((h) => <li key={h.id}><h3 lang={c.language}>{h.title}</h3>{h.summary && <p className="meta" lang={c.language}>{h.summary}</p>}
              <ul>{h.lessons.map((l) => <li key={l.id}>{c.enrollment && <StateMark state={l.state} lang={lang} />}{c.enrollment && c.allowed && l.state !== "locked" ? <Link href={`${here}/${l.id}`}>{l.title}</Link> : <span>{l.title}</span>}<small className="meta">{l.seconds > 0 && clock(l.seconds)}{!l.required && say(" Facultative", " Optional")}</small></li>)}
                {h.quizzes.map((z) => <li key={`z${z.id}`}>{c.enrollment && <StateMark state={z.state} lang={lang} />}{c.enrollment && c.allowed && z.state !== "locked" ? <Link href={`${here}/questionnaire/${z.id}`}>{z.title}</Link> : <span>{z.title}</span>}<small className="meta">{count(z.questions, "question", "question")}{!z.required && say(", facultatif", ", optional")}</small></li>)}</ul></li>)}</ol></section>
        </div>
      </div></div>
    </>
  );
}
