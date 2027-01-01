import "server-only";
import { draftOf, log } from "@/lib/courses";
import { one, q, tx, type Q } from "@/lib/db";
import { UserError } from "@/lib/errors";
import { saveFile, type Upload } from "@/lib/files";
import type { reader } from "@/lib/form";
import type { User } from "@/lib/permissions";
import { getSetting } from "@/lib/settings";
import { cancelUpload, endUpload, partsOf, partUrls, peek, removeObject, startUpload, storageReady } from "@/lib/storage";

type Form = ReturnType<typeof reader>;
export const MEDIA = { mp4: { mime: "video/mp4", ext: "mp4", label: "vidéo", limit: "video" }, pdf: { mime: "application/pdf", ext: "pdf", label: "document", limit: "pdf" } } as const;
export type MediaKind = keyof typeof MEDIA;
const isKind = (s: string): s is MediaKind => Object.hasOwn(MEDIA, s);
/** Le contenu décide, pas le nom du fichier. */
export const looksLike = (kind: MediaKind, b: Uint8Array) => { const s = Buffer.from(b).toString("latin1"); return kind === "pdf" ? s.includes("%PDF-") : s.slice(4, 8) === "ftyp"; };
const failed = (e: unknown): never => { console.error("[stockage]", (e as Error).message); throw new UserError("Le stockage des fichiers ne répond pas. Réessayez dans quelques minutes."); };

/** Prépare l'envoi : le fichier ira du navigateur au stockage, sans passer par le site. */
export async function beginUpload(user: User, lesson: number, kind: string, name: string, size: number): Promise<{ media: string; urls: string[] }> {
  if (!storageReady()) throw new UserError("Le stockage des vidéos et des PDF n'est pas encore réglé.");
  if (!isKind(kind)) throw new UserError("Choisissez une vidéo MP4 ou un fichier PDF.");
  const m = MEDIA[kind], max = (await getSetting("media"))[m.limit];
  if (!Number.isSafeInteger(size) || size < 1) throw new UserError("Ce fichier est vide.");
  if (size > max * 1024 * 1024) throw new UserError(`Ce fichier dépasse la limite de ${max} Mo.`);
  const row = await tx(async (run) => { await draftOf(run, "lessons", lesson); return (await one<{ id: string }>("insert into media_objects (kind, storage_key, name, mime, size, uploaded_by) values ($1, 'formations/' || gen_random_uuid() || $2, $3, $4, $5, $6) returning id", [kind, `.${m.ext}`, name.replace(/[\0\r\n]/g, "").trim().slice(0, 200) || `fichier.${m.ext}`, m.mime, size, user.id], run))!; });
  const { storage_key: path } = (await one<{ storage_key: string }>("select storage_key from media_objects where id = $1::uuid", [row.id]))!;
  const upload = await startUpload(path, m.mime).catch(failed);
  await q("update media_objects set upload_id = $2 where id = $1::uuid", [row.id, upload]);
  return { media: row.id, urls: partUrls(path, upload, size) };
}

type Media = { id: string; kind: MediaKind; storage_key: string; name: string; size: number; upload_id: string };
/** Assemble le fichier, contrôle sa taille et son contenu, puis l'ajoute à la leçon, ou le met à la place d'un autre (« replace » : la ressource). */
export async function endMedia(user: User, lesson: number, media: string, tags: string[], f: Form, poster: Upload | null, replace: number | null = null) {
  const m = /^[0-9a-f-]{36}$/.test(media) ? await one<Media>("select id, kind, storage_key, name, size, upload_id from media_objects where id = $1::uuid and status = 'pending' and uploaded_by = $2 and upload_id is not null", [media, user.id]) : undefined;
  if (!m) throw new UserError("Cet envoi n'est plus valable. Recommencez.");
  if (tags.length !== partsOf(m.size) || tags.some((t) => !/^"?[\w-]{1,100}"?$/.test(t))) throw new UserError("Le fichier n'est pas arrivé en entier. Recommencez l'envoi.");
  const whole = (k: string, max: number) => { const n = Math.round(Number(f.raw(k))); if (!Number.isInteger(n) || n < 1 || n > max) throw new UserError(m.kind === "mp4" ? "La durée de cette vidéo est illisible." : "Le nombre de pages de ce PDF est illisible."); return n; };
  const seconds = m.kind === "mp4" ? whole("seconds", 86_400) : null, pages = m.kind === "pdf" ? whole("pages", 5000) : null, title = f.text("title", "Titre", { max: 150 }) || m.name.replace(/\.[^.]*$/, "").slice(0, 150) || "Fichier";
  // Si la réponse s'était perdue, le fichier est déjà assemblé : on continue.
  const seen = await endUpload(m.storage_key, m.upload_id, tags).then(() => peek(m.storage_key), () => peek(m.storage_key)).catch(failed);
  if (seen.size !== m.size || !looksLike(m.kind, seen.head)) {
    await removeObject(m.storage_key).catch(() => undefined);
    await q("update media_objects set status = 'rejected', checked_at = now() where id = $1::uuid", [m.id]);
    throw new UserError(m.kind === "mp4" ? "Ce fichier n'est pas une vidéo MP4." : "Ce fichier n'est pas un PDF.");
  }
  await tx(async (run) => {
    const v = await draftOf(run, "lessons", lesson), image = poster && m.kind === "mp4" ? await saveFile(run, "media", poster) : null;
    if (!(await one("update media_objects set status = 'ready', checked_at = now(), upload_id = null, poster = $2::uuid where id = $1::uuid and status = 'pending' returning id", [m.id, image], run))) throw new UserError("Ce fichier est déjà ajouté. Rechargez la page.");
    if (replace !== null) {
      const old = await one<{ title: string }>("select title from resources where id = $1 and lesson_id = $2 and media_id is not null for update", [replace, lesson], run);
      if (!old) throw new UserError("Le fichier à remplacer est introuvable. Rechargez la page.");
      await run("update resources set kind = $2, title = $3, media_id = $4::uuid, seconds = $5::int, pages = $6::int, required_pages = null, transcript = '' where id = $1", [replace, m.kind, f.raw("title") ? title : old.title, m.id, seconds, pages]);
      return log(run, user, v.course_id, `${MEDIA[m.kind].label} remplacé${m.kind === "mp4" ? "e" : ""}`, { title: old.title, fichier: m.name });
    }
    await run("insert into resources (version_id, lesson_id, position, kind, title, media_id, seconds, pages, required) select $1, $2::bigint, coalesce(max(position), 0) + 1, $3, $4, $5::uuid, $6::int, $7::int, $8::boolean from resources where lesson_id = $2::bigint", [v.id, lesson, m.kind, title, m.id, seconds, pages, f.checked("required")]);
    // Sans couverture ni vidéo YouTube, la miniature devient la couverture de la formation.
    if (image) await run("update course_versions set cover = '/media/' || $2::text where id = $1 and cover = '' and not exists (select 1 from resources where version_id = $1 and video_id is not null)", [v.id, image]);
    await log(run, user, v.course_id, `${MEDIA[m.kind].label} ajouté${m.kind === "mp4" ? "e" : ""}`, { title, fichier: m.name });
  });
}
export async function abandonUpload(user: User, media: string) {
  const m = /^[0-9a-f-]{36}$/.test(media) ? await one<Media>("select id, storage_key, upload_id from media_objects where id = $1::uuid and status = 'pending' and uploaded_by = $2", [media, user.id]) : undefined;
  if (m) await erase(m);
}
async function erase(m: Pick<Media, "id" | "storage_key"> & { upload_id: string | null }) {
  if (m.upload_id) await cancelUpload(m.storage_key, m.upload_id);
  await removeObject(m.storage_key);
  // Si une leçon l'utilisait encore, la base refuserait.
  await q("delete from media_objects where id = $1::uuid", [m.id]);
}
/** Efface du stockage ce qu'aucune leçon n'utilise, et les envois abandonnés depuis plus d'un jour. Un échec sera repris la fois suivante. */
export async function sweepMedia(): Promise<number> {
  if (!storageReady()) return 0;
  let n = 0;
  for (const m of await q<{ id: string; storage_key: string; upload_id: string | null }>("select id, storage_key, upload_id from media_objects m where not exists (select 1 from resources where media_id = m.id) and (status <> 'pending' or created_at < now() - interval '1 day') limit 20"))
    try { await erase(m); n++; } catch (e) { console.error("[stockage]", (e as Error).message); }
  return n;
}
export const storageUse = async (run: Q = q) => (await one<{ n: number; size: number }>("select count(*)::int n, coalesce(sum(size), 0)::bigint size from media_objects where status = 'ready'", [], run))!;

export type Readable = { kind: MediaKind; storage_key: string; mime: string; poster: string | null };
/** staff : l'équipe relit tout. Un étudiant : sa formation, et un chapitre ouvert. */
export const readable = (user: number, staff: boolean, resource: number, run: Q = q) => one<Readable>(
  `select m.kind, m.storage_key, m.mime, m.poster from resources r join media_objects m on m.id = r.media_id join lessons l on l.id = r.lesson_id
   where r.id = $1 and m.status = 'ready' and ($3::boolean or exists (select 1 from enrollments e where e.user_id = $2 and e.version_id = r.version_id and may_study(e.id) and chapter_open(e.id, l.chapter_id)))`, [resource, user, staff], run);
