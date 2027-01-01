import { after } from "next/server";
import { getUser, limit } from "@/lib/auth";
import { hasDb, tx } from "@/lib/db";
import { UserError } from "@/lib/errors";
import { readDocument, startLesson, watch } from "@/lib/learning";
import { flushMail } from "@/lib/notify";

const headers = { "Cache-Control": "private, no-store" };
const no = (erreur: string, status: number) => Response.json({ erreur }, { status, headers });
const whole = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0;

/** Avancement d'une leçon : { lecon } à l'ouverture, puis { ressource, secondes, position } pendant la vidéo, ou { ressource, secondes, page, pages } pour un PDF. Le serveur décide seul de ce qui compte. */
export async function POST(req: Request) {
  if (req.headers.get("sec-fetch-site") && req.headers.get("sec-fetch-site") !== "same-origin") return no("Refusé", 403);
  const user = hasDb() ? await getUser() : null;
  if (!user) return no("Votre session a expiré. Reconnectez-vous.", 401);
  const b = await req.json().catch(() => null) as Record<string, unknown> | null;
  try {
    await limit("progression", String(user.id), 900, 10);
    if (whole(b?.lecon)) { const id = b.lecon; await tx((run) => startLesson(run, user, id)); return Response.json({}, { headers }); }
    if (whole(b?.ressource) && whole(b.secondes) && whole(b.page) && Array.isArray(b.pages) && b.pages.length <= 200 && b.pages.every(whole)) {
      const [id, seconds, page, pages] = [b.ressource, Math.min(b.secondes, 86_400), Math.min(b.page, 5000), b.pages as number[]], r = await tx((run) => readDocument(run, user, id, seconds, page, pages));
      if (r.course) after(flushMail);
      return Response.json(r, { headers });
    }
    if (!whole(b?.ressource) || !whole(b.secondes) || !whole(b.position)) return no("Demande incorrecte", 400);
    const [id, seconds, position] = [b.ressource, Math.min(b.secondes, 86_400), Math.min(b.position, 86_400)], r = await tx((run) => watch(run, user, id, seconds, position));
    if (r.course) after(flushMail);
    return Response.json(r, { headers });
  } catch (e) {
    const message = (e as Error).message;
    if (e instanceof UserError || /^(Chapitre verrouillé|Accès à la formation suspendu)/.test(message)) return no(message, 403);
    throw e;
  }
}
