import "server-only";
import { q, one } from "@/lib/db";
import { mailReady } from "@/lib/notify";
import { isStaff, type Role, type User } from "@/lib/permissions";

export const COMMENTS_PER_PAGE = 20;
export const isVideoId = (s: string) => /^[\w-]{11}$/.test(s);
export type PublicComment = { id: number; name: string; team: boolean; body: string; date: string; mine: boolean; reported: boolean };
export type CommentList = { me: { name: string; ready: boolean } | null; total: number; more: boolean; comments: PublicComment[] };

/** Prénom et initiale : le nom complet ne sort jamais. « Awa Marie Koné » devient « Awa K. ». */
export function shortName(name: string) {
  const parts = name.trim().split(/\s+/).filter((p) => !p.includes("@"));
  return parts.length > 1 ? `${parts[0]} ${[...parts.at(-1)!][0].toUpperCase()}.` : parts[0] || "Membre";
}
/** Un compte suffit. L'e-mail doit être confirmé dès que le site peut envoyer les codes. */
export const mayComment = (u: User) => isStaff(u) || u.verified || !mailReady();

export async function listComments(video: string, user: User | null, before: number | null): Promise<CommentList> {
  const [rows, count] = await Promise.all([
    q<{ id: number; body: string; created_at: Date; user_id: number; name: string; role: Role; reported: boolean }>(
      `select c.id, c.body, c.created_at, c.user_id, u.name, u.role, exists (select 1 from comment_reports r where r.comment_id = c.id and r.user_id = $2::bigint) reported
       from comments c join users u on u.id = c.user_id where c.video_id = $1 and c.hidden_at is null and ($3::bigint is null or c.id < $3) order by c.id desc limit ${COMMENTS_PER_PAGE + 1}`, [video, user?.id ?? null, before]),
    one<{ n: number }>("select count(*)::int n from comments where video_id = $1 and hidden_at is null", [video]),
  ]);
  return {
    me: user && { name: shortName(user.name), ready: mayComment(user) }, total: count!.n, more: rows.length > COMMENTS_PER_PAGE,
    comments: rows.slice(0, COMMENTS_PER_PAGE).map((r) => ({ id: r.id, name: shortName(r.name), team: isStaff(r), body: r.body, date: new Date(r.created_at).toISOString(), mine: r.user_id === user?.id, reported: r.reported })),
  };
}
