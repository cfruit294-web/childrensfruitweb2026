import type { Metadata } from "next";
import { ActionForm } from "@/components/dons/action-form";
import { Badge, Field, Select } from "@/components/dons/fields";
import { Filters } from "@/components/gestion/kit";
import { DataTable, PER_PAGE, pageOf, Pages, stamp, text, type Search } from "@/components/gestion/ui";
import { requirePermission } from "@/lib/auth";
import { one, q } from "@/lib/db";
import { mailReady } from "@/lib/notify";
import { deleteSubscriber, sendWelcomes } from "./actions";

export const metadata: Metadata = { title: "Newsletter" };
type Row = { id: number; email: string; subscribed_at: Date; unsubscribed_at: Date | null; email_status: string | null; last_error: string | null };
const MAIL: Record<string, string> = { sent: "Envoyé", pending: "En attente", sending: "En cours", failed: "Échec", not_configured: "Pas encore envoyé" };
export default async function Page({ searchParams }: { searchParams: Promise<Search> }) {
  await requirePermission("newsletter.manage");
  const p = await searchParams, page = pageOf(p), state = text(p, "etat"), args = [text(p, "q").replace(/[\\%_]/g, "\\$&"), state];
  const from = "from subscribers s left join notifications n on n.id = s.welcome_id where s.email ilike '%' || $1 || '%' and case $2::text when 'inscrits' then s.unsubscribed_at is null when 'desinscrits' then s.unsubscribed_at is not null else true end";
  const [rows, count, c] = await Promise.all([
    q<Row>(`select s.*, n.email_status, n.last_error ${from} order by s.subscribed_at desc, s.id desc limit ${PER_PAGE} offset ${(page - 1) * PER_PAGE}`, args),
    one<{ n: number }>(`select count(*)::int n ${from}`, args),
    one<Record<"active" | "month" | "gone" | "waiting", number>>(`select count(*) filter (where unsubscribed_at is null)::int active, count(*) filter (where unsubscribed_at is null and subscribed_at >= date_trunc('month', now()))::int as month,
      count(*) filter (where unsubscribed_at is not null)::int gone, count(*) filter (where unsubscribed_at is null and n.email_status in ('not_configured', 'failed'))::int waiting from subscribers s left join notifications n on n.id = s.welcome_id`),
  ]);
  return (
    <><div className="head"><h1>Abonnés à la newsletter</h1>{c!.active > 0 && <a className="btn btn-outline btn-sm" href="/gestion/newsletter/export">Télécharger les adresses (CSV)</a>}</div>
      <dl className="tiles">
        <div><dt>Abonnés</dt><dd>{c!.active}</dd></div>
        <div><dt>Nouveaux ce mois-ci</dt><dd>{c!.month}</dd></div>
        <div><dt>Désinscrits</dt><dd>{c!.gone}</dd></div>
      </dl>
      {!mailReady() && <p className="note note-warn">Les e-mails ne sont pas configurés sur le serveur : les adresses sont enregistrées, mais le message de remerciement ne part pas encore. Vous pourrez l&apos;envoyer ici dès que ce sera fait.</p>}
      {mailReady() && c!.waiting > 0 && <div className="note note-warn"><p>{c!.waiting} abonné(s) n&apos;ont pas encore reçu le message de remerciement.</p><ActionForm action={sendWelcomes} submit="Envoyer les remerciements en attente" className="" button="btn btn-outline btn-sm" /></div>}
      <Filters action="/gestion/newsletter"><Field label="Rechercher une adresse" name="q" type="search" defaultValue={text(p, "q")} /><Select label="État" name="etat" empty="Tous" options={[["inscrits", "Inscrits"], ["desinscrits", "Désinscrits"]]} defaultValue={state} /><button className="btn btn-outline btn-sm">Filtrer</button></Filters>
      <DataTable label="Abonnés à la newsletter" empty="Aucune adresse." head={["Adresse e-mail", "Inscription", "Message de remerciement", "État", ""]} rows={rows.map((s) => ({ key: s.id, cells: [
        s.email, stamp(s.subscribed_at), <>{MAIL[s.email_status ?? ""] ?? "Aucun"}{s.last_error && <small>{s.last_error}</small>}</>,
        <><Badge status={s.unsubscribed_at ? "cancelled" : "verified"}>{s.unsubscribed_at ? "Désinscrit" : "Inscrit"}</Badge>{s.unsubscribed_at && <small>{stamp(s.unsubscribed_at)}</small>}</>,
        <ActionForm key="d" action={deleteSubscriber.bind(null, s.id)} submit="Supprimer" className="" button="btn btn-outline btn-sm" confirm={`Supprimer définitivement ${s.email} ?`} />] }))} />
      <Pages path="/gestion/newsletter" params={p} page={page} total={count!.n} /></>
  );
}
