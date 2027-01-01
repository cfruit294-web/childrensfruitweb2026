"use server";

import { after } from "next/server";
import { attempt, type State } from "@/lib/action";
import { audit } from "@/lib/audit";
import { getUser, limit } from "@/lib/auth";
import { getCatalog } from "@/lib/catalog";
import { mayComment, shortName } from "@/lib/comments";
import { one, tx } from "@/lib/db";
import { UserError } from "@/lib/errors";
import { reader } from "@/lib/form";
import { flushMail, notifyStaff } from "@/lib/notify";
import { isStaff } from "@/lib/permissions";

const signedIn = async () => {
  const user = await getUser();
  if (!user) throw new UserError("Connectez-vous pour continuer.");
  return user;
};
export async function postComment(videoId: string, fd: FormData): Promise<State> {
  return attempt(async () => {
    const user = await signedIn();
    if (!mayComment(user)) throw new UserError("Confirmez d'abord votre adresse e-mail dans votre espace.");
    const f = reader(fd), key = f.key(), body = f.text("body", "Commentaire", { max: 1000, required: true }).replace(/\r/g, "").replace(/\n{3,}/g, "\n\n");
    if (!isStaff(user) && /https?:\/\/|www\.|\b[\w-]+\.(com|net|org|ru|xyz|info|top|link|ly|me|io|ci)\b/i.test(body)) throw new UserError("Les liens ne sont pas acceptés dans les commentaires.");
    const video = (await getCatalog()).videos.find((v) => v.id === videoId);
    if (!video) throw new UserError("Vidéo introuvable.");
    await limit("commentaire", String(user.id), 5, 10);
    await tx(async (run) => {
      if (await one("select 1 from comments where user_id = $1 and video_id = $2 and body = $3 and created_at > now() - interval '1 day'", [user.id, video.id, body], run)) throw new UserError("Vous avez déjà écrit ce commentaire.");
      await run("insert into comments (video_id, video_title, video_href, user_id, body, request_key) values ($1, $2, $3, $4, $5, $6::uuid) on conflict (request_key) do nothing", [video.id, video.title, video.href, user.id, body, key]);
    });
    return "Merci ! Votre commentaire est publié.";
  });
}
/** Seul l'auteur supprime. L'équipe masque, depuis la gestion. */
export async function deleteComment(id: number): Promise<State> {
  return attempt(async () => {
    const user = await signedIn();
    const row = await tx((run) => one("delete from comments where id = $1 and user_id = $2 and hidden_at is null returning id", [id, user.id], run));
    if (!row) throw new UserError("Commentaire introuvable.");
    return "Commentaire supprimé.";
  });
}
export async function reportComment(id: number): Promise<State> {
  return attempt(async () => {
    const user = await signedIn();
    await limit("signalement", String(user.id), 10, 60);
    await tx(async (run) => {
      const c = await one<{ body: string; video_title: string; name: string }>("select c.body, c.video_title, u.name from comments c join users u on u.id = c.user_id where c.id = $1 and c.hidden_at is null and c.user_id <> $2 for update of c", [id, user.id], run);
      if (!c) throw new UserError("Commentaire introuvable.");
      const first = !(await one("select 1 from comment_reports where comment_id = $1", [id], run));
      await run("insert into comment_reports (comment_id, user_id) values ($1, $2) on conflict do nothing", [id, user.id]);
      if (!first) return; // une seule alerte par commentaire
      await audit(run, user, "Commentaire signalé", "comment", id);
      await notifyStaff(run, "comments.manage", { title: "Commentaire signalé", body: `${shortName(c.name)}, « ${c.video_title} » : ${c.body.slice(0, 200)}`, link: "/gestion/commentaires?etat=signales" });
    });
    after(flushMail);
    return "Merci. Notre équipe va regarder ce commentaire.";
  });
}
