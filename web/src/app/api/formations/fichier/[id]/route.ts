import { getUser, limit } from "@/lib/auth";
import { hasDb } from "@/lib/db";
import { fileResponse, loadFile } from "@/lib/files";
import { readable } from "@/lib/media";
import { can } from "@/lib/permissions";
import { readUrl, storageReady } from "@/lib/storage";

/** Vidéo ou PDF d'une leçon. Le droit est vérifié ici ; le stockage donne ensuite le fichier avec une adresse de courte durée. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, ask = new URL(request.url).searchParams, user = hasDb() ? await getUser() : null, no = () => new Response("Introuvable", { status: 404, headers: { "Cache-Control": "no-store" } });
  const f = user && /^\d{1,15}$/.test(id) ? await readable(user.id, can(user, "courses.manage"), Number(id)) : undefined;
  if (!f) return no();
  if (await limit("fichier", String(user!.id), 600, 10).then(() => false, () => true)) return new Response("Trop de demandes", { status: 429, headers: { "Cache-Control": "no-store" } });
  if (ask.has("miniature")) { const image = f.poster && (await loadFile(f.poster)); return image ? fileResponse(image, true) : no(); }
  if (!storageReady()) return no();
  const url = readUrl(f.storage_key, f.mime), headers = { "Cache-Control": "private, no-store" };
  return ask.has("adresse") ? Response.json({ url }, { headers }) : new Response(null, { status: 302, headers: { ...headers, Location: url } });
}
