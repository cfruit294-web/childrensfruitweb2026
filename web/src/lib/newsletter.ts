import "server-only";
import { sameText, sign } from "@/lib/auth";
import { one, tx, type Q } from "@/lib/db";
import { speak, type Lang } from "@/lib/lang";
import { mailOnly } from "@/lib/notify";

/** Lien personnel de désinscription : impossible à deviner. */
const leavePath = (id: number) => `/newsletter/desinscription/${id}.${sign(`newsletter:${id}`)}`;
export function readLeave(token: string): number | null {
  const [id, mac = ""] = token.split(".");
  return /^\d{1,15}$/.test(id) && sameText(mac, sign(`newsletter:${id}`)) ? Number(id) : null;
}

const welcome = (run: Q, email: string, id: number, lang: Lang) =>
  mailOnly(run, email, {
    title: speak(lang)("Merci pour votre inscription", "Thank you for subscribing"),
    body: speak(lang)("Bonjour,\n\nVotre inscription à la newsletter de Children's Fruit est confirmée. Merci de nous suivre !\n\nNous vous écrirons à cette adresse pour partager nos enseignements, nos articles et les nouvelles de nos activités.\n\nVous n'avez pas demandé cette inscription, ou vous ne voulez plus recevoir nos nouvelles ? Désinscrivez-vous avec ce lien :", "Hello,\n\nYour subscription to the Children's Fruit newsletter is confirmed. Thank you for following us!\n\nWe will write to you at this address to share our teachings, our articles and news of our activities.\n\nYou did not ask for this subscription, or no longer want to receive our news? Unsubscribe with this link:"),
    link: leavePath(id),
  }, lang);

/** Une adresse déjà inscrite ne change pas et ne reçoit pas de deuxième message. */
export const subscribe = (email: string, lang: Lang = "fr") =>
  tx(async (run) => {
    const s = await one<{ id: number }>("insert into subscribers as s (email) values ($1) on conflict (email) do update set subscribed_at = now(), unsubscribed_at = null where s.unsubscribed_at is not null returning id", [email], run);
    if (s) await run("update subscribers set welcome_id = $2 where id = $1", [s.id, await welcome(run, email, s.id, lang)]);
  });
