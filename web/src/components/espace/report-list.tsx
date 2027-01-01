import { reply } from "@/lib/learn-text";
import { speak } from "@/lib/lang";
import { getLang } from "@/lib/lang-server";
import Link from "@/components/link";
import { requireAccess } from "@/lib/access";
import { q } from "@/lib/db";
import { REPORT_KINDS, type MemberReport, type MemberReportKind } from "@/lib/member-reports";
import { formatDate } from "@/lib/site";

export async function ReportList({ kind }: { kind: MemberReportKind }) {
  const lang = await getLang(), say = speak(lang);
  await requireAccess(kind);
  const list = await q<MemberReport>("select id, title, date_from, date_to, published_at from published_reports where kind = $1 and status = 'published' order by date_to desc, id desc", [kind]);
  return <><h1>{reply(lang, REPORT_KINDS[kind])}</h1>{list.length ? <ul className="e-missions">{list.map((r) => <li key={r.id} className="panel e-mission"><p className="meta">{say("Du", "From")} {formatDate(r.date_from, lang)} {say("au", "to")} {formatDate(r.date_to, lang)}</p><h2><Link href={`/espace/rapports/${r.id}`}>{r.title}</Link></h2></li>)}</ul> : <p className="panel">{say("Aucun rapport n'est encore publié. Vous serez prévenu dans votre espace.", "No report has been published yet. You will be notified in your account.")}</p>}</>;
}
