import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@/components/dons/fields";
import { DataTable, day } from "@/components/gestion/ui";
import { APPROVAL_STATUSES, STEPS, type Approval } from "@/lib/approvals";
import { requirePermission } from "@/lib/auth";
import { one, q } from "@/lib/db";
import { UserError } from "@/lib/errors";
import { formatMoney } from "@/lib/money";
import { plannedImport, type PlanEntry } from "@/lib/workbook";

export const metadata: Metadata = { title: "Import Excel" };
type Shown = { id: string; title: string; date: string; description: string; currency: string; badge: string; lines: { name: string; fund: string; debit: number; credit: number }[] };
const show = (e: PlanEntry): Shown => ({ id: e.key, title: e.reverses ? `Annulation de ${e.reverses.number}` : e.replaces ? `Nouvelle version de ${e.replaces}` : "Nouvelle écriture", badge: e.reverses ? "Annulée" : e.replaces ? "Corrigée" : "Ajoutée", ...e });
/** Ce que les signataires lisent avant de signer : chaque écriture du fichier, comptée depuis le fichier lui-même. */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("books.view");
  const { id } = await params, a = /^\d{1,12}$/.test(id) ? await one<Approval & { author: string }>("select a.*, u.name author from approvals a join users u on u.id = a.created_by where a.id = $1 and a.op = 'import'", [Number(id)]) : undefined;
  if (!a) notFound();
  let list: Shown[] = [], problem = "";
  if (a.status === "done") list = (await q<Omit<Shown, "badge">>("select e.id::text, e.number title, e.entry_date as date, e.description, e.currency, (select json_agg(json_build_object('name', c.code || ' ' || c.name, 'fund', coalesce(p.name, ''), 'debit', l.debit, 'credit', l.credit) order by l.id) from journal_lines l join accounts c on c.id = l.account_id left join projects p on p.id = l.project_id where l.entry_id = e.id) as lines from journal_entries e where e.approval_id = $1 order by e.id", [a.id])).map((e) => ({ ...e, badge: "Enregistrée" }));
  else if (STEPS[a.status]) try { list = (await plannedImport(q, a.args)).entries.map(show); } catch (e) { if (!(e instanceof UserError)) throw e; problem = e.message; }
  return (
    <><p><Link href="/gestion/validations">← Validations</Link></p>
      <div className="head"><h1>Import Excel, demande n° {a.id}</h1><Badge status={a.status === "done" ? "verified" : STEPS[a.status] ? "submitted" : "cancelled"}>{APPROVAL_STATUSES[a.status]}</Badge></div>
      <p>Envoyé par {a.author}. <a href={`/api/fichiers/${a.args[0]}`}>Télécharger le fichier importé</a></p>
      <p className="meta">{a.facts.map(([k, v]) => `${k} : ${v}`).join(". ")}.</p>
      {STEPS[a.status] && !problem && <p className="note note-warn">Rien n&apos;est encore écrit dans les comptes. Cette étape revient {STEPS[a.status]!.who}, sur la page <Link href="/gestion/validations">Validations</Link>.</p>}
      {problem && <p className="note note-bad e-text">{problem}</p>}
      {!STEPS[a.status] && a.status !== "done" && <p className="panel meta">Cette demande n&apos;a rien écrit dans les comptes. {a.reason && `Motif : ${a.reason}`}</p>}
      {list.map((e) => <section key={e.id} className="panel"><div className="head"><h2>{e.title}</h2><Badge status={e.badge === "Annulée" ? "cancelled" : "verified"}>{e.badge}</Badge></div><p>{e.description} <span className="meta">{day(e.date)}</span></p>
        <DataTable label={`Lignes, ${e.title}, ${e.description}`} empty="" head={["Compte", "Fonds", "Débit", "Crédit"]} rows={e.lines.map((l, i) => ({ key: i, cells: [l.name, l.fund, l.debit ? formatMoney(l.debit, e.currency) : "", l.credit ? formatMoney(l.credit, e.currency) : ""] }))} /></section>)}</>
  );
}
