import "server-only";
import { accessOf } from "@/lib/access";
import { getUser } from "@/lib/auth";
import { one } from "@/lib/db";
import type { MemberReport } from "@/lib/member-reports";
import { can } from "@/lib/permissions";

/** Un membre voit un rapport publié s'il a l'accès. Un brouillon reste à l'équipe qui le prépare et le signe. */
export async function openReport(id: string) {
  const user = await getUser();
  if (!user || !/^\d{1,12}$/.test(id)) return null;
  const report = await one<MemberReport>("select * from published_reports where id = $1", [Number(id)]);
  if (!report) return null;
  const editor = can(user, "reports.read");
  return editor || (report.status === "published" && (await accessOf(user))[report.kind]) ? { report, editor, user } : null;
}
