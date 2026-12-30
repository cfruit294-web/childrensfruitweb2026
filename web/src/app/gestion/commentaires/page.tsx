import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "@/components/dons/action-form";
import { Badge, Field, Select } from "@/components/dons/fields";
import { Filters } from "@/components/gestion/kit";
import { DataTable, PER_PAGE, pageOf, Pages, stamp, text, type Search } from "@/components/gestion/ui";
import { requirePermission } from "@/lib/auth";
import { one, q } from "@/lib/db";
import { setComment } from "../member-actions";

export const metadata: Metadata = { title: "Commentaires" };
type Row = { id: number; body: string; video_title: string; video_href: string; name: string; email: string; hidden_at: Date | null; created_at: Date; reports: number };
const STATES = { signales: "Signalés", visibles: "Visibles", masques: "Masqués" };
export default async function Page({ searchParams }: { searchParams: Promise<Search> }) {
  await requirePermission("comments.manage");
  const p = await searchParams, page = pageOf(p), state = text(p, "etat"), args = [text(p, "q").replace(/[\\%_]/g, "\\$&"), state];
  const from = `from (select c.*, u.name, u.email, (select count(*)::int from comment_reports r where r.comment_id = c.id) reports from comments c join users u on u.id = c.user_id) c
    where ($1::text = '' or concat_ws(' ', body, name, email, video_title) ilike '%' || $1 || '%') and case $2::text when 'signales' then reports > 0 and hidden_at is null when 'visibles' then hidden_at is null when 'masques' then hidden_at is not null else true end`;
  const [rows, count] = await Promise.all([q<Row>(`select id, body, video_title, video_href, name, email, hidden_at, created_at, reports ${from} order by (reports > 0 and hidden_at is null) desc, id desc limit ${PER_PAGE} offset ${(page - 1) * PER_PAGE}`, args), one<{ n: number }>(`select count(*)::int n ${from}`, args)]);
  return (
    <><h1>Commentaires des vidéos</h1><p>Un commentaire est publié tout de suite. Masquez ce qui ne convient pas : il disparaît du site, et vous pouvez le remettre. Pour bloquer une personne, désactivez son compte.</p>
      <Filters action="/gestion/commentaires"><Field label="Rechercher" name="q" type="search" defaultValue={text(p, "q")} /><Select label="État" name="etat" empty="Tous" options={Object.entries(STATES)} defaultValue={state} /><button className="btn btn-outline btn-sm">Filtrer</button></Filters>
      <DataTable label="Commentaires" empty="Aucun commentaire." head={["Commentaire", "Personne", "Vidéo", "État", ""]} rows={rows.map((c) => ({ key: c.id, cells: [
        <span key="b" className="e-text">{c.body}</span>, <>{c.name}<small>{c.email}</small></>, <><Link href={c.video_href}>{c.video_title}</Link><small>{stamp(c.created_at)}</small></>,
        <>{<Badge status={c.hidden_at ? "cancelled" : c.reports ? "rejected" : "verified"}>{c.hidden_at ? "Masqué" : c.reports ? "Signalé" : "Visible"}</Badge>}{c.reports > 0 && <small>{c.reports} signalement{c.reports > 1 ? "s" : ""}</small>}</>,
        <div key="a" className="actions"><ActionForm action={setComment.bind(null, c.id, c.hidden_at ? "show" : "hide")} submit={c.hidden_at ? "Remettre" : "Masquer"} className="" button={`btn btn-sm ${c.hidden_at ? "btn-green" : "btn-orange"}`} />{c.reports > 0 && !c.hidden_at && <ActionForm action={setComment.bind(null, c.id, "keep")} submit="Garder" className="" button="btn btn-outline btn-sm" />}</div>] }))} />
      <Pages path="/gestion/commentaires" params={p} page={page} total={count!.n} /></>
  );
}
