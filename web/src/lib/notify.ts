import "server-only";
import { readFileSync } from "node:fs";
import path from "node:path";
import nodemailer from "nodemailer";
import { one, q, type Q } from "@/lib/db";
import { LOGO_CID, mailBody } from "@/lib/mail-body";
import { mailConfig, mailProblem, type MailConfig } from "@/lib/mail-config";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import { can, FUNCTIONS_SQL, STAFF_SQL, type Fn, type Permission, type Role } from "@/lib/permissions";
import { loadFile } from "@/lib/files";
import { speak, to as inLang, type Lang, type Say } from "@/lib/lang";

/** Réglages : voir mail-config.ts. */
export const mailReady = () => mailConfig(process.env) !== null;
const transport = ({ server }: MailConfig) => nodemailer.createTransport({ ...server, connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 20_000 });

/** Le logo voyage dans le message : il s'affiche sans rien télécharger. */
let logo: Buffer | undefined;
const signed = () => ({ filename: "logo-childrens-fruit.png", content: (logo ??= readFileSync(path.join(process.cwd(), "src/assets/logo.png"))), contentType: "image/png", cid: LOGO_CID, contentDisposition: "inline" as const });

type Note = { title: string; body?: string; link?: string; donationId?: number; fileId?: string };
/** Message écrit dans les deux langues : (say) => ({ title: say("Merci", "Thank you") }). Le lien s'écrit en français. */
type Text = (say: Say, lang: Lang) => Note;
const insert = (run: Q, n: Note, userId: number | null, email: string, forDonor: boolean, lang: Lang = "fr") =>
  run<{ id: number }>("insert into notifications (user_id, donation_id, for_donor, title, body, link, email_to, file_id, email_status, lang) values ($1, $2, $3, $4, $5, $6, $7, $8::uuid, $9, $10) returning id", [
    userId, n.donationId ?? null, forDonor, n.title, n.body ?? "", n.link ?? "", email, n.fileId ?? null, !email ? "none" : mailReady() ? "pending" : "not_configured", lang,
  ]);
/** À propos d'une formation : une formation en anglais écrit en anglais, même à une personne qui lit le site en français. */
export const inCourse = (language: Lang, text: (say: Say) => Note): Text => (_, lang) => text(speak(lang === "en" ? "en" : language));

/** Toujours dans la transaction de l'opération ; l'e-mail part ensuite, par flushMail(). */
export async function notifyStaff(run: Q, permission: Permission | Permission[], note: Note, except?: number) {
  const staff = await run<{ id: number; email: string; role: Role; can_verify: boolean; functions: Fn[] }>(`select id, email, role, can_verify, ${FUNCTIONS_SQL} from users u where active and role in ${STAFF_SQL}`);
  for (const u of staff.filter((u) => u.id !== except && [permission].flat().some((p) => can(u, p)))) await insert(run, note, u.id, u.email, false);
}
export async function notifyDonor(run: Q, d: { id: number; user_id: number | null; email: string }, text: Text) {
  const { lang } = (await one<{ lang: Lang }>("select coalesce((select lang from users where id = $2), lang) lang from donations where id = $1", [d.id, d.user_id], run))!;
  return insert(run, { ...text(speak(lang), lang), donationId: d.id }, d.user_id, d.email, true, lang);
}
/** Message personnel à un membre, dans sa langue : missions, compte, formations. Une note simple reste en français : elle s'adresse à l'équipe. */
export async function notifyMember(run: Q, u: { id: number; email: string }, note: Note | Text) {
  const lang = typeof note === "function" ? ((await one<{ lang: Lang }>("select lang from users where id = $1", [u.id], run))?.lang ?? "fr") : "fr";
  return insert(run, typeof note === "function" ? note(speak(lang), lang) : note, u.id, u.email, false, lang);
}
export const mailOnly = async (run: Q, email: string, note: Note, lang: Lang = "fr") => (await insert(run, note, null, email, false, lang))[0].id;

/** Envoi immédiat, sans copie dans la base : codes de vérification. */
export const sendNow = async (to: string, subject: string, text: string, lang: Lang = "fr"): Promise<boolean> => !(await trySend(to, subject, text, lang));
/** Rend la cause de l'échec et la réponse du serveur, ou rien si le serveur a accepté le message. */
export async function trySend(to: string, subject: string, text: string, lang: Lang = "fr"): Promise<string | null> {
  const c = mailConfig(process.env);
  if (!c) return "Les e-mails ne sont pas activés sur le serveur.";
  try {
    await transport(c).sendMail({ from: c.from, to, subject, ...mailBody({ body: text, lang }), attachments: [signed()] });
    return null;
  } catch (e) { console.error("[e-mail]", String((e as Error).message).slice(0, 200)); const reply = String((e as { response?: string }).response ?? "").replace(/\s+/g, " ").slice(0, 160); return mailProblem(e as { code?: string }) + (reply ? ` Réponse du serveur : ${reply}` : ""); }
}

/** Un message réservé par un envoi ne peut pas partir deux fois. Un envoi interrompu est repris après 10 minutes. */
export async function flushMail(): Promise<{ sent: number; failed: number }> {
  const result = { sent: 0, failed: 0 };
  const c = mailConfig(process.env);
  if (!c) return result;
  const server = transport(c);
  for (let i = 0; i < 20; i++) {
    const n = await one<{ id: number; title: string; body: string; link: string; email_to: string; file_id: string | null; lang: Lang }>(
      `update notifications set email_status = 'sending', attempts = attempts + 1, email_at = now() where id = (
         select id from notifications where attempts < 5 and (email_status = 'pending' or (email_status = 'failed' and email_at < now() - interval '1 minute') or (email_status = 'sending' and email_at < now() - interval '10 minutes'))
         order by id limit 1 for update skip locked) returning id, title, body, link, email_to, file_id, lang`,
    );
    if (!n) break;
    try {
      const file = n.file_id ? await loadFile(n.file_id) : null;
      await server.sendMail({
        from: c.from, to: n.email_to, subject: `${n.title} — ${SITE_NAME}`,
        ...mailBody({ title: n.title, body: n.body, link: n.link && (n.link.startsWith("/") ? SITE_URL + inLang(n.lang, n.link) : n.link), lang: n.lang }),
        attachments: [signed(), ...(file ? [{ filename: file.name, content: Buffer.from(file.data), contentType: file.mime }] : [])],
      });
      await q("update notifications set email_status = 'sent', last_error = '' where id = $1", [n.id]);
      result.sent++;
    } catch (e) {
      await q("update notifications set email_status = 'failed', last_error = $2 where id = $1", [n.id, String((e as Error).message).slice(0, 300)]);
      result.failed++;
    }
  }
  return result;
}
