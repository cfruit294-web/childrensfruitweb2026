import type { NextRequest } from "next/server";
import { audit } from "@/lib/audit";
import { getUser } from "@/lib/auth";
import { q } from "@/lib/db";
import { toBook, toPdf, toSheet } from "@/lib/export";
import { calendarYear, currentYear, listYears } from "@/lib/fiscal";
import { can } from "@/lib/permissions";
import { buildReport, REPORTS, yearFilters, type ReportKind } from "@/lib/reports";
import { formatDate } from "@/lib/site";
import { exportWorkbook } from "@/lib/workbook";

const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const PDF: ReportKind[] = ["bilan", "resultat", "balance", "tresorerie"], ALL: ReportKind[] = [...PDF, "grand-livre", "journal"];
/** ?quoi=dossier (Excel), pdf (dossier à imprimer) ou travail (fichier à compléter puis à importer). */
export async function GET(request: NextRequest, { params }: RouteContext<"/gestion/exercices/[id]/export">) {
  const user = await getUser(), { id } = await params, what = request.nextUrl.searchParams.get("quoi"), years = await listYears();
  const now = currentYear(years), y = id === "0" ? (now.id ? calendarYear(now.starts_on.slice(0, 4)) : now) : years.find((x) => String(x.id) === id);
  if (!user || !can(user, "books.view") || !y || !["dossier", "pdf", "travail"].includes(what ?? "") || (what === "travail" && (!y.id || !can(user, "books.write")))) return new Response("Introuvable", { status: 404 });
  const f = yearFilters(y, years), title = `Dossier annuel, ${y.name}`, period = `Du ${formatDate(y.starts_on)} au ${formatDate(y.ends_on)}${y.status === "closed" ? ". Exercice clôturé" : ". Exercice ouvert : chiffres provisoires"}`;
  const parts = async (kinds: ReportKind[]) => Promise.all(kinds.map(async (k) => ({ name: REPORTS[k], tables: await buildReport(k, f) })));
  const body = what === "travail" ? await exportWorkbook(y)
    : what === "pdf" ? await toPdf(title, period, (await parts(PDF)).flatMap((p) => p.tables.map((t) => ({ ...t, title: `${p.name}. ${t.title}` }))))
    : await toBook((await parts(ALL)).map((p) => toSheet(p.name, `${p.name}, ${y.name}. ${period}`, p.tables)));
  await audit(q, user, what === "travail" ? "Fichier de travail téléchargé" : "Dossier annuel exporté", "report", y.id || y.name, null, { format: what === "pdf" ? "pdf" : "xlsx", from: y.starts_on, to: y.ends_on });
  const name = `${what === "travail" ? "Fichier de travail" : "Dossier annuel"} ${y.name}.${what === "pdf" ? "pdf" : "xlsx"}`;
  return new Response(new Uint8Array(body), { headers: { "Content-Type": what === "pdf" ? "application/pdf" : XLSX, "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(name)}`, "Cache-Control": "private, no-store" } });
}
