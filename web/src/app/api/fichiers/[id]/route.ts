import { accessOf } from "@/lib/access";
import type { AccessMap } from "@/lib/access-rules";
import { getUser } from "@/lib/auth";
import { one } from "@/lib/db";
import { fileResponse, loadFile } from "@/lib/files";
import { can } from "@/lib/permissions";

const reportOf = (file: string, access: AccessMap) => one("select 1 from published_reports where file_id = $1::uuid and status = 'published' and ((kind = 'activity' and $2::boolean) or (kind = 'finance' and $3::boolean))", [file, access.activity, access.finance]);
/** Un fichier privé n'a pas d'adresse publique : chaque lecture vérifie qui demande. */
export async function GET(request: Request, { params }: RouteContext<"/api/fichiers/[id]">) {
  const { id } = await params;
  const user = await getUser();
  const refuse = () => new Response("Introuvable", { status: 404 });
  if (!user || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id)) return refuse();
  const file = await loadFile(id);
  if (!file) return refuse();
  const allowed =
    file.kind === "proof" ? can(user, "donations.view")
    : file.kind === "document" ? can(user, "books.view")
    : file.kind === "receipt" ? can(user, "donations.view") || Boolean(await one("select 1 from receipts r join donations d on d.id = r.donation_id where r.file_id = $1::uuid and d.user_id = $2 and r.revoked_at is null", [id, user.id]))
    : file.kind === "report" ? can(user, "reports.publish") || Boolean(await reportOf(id, await accessOf(user)))
    : can(user, "settings.manage");
  return allowed ? fileResponse(file, new URL(request.url).searchParams.has("voir")) : refuse();
}
