import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "@/components/dons/action-form";
import { Badge } from "@/components/dons/fields";
import { DataTable, PER_PAGE, pageOf, Pages, stamp, type Search } from "@/components/gestion/ui";
import { requireUser } from "@/lib/auth";
import { one, q } from "@/lib/db";
import { mailReady } from "@/lib/notify";
import { can } from "@/lib/permissions";
import { markStaffRead, openNote, retryMail } from "../actions";

export const metadata: Metadata = { title: "Notifications" };
const MAIL = { none: "Pas d'adresse", not_configured: "Non envoyé : e-mails non configurés", pending: "En attente", sending: "En cours", sent: "Envoyé", failed: "Échec" } as const;
type Note = { id: number; title: string; body: string; link: string; created_at: Date; read_at: Date | null; donation_id: number | null; name: string | null; email_status: keyof typeof MAIL; last_error: string };
export default async function Page({ searchParams }: { searchParams: Promise<Search> }) {
  const user = await requireUser(), p = await searchParams, page = pageOf(p), gifts = can(user, "donations.manage");
  const [mine, donors, count] = await Promise.all([
    q<Note>("select * from notifications where user_id = $1 and not for_donor order by id desc limit $2 offset $3", [user.id, PER_PAGE, (page - 1) * PER_PAGE]),
    gifts ? q<Note>("select n.*, d.name from notifications n join donations d on d.id = n.donation_id where n.for_donor order by n.id desc limit 50") : [],
    one<{ n: number; unread: number }>("select count(*)::int n, count(*) filter (where read_at is null)::int unread from notifications where user_id = $1 and not for_donor", [user.id]),
  ]);
  return (
    <><h1>Notifications</h1>
      <p className="meta">{count!.unread} non lue(s), {count!.n} au total.</p>
      {mine.length ? <ul className="a-notes panel">{mine.map((n) => <li key={n.id} className={n.read_at ? "" : "new"}><div>{n.read_at ? n.title : <strong>{n.title}</strong>}<small>{n.body}</small><small>{stamp(n.created_at)}</small></div>{(n.link || !n.read_at) && <form action={openNote.bind(null, n.id)}><button className="btn btn-outline btn-sm" aria-label={`${n.link ? "Ouvrir" : "Marquer comme lue"} : ${n.title}`}>{n.link ? "Ouvrir" : "Marquer comme lue"}</button></form>}</li>)}</ul> : <p className="panel meta">Aucune notification.</p>}
      {count!.unread > 0 && <ActionForm action={markStaffRead} submit="Tout marquer comme lu" className="" button="btn btn-outline btn-sm" />}
      <Pages path="/gestion/notifications" params={p} page={page} total={count!.n} />
      {gifts && <><h2>Messages aux donateurs</h2>
        {!mailReady() && <p className="note note-warn">Les e-mails ne sont pas configurés sur le serveur : aucun de ces messages n&apos;est parti. Les donateurs les voient dans leur espace ; vous pouvez aussi leur écrire par WhatsApp depuis la fiche du don.</p>}
        <DataTable label="Messages aux donateurs" empty="Aucun message." head={["Date", "Donateur", "Message", "E-mail"]} rows={donors.map((n) => ({ key: n.id, cells: [stamp(n.created_at), <Link key="d" href={`/gestion/dons/${n.donation_id}`}>{n.name}</Link>, <>{n.title}<small>{n.body}</small></>, <><Badge status={n.email_status === "sent" ? "verified" : n.email_status === "failed" ? "rejected" : "draft"}>{MAIL[n.email_status]}</Badge>{n.last_error && <small>{n.last_error}</small>}</>] }))} />
        {mailReady() && <ActionForm action={retryMail} submit="Envoyer les e-mails en attente" className="" button="btn btn-outline btn-sm" />}</>}</>
  );
}
