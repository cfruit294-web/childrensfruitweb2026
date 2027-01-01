import { getUser } from "@/lib/auth";
import { getCourse, getTree, getVersions } from "@/lib/courses";
import { can } from "@/lib/permissions";
import { questionTemplate } from "@/lib/question-import";

/** Modèle Excel des questions, avec les chapitres de la formation. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getUser(), { id } = await params, course = user && can(user, "courses.manage") && /^\d{1,12}$/.test(id) ? await getCourse(Number(id)) : undefined;
  if (!course) return new Response("Introuvable", { status: 404 });
  const [v] = await getVersions(course.id), body = await questionTemplate(await getTree(v.id), v.language === "en");
  return new Response(new Uint8Array(body), { headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": `attachment; filename="questions-${course.slug}.xlsx"`, "Cache-Control": "private, no-store" } });
}
