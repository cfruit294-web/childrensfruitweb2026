import { clientIp, limit } from "@/lib/auth";
import { publicFile } from "@/lib/certificates";
import { hasDb } from "@/lib/db";
import { UserError } from "@/lib/errors";
import { fileResponse, loadFile } from "@/lib/files";

/** Le certificat, pour une personne qui a son code ou son numéro de vérification. Jamais s'il est révoqué. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!hasDb() || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id)) return new Response("Introuvable", { status: 404 });
  try { await limit("certificat-pdf", await clientIp(), 60, 10); } catch (e) { if (!(e instanceof UserError)) throw e; return new Response(e.message, { status: 429 }); }
  const found = await publicFile(id), file = found && (await loadFile(found));
  return file ? fileResponse(file, !new URL(request.url).searchParams.has("telecharger")) : new Response("Introuvable", { status: 404 });
}
