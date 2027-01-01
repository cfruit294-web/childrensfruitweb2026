import type { NextRequest } from "next/server";
import { getUser } from "@/lib/auth";
import { one } from "@/lib/db";
import { fileResponse, loadFile } from "@/lib/files";
import { can } from "@/lib/permissions";

/** Sa propre signature active, et aucune autre. */
export async function GET(request: NextRequest) {
  const user = await getUser(), slot = request.nextUrl.searchParams.get("emplacement") ?? "";
  const s = user && can(user, "certificates.sign") ? await one<{ file_id: string }>("select file_id from signatures where user_id = $1 and slot = $2 and withdrawn_at is null", [user.id, slot.replace(/\0/g, "")]) : undefined;
  const file = s && (await loadFile(s.file_id));
  return file ? fileResponse(file, true) : new Response("Introuvable", { status: 404 });
}
