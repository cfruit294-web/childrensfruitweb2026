import { getUser } from "@/lib/auth";
import { hasDb, one } from "@/lib/db";
import { loadFile } from "@/lib/files";
import { can } from "@/lib/permissions";

/** Photo d'un contenu : publique seulement si ce contenu est en ligne. Avant, l'équipe seule la voit. */
export async function GET(_: Request, { params }: RouteContext<"/media/[id]">) {
  const { id } = await params, refuse = () => new Response("Introuvable", { status: 404 });
  if (!hasDb() || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id)) return refuse();
  const open = Boolean(await one("select 1 from contents where online and position('/media/' || $1::text in live::text) > 0", [id]));
  if (!open) { const user = await getUser(); if (!user || !can(user, "content.write")) return refuse(); }
  const file = await loadFile(id);
  if (!file || file.kind !== "media") return refuse();
  return new Response(Buffer.from(file.data), { headers: { "Content-Type": file.mime, "Content-Disposition": "inline", "Cache-Control": open ? "public, max-age=3600, s-maxage=3600" : "private, no-store" } });
}
