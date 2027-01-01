import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Fragment } from "react";
import { ActionForm } from "@/components/dons/action-form";
import { Area, Check, Field, Select } from "@/components/dons/fields";
import { kindLine, Order, Remove } from "@/components/gestion/course-parts";
import { Editor } from "@/components/gestion/editor";
import { MediaUpload } from "@/components/gestion/media-upload";
import { requirePermission } from "@/lib/auth";
import { pagesText } from "@/lib/course-types";
import { getCourse, getTree, getVersions } from "@/lib/courses";
import { getSetting } from "@/lib/settings";
import { storageReady } from "@/lib/storage";
import { editLesson, editResource, newText, newYoutube } from "../../../actions";

export const metadata: Metadata = { title: "Leçon" };
export default async function Page({ params }: { params: Promise<{ id: string; lecon: string }> }) {
  await requirePermission("courses.manage");
  const { id, lecon } = await params, course = /^\d{1,12}$/.test(id) ? await getCourse(Number(id)) : undefined;
  if (!course) notFound();
  const [v] = await getVersions(course.id), here = `/gestion/formations/${course.id}`;
  if (v.status !== "draft") redirect(here);
  const tree = await getTree(v.id), l = tree.flatMap((c) => c.lessons).find((x) => String(x.id) === lecon);
  if (!l) notFound();
  const limits = await getSetting("media");
  return (
    <><p><Link href={here}>← {v.title}</Link></p><h1>{l.title}</h1>
      <p><Link className="btn btn-outline btn-sm" href={`${here}/apercu#lecon-${l.id}`}>Voir l&apos;aperçu</Link></p>
      <h2>Contenu de la leçon</h2>
      {!l.resources.length && <p className="panel meta">Cette leçon est vide. Ajoutez une vidéo, un PDF ou un texte.</p>}
      {l.resources.map((r, i) => (
        <section className="panel" key={r.id} aria-labelledby={`re-${r.id}`}>
          <div className="k-row"><div><h3 id={`re-${r.id}`}>{r.title}</h3><small className="meta">{kindLine(r)}</small></div><Order part="resources" id={r.id} title={r.title} first={i === 0} last={i === l.resources.length - 1} /></div>
          {r.media_id && <p><a href={`/api/formations/fichier/${r.id}`} target="_blank" rel="noreferrer">Ouvrir le fichier</a></p>}
          <details><summary>Modifier</summary><ActionForm action={editResource.bind(null, r.id, r.rev)} submit="Enregistrer" button="btn btn-green btn-sm"><Fragment key={r.rev}>
            <Field label="Titre" name="title" required maxLength={150} defaultValue={r.title} />
            {r.kind === "text" ? <Editor label="Texte" name="body" value={r.body} required /> : r.kind === "pdf" ? <Field label="Pages à lire" name="required_pages" maxLength={500} defaultValue={pagesText(r.required_pages)} placeholder="1-3, 7" hint={`Vide : les ${r.pages} pages. Une page compte après trois secondes à l'écran.`} /> : <>
              {r.kind === "youtube" && <Field label="Lien YouTube" name="link" type="url" required maxLength={300} defaultValue={`https://www.youtube.com/watch?v=${r.video_id}`} hint="Changez le lien pour remplacer la vidéo." />}
              <Field label="Part à regarder, en %" name="complete_percent" type="number" min={1} max={100} required defaultValue={r.complete_percent} hint="La vidéo compte comme vue à partir de cette part." />
              <Area label="Transcription (facultative)" name="transcript" rows={5} maxLength={100000} defaultValue={r.transcript} /></>}
            <Check label="Obligatoire pour terminer la leçon" name="required" defaultChecked={r.required} /></Fragment></ActionForm></details>
          {r.media_id && storageReady() && <details><summary>Remplacer le fichier</summary><p className="meta">Le nouveau fichier prend la même place. {r.kind === "pdf" ? "Les pages à lire sont à choisir de nouveau." : "La transcription est à coller de nouveau."}</p><MediaUpload lesson={l.id} limits={limits} replace={r.id} /></details>}
          <Remove part="resources" id={r.id} submit="Retirer de la leçon" question={`Retirer « ${r.title} » de cette leçon ?`} />
        </section>))}
      <details className="panel fold" open={!l.resources.length}><summary>Ajouter une vidéo YouTube</summary><ActionForm action={newYoutube.bind(null, l.id)} submit="Ajouter la vidéo" clear>
        <Field label="Lien YouTube" name="link" type="url" required maxLength={300} placeholder="https://youtu.be/…" hint="La vidéo doit être publique ou non répertoriée, et autorisée sur les autres sites." />
        <Field label="Titre (facultatif)" name="title" maxLength={150} hint="Vide : le titre de YouTube." /><Check label="Obligatoire pour terminer la leçon" name="required" defaultChecked /></ActionForm></details>
      <details className="panel fold"><summary>Ajouter une vidéo MP4 ou un PDF</summary>{storageReady() ? <MediaUpload lesson={l.id} limits={limits} /> : <p className="note note-warn">Le stockage des fichiers n&apos;est pas encore réglé. Voir <Link href="/gestion/systeme">État et sécurité</Link>.</p>}</details>
      <details className="panel fold"><summary>Ajouter un texte</summary><ActionForm action={newText.bind(null, l.id)} submit="Ajouter le texte" clear>
        <Field label="Titre" name="title" required maxLength={150} /><Editor label="Texte" name="body" value="" required /><Check label="Obligatoire pour terminer la leçon" name="required" defaultChecked /></ActionForm></details>
      <details className="panel fold"><summary>Réglages de la leçon</summary><ActionForm action={editLesson.bind(null, l.id, l.rev)} submit="Enregistrer la leçon"><Fragment key={l.rev}>
        <Field label="Titre" name="title" required maxLength={150} defaultValue={l.title} /><Area label="Résumé" name="summary" rows={2} maxLength={500} defaultValue={l.summary} />
        <Select label="Chapitre" name="chapter_id" options={tree.map((c, i) => [c.id, `${i + 1}. ${c.title}`] as const)} defaultValue={l.chapter_id} /><Check label="Leçon obligatoire" name="required" defaultChecked={l.required} /></Fragment></ActionForm>
        <Remove part="lessons" id={l.id} go={here} submit="Supprimer cette leçon" question={`Supprimer la leçon « ${l.title} » et son contenu ?`} /></details></>
  );
}
