import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/dons/action-form";
import { Area, Badge } from "@/components/dons/fields";
import { ArticleForm, VideoForm } from "@/components/gestion/content-form";
import { day, stamp, text, type Search } from "@/components/gestion/ui";
import { toArticle, type Text } from "@/lib/articles";
import { requirePermission } from "@/lib/auth";
import { BLOG_CATEGORIES } from "@/lib/blog-categories";
import { stateOf, writers } from "@/lib/contents";
import { CONTENT_KINDS, isVideo, titleOf, type ContentRow } from "@/lib/content-types";
import { one, q } from "@/lib/db";
import { getSetting } from "@/lib/settings";
import { CATEGORIES } from "@/lib/video";
import { approve, askPublish, editContent, removeDraft, sendBack, withdraw } from "../actions";

export const metadata: Metadata = { title: "Contenu" };
type Row = ContentRow & { author: string; submitter: string | null; approver: string | null };
const Read = ({ t, lang }: { t: Text; lang: string }) => <div lang={lang}><h2 className="c-title">{t.title}</h2>{t.subtitle && <p>{t.subtitle}</p>}<p className="meta">{t.excerpt}</p><div className="prose" dangerouslySetInnerHTML={{ __html: t.html }} /></div>;
export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Search> }) {
  const user = await requirePermission("content.write"), { id } = await params;
  const c = /^\d{1,12}$/.test(id) ? await one<Row>("select c.*, a.name author, s.name submitter, p.name approver from contents c join users a on a.id = c.author_id left join users s on s.id = c.submitted_by left join users p on p.id = c.approved_by where c.id = $1", [Number(id)]) : undefined;
  if (!c) notFound();
  const { accounts } = await getSetting("publishing"), alone = accounts === 2 && (await writers(q)) < 2, [badge, label] = stateOf(c), d = c.draft, video = isVideo(d), mine = c.submitted_by === user.id, canAsk = c.state === "draft" || (c.state === "live" && !c.online);
  const article = video ? null : toArticle(c.slug, d, { post: c.kind === "post" }), scheduled = label === "Programmé";
  const asked = `Mettre « ${titleOf(d)} » en ligne ?`;
  return (
    <><p><Link href={video ? "/gestion/contenus?type=videos" : "/gestion/contenus"}>← {video ? "Vidéos du site" : "Articles et posts"}</Link></p>
      <div className="head"><h1>{titleOf(d)}</h1><Badge status={badge}>{label}</Badge></div>
      <p className="meta">{CONTENT_KINDS[c.kind]}, ouvert par {c.author} le {stamp(c.created_at)}.{c.approver && ` Dernière publication avec l'accord de ${c.approver}, le ${stamp(c.approved_at!)}.`}{c.online && !scheduled && !video && <> <a href={`/blog/${c.slug}`} target="_blank">Voir en ligne</a></>}{c.online && video && <> <a href={`/webtv/v-${c.slug}`} target="_blank">Voir en ligne</a></>}</p>
      {text(await searchParams, "ok") && c.state === "draft" && <p className="note note-ok" role="status">Brouillon enregistré. Relisez l&apos;aperçu, puis demandez la publication.</p>}
      {c.note && c.state === "draft" && <p className="note note-bad e-text">À corriger : {c.note}</p>}
      {scheduled && <p className="note note-warn">La publication est accordée. Ce contenu paraîtra le {day((d as { date: string }).date)}.</p>}
      {alone && <p className="note note-warn">Il faut deux comptes pour publier, et un seul compte actif peut écrire des contenus. Invitez un rédacteur dans « Équipe et rôles ».</p>}
      <section className="panel" id="apercu"><h2>Aperçu{c.live && c.state !== "live" ? " de la nouvelle version" : ""}</h2>
        {video ? <><div className="embed"><iframe src={`https://www.youtube-nocookie.com/embed/${c.slug}`} title={titleOf(d)} loading="lazy" allowFullScreen /></div><p>{d.short || "Résumé : celui de YouTube."}</p><p className="meta">{d.categories.length ? `Catégories : ${d.categories.map((x) => CATEGORIES[x].label).join(", ")}.` : "Classement actuel gardé."}{d.featured && " À la une."}</p></>
          : <div className="c-view">
            {/* eslint-disable-next-line @next/next/no-img-element -- photo privée tant qu'elle n'est pas publiée */}
            <img src={d.image} alt={d.imageAlt} /><p className="meta">Par {d.author}, {day(d.date)}. {d.categories.map((x) => BLOG_CATEGORIES[x]).join(", ")}.{d.featured && " À la une."}</p><Read t={article!.fr} lang="fr" />{article!.en && <details><summary>Version anglaise</summary><Read t={article!.en} lang="en" /></details>}</div>}
        {canAsk && <ActionForm action={askPublish.bind(null, c.id, c.rev)} submit={accounts === 1 ? "Publier sur le site" : "Demander la publication"} className="" button="btn btn-green" confirm={accounts === 1 ? asked : undefined} />}
        {c.state === "submitted" && <><p className="note note-warn">Publication demandée par {c.submitter} le {stamp(c.submitted_at!)}. {mine ? "Un autre compte de l'équipe doit donner son accord." : "Relisez l'aperçu, puis donnez votre accord ou renvoyez-le."}</p>
          {!mine && <div className="actions"><ActionForm action={approve.bind(null, c.id, c.rev)} submit="Donner mon accord et publier" className="" button="btn btn-green" confirm={asked} /><details><summary>Renvoyer pour correction</summary><ActionForm action={sendBack.bind(null, c.id, c.rev)} submit="Renvoyer" button="btn btn-orange btn-sm"><Area label="Ce qu'il faut corriger" name="reason" required maxLength={500} /></ActionForm></details></div>}</>}
      </section>
      <details className="panel fold" open={c.state === "draft" && !video}><summary>Modifier</summary>{c.state === "submitted" && <p className="note note-warn">Une modification annule la demande : il faudra la refaire.</p>}{c.online && <p className="meta">Le public voit la version actuelle jusqu&apos;à la prochaine publication.</p>}
        {video ? <VideoForm key={c.rev} action={editContent.bind(null, c.id, c.rev)} d={d} /> : <ArticleForm key={c.rev} action={editContent.bind(null, c.id, c.rev)} post={c.kind === "post"} d={d} author={user.name} date={d.date} />}</details>
      {c.online && <section className="panel"><h2>Retirer du site</h2><p>Le contenu disparaît tout de suite pour le public. Il reste ici et pourra être publié de nouveau.</p><ActionForm action={withdraw.bind(null, c.id)} submit="Retirer du site" className="" button="btn btn-orange btn-sm" confirm={`Retirer « ${titleOf(d)} » du site ?`} /></section>}
      {!c.live && <section className="panel"><ActionForm action={removeDraft.bind(null, c.id, c.kind)} submit="Supprimer ce brouillon" className="" button="btn btn-outline btn-sm" confirm={`Supprimer définitivement « ${titleOf(d)} » ?`} /></section>}</>
  );
}
