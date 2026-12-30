import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "@/components/dons/action-form";
import { Badge, Field, Select } from "@/components/dons/fields";
import { Card, Filters } from "@/components/gestion/kit";
import { DataTable, day, Fold, PER_PAGE, pageOf, Pages, text, type Search } from "@/components/gestion/ui";
import { fileArticles } from "@/lib/articles";
import { requirePermission } from "@/lib/auth";
import { getCatalog } from "@/lib/catalog";
import { stateOf, writers } from "@/lib/contents";
import { CONTENT_KINDS, titleOf, type ArticleData, type ContentRow, type VideoData } from "@/lib/content-types";
import { q } from "@/lib/db";
import { can } from "@/lib/permissions";
import { getSetting } from "@/lib/settings";
import { CATEGORIES, normalize } from "@/lib/video";
import { newVideo, openContent, setPublishing } from "./actions";

export const metadata: Metadata = { title: "Contenus du site" };
type Line = { key: string; title: string; href?: string; kind: string; info: string; date: string; badge: [string, string]; open?: React.ReactNode };
const STATES = { "En ligne": "En ligne", "Attend un accord": "Attend un accord", Brouillon: "Brouillons", "À corriger": "À corriger", Programmé: "Programmés", Retiré: "Retirés" };
export default async function Page({ searchParams }: { searchParams: Promise<Search> }) {
  const user = await requirePermission("content.write"), p = await searchParams, videos = text(p, "type") === "videos", page = pageOf(p), words = normalize(text(p, "q")), state = text(p, "etat");
  const [rows, { accounts }, team, catalog] = await Promise.all([q<ContentRow>("select * from contents where (kind = 'video') = $1::boolean order by updated_at desc", [videos]), getSetting("publishing"), writers(q), videos ? getCatalog().catch(() => null) : null]);
  const href = (c: ContentRow) => `/gestion/contenus/${c.id}`, taken = new Map(rows.map((r) => [r.slug, r]));
  const manage = (kind: "article" | "video", key: string) => <ActionForm action={openContent.bind(null, kind, key)} submit="Gérer" className="" button="btn btn-outline btn-sm" />;
  const online: Line["badge"] = ["verified", "En ligne"], own = (c: ContentRow, info: string, date: string): Line => ({ key: String(c.id), title: titleOf(c.draft), href: href(c), kind: CONTENT_KINDS[c.kind], info, date, badge: stateOf(c), open: <Link className="btn btn-outline btn-sm" href={href(c)}>Ouvrir</Link> });
  const themes = (list: readonly (keyof typeof CATEGORIES)[]) => list.map((x) => CATEGORIES[x].label).join(", ");
  const lines: Line[] = videos
    ? [...rows.filter((c) => !catalog?.videos.some((v) => v.id === c.slug)).map((c) => own(c, themes((c.draft as VideoData).categories), c.created_at.toISOString())),
      ...(catalog?.videos ?? []).map((v): Line => { const c = taken.get(v.id), info = [themes(v.categories), v.series?.title].filter(Boolean).join(". "); return c ? { ...own(c, info, v.publishedAt), title: v.title } : { key: v.id, title: v.title, kind: "Vidéo", info, date: v.publishedAt, badge: online, open: manage("video", v.id) }; })]
    : [...rows.map((c) => own(c, (c.draft as ArticleData).author, (c.draft as ArticleData).date)), ...fileArticles().filter((a) => !taken.has(a.slug)).map((a): Line => ({ key: a.slug, title: a.fr.title, kind: "Article", info: a.author, date: a.date, badge: a.online ? online : ["draft", "Brouillon"], open: manage("article", a.slug) }))].sort((a, b) => b.date.localeCompare(a.date));
  const waiting = rows.filter((c) => c.state === "submitted"), found = lines.filter((l) => (!words || normalize(`${l.title} ${l.info}`).includes(words)) && (!state || l.badge[1].startsWith(state)));
  return (
    <><div className="head"><h1>{videos ? "Vidéos du site" : "Articles et posts"}</h1>{!videos && <p className="actions"><Link className="btn btn-green btn-sm" href="/gestion/contenus/nouveau?type=article">Écrire un article</Link><Link className="btn btn-green btn-sm" href="/gestion/contenus/nouveau?type=post">Écrire un post</Link></p>}</div>
      <p>{videos ? "Les vidéos publiques de la chaîne YouTube arrivent seules sur le site. Ici, vous changez leur titre, leur résumé, leur catégorie, vous les mettez à la une ou vous les retirez du site." : "Écrivez, relisez, puis demandez la publication."} {accounts === 2 ? "Deux comptes de l'équipe suffisent : une personne propose, une autre donne son accord." : "Un seul compte suffit pour publier."}</p>
      {accounts === 2 && team < 2 && <p className="note note-warn">Un seul compte actif peut gérer les contenus : invitez un rédacteur dans « Équipe et rôles », sinon rien ne pourra être publié.</p>}
      {waiting.length > 0 && <Card title={`Attendent un accord : ${waiting.length}`}><ul className="history">{waiting.map((c) => <li key={c.id}><Link href={href(c)}>{titleOf(c.draft)}</Link> <span className="meta">{c.submitted_by === user.id ? "votre demande" : "à relire"}</span></li>)}</ul></Card>}
      {videos && <Fold title="Ajouter une vidéo par son lien"><p>Pour une vidéo d&apos;une autre chaîne, ou « Non répertoriée » sur YouTube. Le fichier vidéo lui-même s&apos;envoie d&apos;abord sur <a href="https://studio.youtube.com" target="_blank" rel="noopener noreferrer">YouTube Studio</a>.</p><ActionForm action={newVideo} submit="Ajouter cette vidéo" button="btn btn-green btn-sm"><Field label="Lien YouTube" name="link" required maxLength={300} placeholder="https://youtu.be/…" /></ActionForm></Fold>}
      {videos && !catalog && <p className="note note-bad">YouTube ne répond pas en ce moment. Les vidéos de la chaîne reviendront dans la liste plus tard.</p>}
      <Filters action="/gestion/contenus">{videos && <input type="hidden" name="type" value="videos" />}<Field label="Rechercher" name="q" type="search" defaultValue={text(p, "q")} /><Select label="État" name="etat" empty="Tous" options={Object.entries(STATES)} defaultValue={state} /><button className="btn btn-outline btn-sm">Filtrer</button></Filters>
      <DataTable label={videos ? "Vidéos" : "Articles et posts"} empty="Rien ne correspond." head={["Titre", "Type", videos ? "Catégories" : "Auteur", "Date", "État", ""]} rows={found.slice((page - 1) * PER_PAGE, page * PER_PAGE).map((l) => ({ key: l.key, cells: [l.title, l.kind, l.info, day(l.date.slice(0, 10)), <Badge key="b" status={l.badge[0]}>{l.badge[1]}</Badge>, l.open] }))} />
      <Pages path="/gestion/contenus" params={p} page={page} total={found.length} />
      {can(user, "settings.manage") && <Fold title="Règle de publication"><ActionForm action={setPublishing} submit="Enregistrer la règle" button="btn btn-green btn-sm"><Select label="Pour publier un article, un post ou une vidéo" name="accounts" defaultValue={String(accounts)} options={[["2", "Deux comptes : un propose, un autre donne son accord"], ["1", "Un seul compte : la personne publie elle-même"]]} /></ActionForm></Fold>}</>
  );
}
