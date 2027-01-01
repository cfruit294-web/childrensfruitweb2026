import { getUser } from "@/lib/auth";
import { hasDb, one } from "@/lib/db";
import { loadFile } from "@/lib/files";
import { can } from "@/lib/permissions";

/** Photo d'une formation suivie, dans un chapitre ouvert. */
const follows = async (user: number, id: string) => Boolean(await one(`select 1 from enrollments e join course_versions v on v.id = e.version_id where e.user_id = $1 and may_study(e.id) and (v.cover = '/media/' || $2::text or position('/media/' || $2::text in v.description) > 0
  or exists (select 1 from resources r join lessons l on l.id = r.lesson_id where r.version_id = v.id and position('/media/' || $2::text in r.body) > 0 and chapter_open(e.id, l.chapter_id))) limit 1`, [user, id]));
/** Photo d'un contenu ou couverture d'une formation : publique seulement si l'élément est en ligne. Sinon, l'équipe seule la voit. */
export async function GET(_: Request, { params }: RouteContext<"/media/[id]">) {
  const { id } = await params, refuse = () => new Response("Introuvable", { status: 404 });
  if (!hasDb() || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id)) return refuse();
  const open = Boolean(await one(`select 1 from contents where online and position('/media/' || $1::text in live::text) > 0
    union all select 1 from courses c join course_versions v on v.course_id = c.id where c.status = 'published' and (v.cover = '/media/' || $1::text or position('/media/' || $1::text in v.description) > 0)
      and v.number = (select max(number) from course_versions where course_id = c.id and status = 'published') limit 1`, [id]));
  if (!open) { const user = await getUser(); if (!user || !(can(user, "content.write") || can(user, "courses.manage") || (await follows(user.id, id)))) return refuse(); }
  const file = await loadFile(id);
  if (!file || file.kind !== "media") return refuse();
  return new Response(Buffer.from(file.data), { headers: { "Content-Type": file.mime, "Content-Disposition": "inline", "Cache-Control": open ? "public, max-age=3600, s-maxage=3600" : "private, no-store" } });
}
