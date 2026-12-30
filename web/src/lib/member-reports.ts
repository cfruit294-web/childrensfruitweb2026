import "server-only";
import { getCatalog } from "@/lib/catalog";
import { q } from "@/lib/db";
import { getEvents } from "@/lib/home";
import { buildReport, type Table } from "@/lib/reports";

export const REPORT_KINDS = { activity: "Rapport d'activité", finance: "Rapport financier" } as const;
export type MemberReportKind = keyof typeof REPORT_KINDS;
export type MemberReport = { id: number; kind: MemberReportKind; title: string; date_from: string; date_to: string; message: string; data: Table[]; file_id: string | null; status: "draft" | "published" | "withdrawn"; created_at: Date; published_at: Date | null };

const list = (title: string, columns: string[], rows: Table["rows"], numbers: number[] = []): Table => ({ title, currency: "", columns: columns.map((label, i) => (numbers.includes(i) ? { label, kind: "int" } : label === "Date" ? { label, kind: "date" } : { label })), rows });

/** Chiffres réels de la période, sans aucun nom de donateur ni de bénévole. */
export async function snapshot(kind: MemberReportKind, from: string, to: string): Promise<Table[]> {
  if (kind === "finance") {
    const filters = { from, to, project: null, account: null, currency: "" };
    const [result, funds] = await Promise.all([
      buildReport("resultat", filters),
      q<{ currency: string; name: string; received: number; spent: number }>(`select e.currency, p.name, sum(case when a.type = 'income' then l.credit - l.debit else 0 end)::bigint received, sum(case when a.type = 'expense' then l.debit - l.credit else 0 end)::bigint spent
        from journal_lines l join journal_entries e on e.id = l.entry_id join accounts a on a.id = l.account_id join projects p on p.id = l.project_id where a.type in ('income','expense') and e.entry_date between $1::date and $2::date group by 1, 2 order by 1, 3 desc`, [from, to]),
    ]);
    const byProject = [...new Set(funds.map((f) => f.currency))].map((currency): Table => ({ title: "Par projet", currency, columns: [{ label: "Projet" }, { label: "Reçu", kind: "money" }, { label: "Dépensé", kind: "money" }], rows: funds.filter((f) => f.currency === currency).map((f) => [f.name, f.received, f.spent]) }));
    return [...result, ...byProject];
  }
  const inside = (d: string) => d.slice(0, 10) >= from && d.slice(0, 10) <= to;
  const [missions, people, catalog, events] = await Promise.all([
    q<{ title: string; category: string; n: number }>("select m.title, m.category, count(*)::int n from commitments c join missions m on m.id = c.mission_id where c.status = 'validated' and c.validated_at::date between $1::date and $2::date group by m.id order by max(c.validated_at)", [from, to]),
    q<{ n: number }>("select count(distinct user_id)::int n from commitments where status = 'validated' and validated_at::date between $1::date and $2::date", [from, to]),
    getCatalog(), getEvents(),
  ]);
  const videos = catalog.videos.filter((v) => inside(v.publishedAt)), past = events.past.filter((e) => inside(e.start));
  return [
    list("En bref", ["Activité", "Nombre"], [["Missions accomplies", missions.length], ["Personnes qui ont servi", people[0].n], ["Événements", past.length], ["Vidéos publiées", videos.length]], [1]),
    ...(missions.length ? [list("Missions accomplies", ["Mission", "Domaine", "Personnes"], missions.map((m) => [m.title, m.category, m.n]), [2])] : []),
    ...(past.length ? [list("Événements", ["Date", "Événement", "Lieu"], past.map((e) => [e.start.slice(0, 10), e.title, e.place]))] : []),
    ...(videos.length ? [list("Vidéos publiées", ["Date", "Titre"], videos.map((v) => [v.publishedAt.slice(0, 10), v.title]))] : []),
  ];
}
