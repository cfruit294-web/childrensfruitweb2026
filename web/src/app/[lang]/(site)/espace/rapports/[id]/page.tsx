import { reply } from "@/lib/learn-text";
import { speak } from "@/lib/lang";
import { getLang, getSay } from "@/lib/lang-server";
import type { Metadata } from "next";
import Link from "@/components/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/dons/action-form";
import { ReportTables } from "@/components/gestion/report-tables";
import { setReport } from "@/app/gestion/member-actions";
import { one } from "@/lib/db";
import { openReport } from "@/lib/member-report-access";
import { REPORT_KINDS } from "@/lib/member-reports";
import { can } from "@/lib/permissions";
import { formatDate } from "@/lib/site";

export async function generateMetadata(): Promise<Metadata> {
  const say = await getSay();
  return { title: say("Rapport", "Report") };
}
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const lang = await getLang(), say = speak(lang);
  const found = await openReport((await params).id);
  if (!found) notFound();
  const { report: r, editor, user } = found, publisher = can(user, "reports.publish");
  const waiting = editor && r.status === "draft" && (await one("select 1 from approvals where op = 'report' and args->>0 = $1::text and status in ('prepared','submitted','confirmed')", [String(r.id)]));
  return (
    <>{editor && <div className="note note-warn" lang="fr"><p>{r.status === "draft" ? "Brouillon : personne d'autre que l'équipe ne le voit. Relisez-le avant de le publier." : r.status === "published" ? "Rapport publié pour les membres autorisés." : "Rapport retiré : les membres ne le voient plus."} {waiting ? "La publication attend ses signatures." : ""} {can(user, "books.view") && <Link href="/gestion/validations">Validations</Link>} {publisher && <Link href="/gestion/publications">Tous les rapports</Link>}</p>
        {r.status === "draft" && !waiting && publisher && <ActionForm action={setReport.bind(null, r.id, true)} submit="Demander la publication" className="" button="btn btn-green btn-sm" once />}{r.status === "published" && publisher && user.role !== "accountant" && <ActionForm action={setReport.bind(null, r.id, false)} submit="Retirer ce rapport" className="" button="btn btn-orange btn-sm" confirm="Retirer ce rapport ?" />}</div>}
      <p className="meta">{reply(lang, REPORT_KINDS[r.kind])}, {say("du", "from")} {formatDate(r.date_from, lang)} {say("au", "to")} {formatDate(r.date_to, lang)}</p>{lang === "en" && <p className="meta">Our team writes its reports in French.</p>}<h1 lang="fr">{r.title}</h1>
      <p className="actions"><a className="btn btn-gold btn-sm" href={`/espace/rapports/${r.id}/pdf`}>{say("Télécharger en PDF", "Download as PDF")}</a>{r.file_id && <a className="btn btn-outline btn-sm" href={`/api/fichiers/${r.file_id}`}>{say("Document joint", "Attached document")}</a>}</p>
      {r.message && <p className="panel e-text" lang="fr">{r.message}</p>}
      <h2>{say("Les chiffres", "The figures")}</h2><div lang="fr"><ReportTables tables={r.data} /></div>{!r.data.length && <p className="panel">{say("Aucun mouvement sur cette période.", "No activity in this period.")}</p>}</>
  );
}
