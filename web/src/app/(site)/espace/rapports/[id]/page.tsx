import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/dons/action-form";
import { ReportTables } from "@/components/gestion/report-tables";
import { setReport } from "@/app/gestion/member-actions";
import { one } from "@/lib/db";
import { openReport } from "@/lib/member-report-access";
import { REPORT_KINDS } from "@/lib/member-reports";
import { can } from "@/lib/permissions";
import { formatDate } from "@/lib/site";

export const metadata: Metadata = { title: "Rapport" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const found = await openReport((await params).id);
  if (!found) notFound();
  const { report: r, editor, user } = found, publisher = can(user, "reports.publish");
  const waiting = editor && r.status === "draft" && (await one("select 1 from approvals where op = 'report' and args->>0 = $1::text and status in ('prepared','submitted','confirmed')", [String(r.id)]));
  return (
    <>{editor && <div className="note note-warn"><p>{r.status === "draft" ? "Brouillon : personne d'autre que l'équipe ne le voit. Relisez-le avant de le publier." : r.status === "published" ? "Rapport publié pour les membres autorisés." : "Rapport retiré : les membres ne le voient plus."} {waiting ? "La publication attend ses signatures." : ""} {can(user, "books.view") && <Link href="/gestion/validations">Validations</Link>} {publisher && <Link href="/gestion/publications">Tous les rapports</Link>}</p>
        {r.status === "draft" && !waiting && publisher && <ActionForm action={setReport.bind(null, r.id, true)} submit="Demander la publication" className="" button="btn btn-green btn-sm" once />}{r.status === "published" && publisher && user.role !== "accountant" && <ActionForm action={setReport.bind(null, r.id, false)} submit="Retirer ce rapport" className="" button="btn btn-orange btn-sm" confirm="Retirer ce rapport ?" />}</div>}
      <p className="meta">{REPORT_KINDS[r.kind]}, du {formatDate(r.date_from)} au {formatDate(r.date_to)}</p><h1>{r.title}</h1>
      <p className="actions"><a className="btn btn-gold btn-sm" href={`/espace/rapports/${r.id}/pdf`}>Télécharger en PDF</a>{r.file_id && <a className="btn btn-outline btn-sm" href={`/api/fichiers/${r.file_id}`}>Document joint</a>}</p>
      {r.message && <p className="panel e-text">{r.message}</p>}
      <h2>Les chiffres</h2><ReportTables tables={r.data} />{!r.data.length && <p className="panel">Aucun mouvement sur cette période.</p>}</>
  );
}
