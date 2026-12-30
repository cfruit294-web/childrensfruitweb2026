import Link from "next/link";
import { requireAccess } from "@/lib/access";
import { q } from "@/lib/db";
import { REPORT_KINDS, type MemberReport, type MemberReportKind } from "@/lib/member-reports";
import { formatDate } from "@/lib/site";

export async function ReportList({ kind }: { kind: MemberReportKind }) {
  await requireAccess(kind);
  const list = await q<MemberReport>("select id, title, date_from, date_to, published_at from published_reports where kind = $1 and status = 'published' order by date_to desc, id desc", [kind]);
  return <><h1>{REPORT_KINDS[kind]}</h1>{list.length ? <ul className="e-missions">{list.map((r) => <li key={r.id} className="panel e-mission"><p className="meta">Du {formatDate(r.date_from)} au {formatDate(r.date_to)}</p><h2><Link href={`/espace/rapports/${r.id}`}>{r.title}</Link></h2></li>)}</ul> : <p className="panel">Aucun rapport n&apos;est encore publié. Vous serez prévenu dans votre espace.</p>}</>;
}
