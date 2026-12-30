import { audit } from "@/lib/audit";
import { getUser } from "@/lib/auth";
import { q } from "@/lib/db";
import { csvText } from "@/lib/export";
import { can } from "@/lib/permissions";

export async function GET() {
  const user = await getUser();
  if (!user || !can(user, "newsletter.manage")) return new Response("Introuvable", { status: 404 });
  const rows = await q<{ email: string; day: string }>("select email, to_char(subscribed_at, 'YYYY-MM-DD') as day from subscribers where unsubscribed_at is null order by id");
  await audit(q, user, "Abonnés newsletter exportés", "subscriber", "liste", null, { nombre: rows.length });
  return new Response(csvText([["E-mail", "Inscription"], ...rows.map((r) => [r.email, r.day])]), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="abonnes-newsletter.csv"', "Cache-Control": "private, no-store" } });
}
