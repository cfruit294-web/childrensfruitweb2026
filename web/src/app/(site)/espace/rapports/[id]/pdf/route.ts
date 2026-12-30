import { toPdf } from "@/lib/export";
import { fileResponse } from "@/lib/files";
import { openReport } from "@/lib/member-report-access";
import { REPORT_KINDS } from "@/lib/member-reports";
import { formatDate } from "@/lib/site";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const found = await openReport((await params).id);
  if (!found) return new Response("Introuvable", { status: 404 });
  const r = found.report;
  return fileResponse({ name: `${r.title}.pdf`, mime: "application/pdf", data: await toPdf(r.title, `${REPORT_KINDS[r.kind]}. Du ${formatDate(r.date_from)} au ${formatDate(r.date_to)}${r.status === "draft" ? ". Brouillon" : ""}`, r.data) });
}
