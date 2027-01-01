import type { NextRequest } from "next/server";
import { RESULT_STATES } from "@/lib/attempts";
import { audit } from "@/lib/audit";
import { getUser } from "@/lib/auth";
import { q } from "@/lib/db";
import { can } from "@/lib/permissions";
import { exportResults } from "@/lib/students";

const MIME = { xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", csv: "text/csv; charset=utf-8" };
/** Résultats des étudiants : mêmes filtres que l'écran. Chaque export est noté dans l'historique. */
export async function GET(request: NextRequest) {
  const user = await getUser(), p = request.nextUrl.searchParams, format = p.get("format") as keyof typeof MIME, id = (k: string) => (/^\d{1,15}$/.test(p.get(k) ?? "") ? Number(p.get(k)) : null), asked = p.get("etat") ?? "";
  if (!user || !can(user, "courses.manage") || !Object.hasOwn(MIME, format)) return new Response("Introuvable", { status: 404 });
  const scope = { course: id("formation"), user: id("etudiant"), search: (p.get("q") ?? "").replace(/\0/g, "").trim().slice(0, 100), state: Object.hasOwn(RESULT_STATES, asked) ? asked : "" };
  const { body, rows } = await exportResults(format, scope);
  await audit(q, user, "Résultats des formations exportés", "course", scope.course ?? "toutes", null, { format, lignes: rows, ...(scope.user && { etudiant: scope.user }) });
  return new Response(new Uint8Array(body), { headers: { "Content-Type": MIME[format], "Content-Disposition": `attachment; filename="resultats-formations-${new Date().toISOString().slice(0, 10)}.${format}"`, "Cache-Control": "private, no-store" } });
}
