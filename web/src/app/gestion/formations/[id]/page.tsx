import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Fragment } from "react";
import { ActionForm } from "@/components/dons/action-form";
import { Area, Badge, Check, entries, Field, Select } from "@/components/dons/fields";
import { kindLine, Order, Remove } from "@/components/gestion/course-parts";
import { Editor, PhotoField } from "@/components/gestion/editor";
import { Facts, Fold, History, stamp } from "@/components/gestion/ui";
import { requirePermission } from "@/lib/auth";
import { courseState, formatMinutes, LANGUAGES, LEVELS, minutesOf } from "@/lib/course-types";
import { getCategories, getCourse, getTree, getVersions, hasExam, missing } from "@/lib/courses";
import { q } from "@/lib/db";
import { getQuizzes } from "@/lib/quizzes";
import { plural } from "@/lib/video";
import { changeState, dropVersion, duplicate, editChapter, editVersion, newChapter, newExam, newLesson, newQuiz, openVersion, publish, removeCourse } from "../actions";

export const metadata: Metadata = { title: "Formation" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("courses.manage");
  const { id } = await params, course = /^\d{1,12}$/.test(id) ? await getCourse(Number(id)) : undefined;
  if (!course) notFound();
  const versions = await getVersions(course.id), v = versions[0], live = versions.find((x) => x.status === "published"), draft = v.status === "draft";
  const [tree, categories, exam, quizzes, logs] = await Promise.all([getTree(v.id), getCategories(), hasExam(v.id), getQuizzes(v.id),
    q<Parameters<typeof History>[0]["logs"][number]>("select id, actor, action, created_at, before, after from audit_logs where record_type = 'course' and record_id = $1 order by id desc limit 50", [String(course.id)])]);
  const final = quizzes.find((z) => z.kind === "exam"), [badge, label] = courseState(course.status, Boolean(live), draft), todo = draft ? missing(v, tree, exam, quizzes) : [], resources = tree.flatMap((c) => c.lessons.flatMap((l) => l.resources)), here = `/gestion/formations/${course.id}`;
  const videos = [...new Map(resources.filter((r) => r.video_id).map((r) => [r.video_id!, r.title]))], fromVideo = /^https:\/\/i\.ytimg\.com\/vi\/([\w-]{11})\//.exec(v.cover)?.[1] ?? "", archived = course.status === "archived";
  const act = (move: string, submit: string, confirm: string) => <ActionForm key={move} action={changeState.bind(null, course.id, move)} submit={submit} className="" button="btn btn-outline btn-sm" confirm={confirm} />;
  return (
    <><p><Link href="/gestion/formations">← Formations</Link></p>
      <div className="head"><h1>{v.title}</h1><Badge status={badge}>{label}</Badge></div>
      <p className="meta">Version {v.number}{draft ? ", en préparation" : `, publiée le ${stamp(v.published_at!)}`}. {plural(tree.length, "chapitre")}, {plural(tree.reduce((n, c) => n + c.lessons.length, 0), "leçon")}, environ {formatMinutes(v.minutes || minutesOf(resources))}. {v.certified ? "Avec certificat" : "Sans certificat : la progression est la même, aucun certificat n'est demandé"}.</p>
      <p><Link className="btn btn-outline btn-sm" href={`${here}/apercu`}>Voir l&apos;aperçu</Link>{draft && <> <Link className="btn btn-outline btn-sm" href={`${here}/repartition`}>Questions et points</Link></>}{live && <> <Link className="btn btn-outline btn-sm" href={`${here}/resultats`}>Étudiants et résultats</Link></>}{course.status === "published" && <> <a className="btn btn-outline btn-sm" href={`/formations/${course.slug}`} target="_blank">Voir en ligne</a></>}</p>
      {draft && live && <p className="note note-warn">Vous préparez la version {v.number}. La version {live.number} reste inchangée jusqu&apos;à la publication.</p>}
      {!draft && <section className="panel"><p>Une version publiée ne change plus. Pour la modifier, ouvrez une nouvelle version : tout le contenu y est repris.</p>
        {!archived && <ActionForm action={openVersion.bind(null, course.id)} submit="Modifier dans une nouvelle version" className="" />}</section>}

      {draft ? <Fold title="Présentation" open={!v.summary}><ActionForm action={editVersion.bind(null, v.id, v.rev)} submit="Enregistrer la présentation"><Fragment key={v.rev}>
        <Field label="Titre" name="title" required maxLength={150} defaultValue={v.title} />
        <Area label="Résumé, sur la carte de la formation" name="summary" maxLength={300} defaultValue={v.summary} />
        <Editor label="Présentation complète" name="description" rows={8} value={v.description} />
        <Area label="Objectifs, un par ligne" name="objectives" rows={4} maxLength={2000} defaultValue={v.objectives} />
        <Select label="Catégorie" name="category_id" options={categories.map((c) => [c.id, c.name] as const)} empty="Sans catégorie" defaultValue={course.category_id ?? ""} />
        <Select label="Niveau" name="level" options={entries(LEVELS)} defaultValue={v.level} />
        <Select label="Langue du contenu" name="language" options={entries(LANGUAGES)} defaultValue={v.language} />
        <Field label="Durée en minutes" name="minutes" inputMode="numeric" maxLength={5} defaultValue={v.minutes || ""} hint={`Laissez vide pour la calculer à la publication. Calcul actuel : ${formatMinutes(minutesOf(resources))}.`} />
        <PhotoField label="Photo de couverture" name="cover" value={fromVideo ? "" : v.cover} hint="Sans photo, la miniature de la première vidéo sert de couverture." />
        {v.cover && !fromVideo && <Check label="Retirer cette photo" name="no_cover" />}
        {videos.length > 0 && <Select label="Ou la miniature d'une vidéo" name="cover_video" options={videos} empty="Non" defaultValue={fromVideo} />}
        <Check label="Suivre les chapitres dans l'ordre" name="sequential" defaultChecked={v.sequential} />
        <Check label="Donner un certificat à la fin. Il faut alors un examen final. Sans cette case, la formation garde la même progression." name="certified" defaultChecked={v.certified} />
      </Fragment></ActionForm></Fold>
        : <Fold title="Présentation"><Facts rows={[["Résumé", v.summary], ["Catégorie", categories.find((c) => c.id === course.category_id)?.name], ["Niveau", LEVELS[v.level]], ["Langue", LANGUAGES[v.language]], ["Ordre des chapitres", v.sequential ? "À suivre dans l'ordre" : "Libre"], ["Certificat", v.certified ? "Oui" : "Non"]]} /></Fold>}

      <h2>Chapitres et leçons</h2>
      {!tree.length && <p className="panel meta">Aucun chapitre pour l&apos;instant.</p>}
      {tree.map((c, i) => (
        <section className="panel k-chapter" key={c.id} aria-labelledby={`ch-${c.id}`}>
          <div className="k-row"><h3 id={`ch-${c.id}`}>{i + 1}. {c.title}</h3>{draft && <Order part="chapters" id={c.id} title={c.title} first={i === 0} last={i === tree.length - 1} />}</div>
          {c.summary && <p className="meta">{c.summary}</p>}
          <ol className="k-lessons">{c.lessons.map((l, j) => <li key={l.id}><div className="k-row"><div>
            {draft ? <Link href={`${here}/lecons/${l.id}`}>{l.title}</Link> : <strong>{l.title}</strong>}{!l.required && <span className="meta"> (facultative)</span>}
            <small className="meta">{l.resources.length ? l.resources.map(kindLine).join(" ; ") : "Leçon vide"}</small></div>
            {draft && <Order part="lessons" id={l.id} title={l.title} first={j === 0} last={j === c.lessons.length - 1} />}</div></li>)}</ol>
          {quizzes.filter((z) => z.chapter_id === c.id).map((z) => <p key={z.id} className="k-quiz">Questionnaire : {draft ? <Link href={`${here}/questionnaires/${z.id}`}>{z.title}</Link> : <strong>{z.title}</strong>} <small className="meta">{plural(z.total, "question")}{z.required ? "" : ", facultatif"}</small></p>)}
          {draft && <>{!quizzes.some((z) => z.chapter_id === c.id) && <ActionForm action={newQuiz.bind(null, c.id)} submit="Ajouter un questionnaire" className="" button="btn btn-outline btn-sm" label={`Ajouter un questionnaire à « ${c.title} »`} />}<ActionForm action={newLesson.bind(null, c.id)} submit="Ajouter la leçon" className="form k-add" button="btn btn-green btn-sm"><Field label="Nouvelle leçon" name="title" required maxLength={150} placeholder="Titre de la leçon" /></ActionForm>
            <details><summary>Modifier ce chapitre</summary><ActionForm action={editChapter.bind(null, c.id, c.rev)} submit="Enregistrer" button="btn btn-green btn-sm"><Fragment key={c.rev}><Field label="Titre" name="title" required maxLength={150} defaultValue={c.title} /><Area label="Résumé" name="summary" rows={2} maxLength={300} defaultValue={c.summary} /></Fragment></ActionForm>
              <Remove part="chapters" id={c.id} submit="Supprimer ce chapitre" question={`Supprimer le chapitre « ${c.title} »${c.lessons.length ? ` et ${c.lessons.length > 1 ? `ses ${c.lessons.length} leçons` : "sa leçon"}` : ""} ?`} /></details></>}
        </section>))}
      {draft && <section className="panel"><h3>Ajouter un chapitre</h3><ActionForm action={newChapter.bind(null, v.id)} submit="Ajouter le chapitre" clear><Field label="Titre" name="title" required maxLength={150} /><Area label="Résumé (facultatif)" name="summary" rows={2} maxLength={300} /></ActionForm></section>}

      {(draft || final) && <section className="panel"><h2>Examen final</h2>
        {final ? <p className="k-quiz">{draft ? <Link href={`${here}/questionnaires/${final.id}`}>{final.title}</Link> : <strong>{final.title}</strong>} <small className="meta">{plural(Math.min(final.question_count, final.total), "question")} sur {final.total}, réussite à {final.pass_score} sur 100, {final.minutes ? `${final.minutes} min` : "sans limite de temps"}, {final.max_attempts ? plural(final.max_attempts, "essai") : "essais sans limite"}</small></p>
          : <><p className="meta">Facultatif, sauf pour une formation avec certificat. Il s&apos;ouvre à la fin des leçons.</p><ActionForm action={newExam.bind(null, v.id)} submit="Ajouter un examen final" className="" button="btn btn-outline btn-sm" /></>}</section>}

      {draft && !archived && <section className="panel" id="publier"><h2>Publier</h2>
        {todo.length ? <><p>Il reste à faire :</p><ul>{todo.map((t) => <li key={t}>{t}</li>)}</ul></>
          : <><p>Tout est prêt. Après la publication, cette version ne change plus.</p><ActionForm action={publish.bind(null, v.id)} submit={live ? `Publier la version ${v.number}` : "Publier la formation"} className="" confirm={`Publier « ${v.title} » ?`} /></>}</section>}

      <section className="panel"><h2>Autres opérations</h2><div className="actions">
        <ActionForm action={duplicate.bind(null, course.id)} submit="Copier dans une nouvelle formation" className="" button="btn btn-outline btn-sm" confirm={`Copier « ${v.title} » ? Les questions et les examens ne sont pas copiés.`} />
        {course.status === "published" && act("withdraw", "Retirer du site", `Retirer « ${v.title} » du site ? Plus personne ne pourra s'inscrire. Les étudiants déjà inscrits pourront la terminer.`)}
        {course.status === "draft" && live && act("restore", `Remettre la version ${live.number} en ligne`, `Remettre « ${live.title} » en ligne ?`)}
        {course.status === "draft" && act("archive", "Archiver", `Archiver « ${v.title} » ? Vous pourrez l'ouvrir de nouveau.`)}
        {archived && act("reopen", "Sortir des archives", `Sortir « ${v.title} » des archives ?`)}
        {draft && live && <ActionForm action={dropVersion.bind(null, v.id)} submit="Abandonner cette modification" className="" button="btn btn-outline btn-sm" confirm={`Supprimer la version ${v.number} en préparation ? La version ${live.number} reste.`} />}
        {!live && <ActionForm action={removeCourse.bind(null, course.id)} submit="Supprimer la formation" className="" button="btn btn-outline btn-sm" confirm={`Supprimer définitivement « ${v.title} » et tout son contenu ?`} />}
      </div>{course.status === "published" && <p className="meta">Pour archiver une formation, retirez-la d&apos;abord du site.</p>}</section>
      <Fold title="Historique des actions"><History logs={logs} /></Fold></>
  );
}
