import "server-only";
import { cache } from "react";
import type { ContentRow } from "@/lib/content-types";
import { hasDb, q } from "@/lib/db";

export type Live = Pick<ContentRow, "id" | "kind" | "slug" | "live" | "online" | "approved_at">;
const BUILD = process.env.NEXT_PHASE === "phase-production-build";
let last: Live[] | undefined;
/** Ce que l'équipe a publié ou retiré. Si la base ne répond pas, la dernière lecture sert encore. */
export const liveContents = cache(async (): Promise<Live[]> => {
  if (!hasDb() || (BUILD && !process.env.DATABASE_URL)) return [];
  try {
    return (last = await q<Live>("select id, kind, slug, live, online, approved_at from contents where live is not null"));
  } catch (e) {
    if (last) return last;
    // Construction du site, ou base pas encore mise à jour : le site s'affiche avec ses fichiers.
    if (BUILD || (e as { code?: string }).code === "42P01") { console.warn("Contenus de la base non lus :", (e as Error).message); return []; }
    throw e;
  }
});
