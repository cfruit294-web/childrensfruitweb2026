import "server-only";
import nodemailer from "nodemailer";
import { one, q, type Q } from "@/lib/db";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import { can, type Permission, type Role } from "@/lib/permissions";
import { loadFile } from "@/lib/files";

/** SMTP_URL (smtps://utilisateur:motdepasse@serveur:465) et MAIL_FROM activent les e-mails. */
export const mailReady = () => Boolean(process.env.SMTP_URL && process.env.MAIL_FROM);

type Note = { title: string; body?: string; link?: string; donationId?: number; fileId?: string };
const insert = (run: Q, n: Note, userId: number | null, email: string, forDonor: boolean) =>
  run<{ id: number }>("insert into notifications (user_id, donation_id, for_donor, title, body, link, email_to, file_id, email_status) values ($1, $2, $3, $4, $5, $6, $7, $8::uuid, $9) returning id", [
    userId, n.donationId ?? null, forDonor, n.title, n.body ?? "", n.link ?? "", email, n.fileId ?? null, !email ? "none" : mailReady() ? "pending" : "not_configured",
  ]);

/** Toujours dans la transaction de l'opération ; l'e-mail part ensuite, par flushMail(). */
export async function notifyStaff(run: Q, permission: Permission, note: Note, except?: number) {
  const staff = await run<{ id: number; email: string; role: Role; can_verify: boolean }>("select id, email, role, can_verify from users where active and role not in ('partner','volunteer')");
  for (const u of staff.filter((u) => u.id !== except && can(u, permission))) await insert(run, note, u.id, u.email, false);
}
export const notifyDonor = (run: Q, d: { id: number; user_id: number | null; email: string }, note: Omit<Note, "donationId">) => insert(run, { ...note, donationId: d.id }, d.user_id, d.email, true);
/** Message personnel à un membre : missions, compte, rapports. */
export const notifyMember = (run: Q, u: { id: number; email: string }, note: Note) => insert(run, note, u.id, u.email, false);
export const mailOnly = async (run: Q, email: string, note: Note) => (await insert(run, note, null, email, false))[0].id;

/** Envoi immédiat, sans copie dans la base : codes de vérification. */
export async function sendNow(to: string, subject: string, text: string): Promise<boolean> {
  try {
    await nodemailer.createTransport({ url: process.env.SMTP_URL, connectionTimeout: 10_000, socketTimeout: 15_000 }).sendMail({ from: process.env.MAIL_FROM, to, subject, text: `${text}\n\n${SITE_NAME}` });
    return true;
  } catch (e) { console.error("[e-mail]", String((e as Error).message).slice(0, 200)); return false; }
}

/** Un message réservé par un envoi ne peut pas partir deux fois. Un envoi interrompu est repris après 10 minutes. */
export async function flushMail(): Promise<{ sent: number; failed: number }> {
  const result = { sent: 0, failed: 0 };
  if (!mailReady()) return result;
  const transport = nodemailer.createTransport(process.env.SMTP_URL);
  for (let i = 0; i < 20; i++) {
    const n = await one<{ id: number; title: string; body: string; link: string; email_to: string; file_id: string | null }>(
      `update notifications set email_status = 'sending', attempts = attempts + 1, email_at = now() where id = (
         select id from notifications where attempts < 5 and (email_status = 'pending' or (email_status = 'failed' and email_at < now() - interval '1 minute') or (email_status = 'sending' and email_at < now() - interval '10 minutes'))
         order by id limit 1 for update skip locked) returning id, title, body, link, email_to, file_id`,
    );
    if (!n) break;
    try {
      const file = n.file_id ? await loadFile(n.file_id) : null;
      await transport.sendMail({
        from: process.env.MAIL_FROM, to: n.email_to, subject: `${n.title} — ${SITE_NAME}`,
        text: [n.title, n.body, n.link && (n.link.startsWith("/") ? SITE_URL + n.link : n.link), SITE_NAME].filter(Boolean).join("\n\n"),
        attachments: file ? [{ filename: file.name, content: Buffer.from(file.data), contentType: file.mime }] : undefined,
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
