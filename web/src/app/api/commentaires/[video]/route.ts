import { clientIp, getUser, limit } from "@/lib/auth";
import { isVideoId, listComments } from "@/lib/comments";
import { hasDb } from "@/lib/db";
import { UserError } from "@/lib/errors";

const headers = { "Cache-Control": "private, no-store" };
/** Commentaires visibles d'une vidéo. ?avant=12 donne les plus anciens. */
export async function GET(req: Request, { params }: { params: Promise<{ video: string }> }) {
  const { video } = await params, before = new URL(req.url).searchParams.get("avant") ?? "";
  if (!isVideoId(video) || (before && !/^\d{1,15}$/.test(before))) return Response.json({ erreur: "Introuvable" }, { status: 404, headers });
  if (!hasDb()) return Response.json({ erreur: "Indisponible" }, { status: 503, headers });
  try {
    await limit("commentaires-lecture", await clientIp(), 300, 10);
    return Response.json(await listComments(video, await getUser(), before ? Number(before) : null), { headers });
  } catch (e) {
    if (e instanceof UserError) return Response.json({ erreur: e.message }, { status: 429, headers });
    throw e;
  }
}
