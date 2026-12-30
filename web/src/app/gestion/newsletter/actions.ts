"use server";

import { staff } from "@/lib/action";
import { audit } from "@/lib/audit";
import { one, tx } from "@/lib/db";
import { UserError } from "@/lib/errors";
import { flushMail, mailReady } from "@/lib/notify";

/** L'historique garde le numéro, jamais l'adresse supprimée. */
export async function deleteSubscriber(id: number) {
  return staff("newsletter.manage", (user) => tx(async (run) => {
    const s = await one<{ email: string; welcome_id: number | null }>("delete from subscribers where id = $1 returning email, welcome_id", [id], run);
    if (!s) throw new UserError("Cette adresse est déjà supprimée.");
    await run("delete from notifications where email_to = $1 and user_id is null and donation_id is null and link like '/newsletter/%'", [s.email]);
    await audit(run, user, "Abonné newsletter supprimé", "subscriber", id, null, null);
    return "Adresse supprimée.";
  }));
}
export async function sendWelcomes() {
  return staff("newsletter.manage", async () => {
    if (!mailReady()) throw new UserError("Les e-mails ne sont pas activés sur le serveur.");
    await tx((run) => run("update notifications set attempts = 0, email_at = null, email_status = 'pending' where email_status in ('not_configured', 'failed') and id in (select welcome_id from subscribers where unsubscribed_at is null)"));
    const r = await flushMail();
    return `${r.sent} e-mail(s) envoyé(s), ${r.failed} échec(s).`;
  });
}
