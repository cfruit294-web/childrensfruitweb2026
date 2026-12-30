import type { NextRequest } from "next/server";
import { audit } from "@/lib/audit";
import { getUser } from "@/lib/auth";
import { q } from "@/lib/db";
import { listYears } from "@/lib/fiscal";
import { toCsv, toPdf, toXlsx } from "@/lib/export";
import { can } from "@/lib/permissions";
import { buildReport, isReport, readFilters, REPORTS } from "@/lib/reports";
import { formatDate } from "@/lib/site";

const MIME = { pdf: "application/pdf", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", csv: "text/csv; charset=utf-8" };
export async function GET(request: NextRequest) {
  const user = await getUser(), p = Object.fromEntries(request.nextUrl.searchParams), format = p.format as keyof typeof MIME;
  if (!user || !can(user, "books.view") || !isReport(p.type ?? "") || !Object.hasOwn(MIME, format)) return new Response("Introuvable", { status: 404 });
  const kind = p.type as keyof typeof REPORTS, f = readFilters(p, await listYears()), tables = await buildReport(kind, f), title = REPORTS[kind];
  const names = async (id: number | null, table: "projects" | "accounts") => (id ? (await q<{ name: string }>(`select name from ${table} where id = $1`, [id]))[0]?.name : undefined);
  const [project, account] = await Promise.all([names(f.project, "projects"), names(f.account, "accounts")]);
  const subtitle = [f.year?.name, `Du ${formatDate(f.from)} au ${formatDate(f.to)}`, kind !== "bilan" && project && `Projet : ${project}`, kind !== "bilan" && account && `Compte : ${account}`, f.currency && `Devise : ${f.currency}`].filter(Boolean).join(". ");
  const body = format === "csv" ? toCsv(`${title}. ${subtitle}`, tables) : format === "xlsx" ? await toXlsx(title, tables) : await toPdf(title, subtitle, tables);
  await audit(q, user, "Rapport exporté", "report", kind, null, { format, from: f.from, to: f.to });
  return new Response(new Uint8Array(body), { headers: { "Content-Type": MIME[format], "Content-Disposition": `attachment; filename="${kind}-${f.from}-${f.to}.${format}"`, "Cache-Control": "private, no-store" } });
}
