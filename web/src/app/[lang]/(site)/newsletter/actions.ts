"use server";

import { after } from "next/server";
import { attempt } from "@/lib/action";
import { clientIp, limit } from "@/lib/auth";
import { q } from "@/lib/db";
import { UserError } from "@/lib/errors";
import { reader } from "@/lib/form";
import { requestLang } from "@/lib/lang-server";
import { readLeave, subscribe } from "@/lib/newsletter";
import { flushMail, mailReady } from "@/lib/notify";

export async function joinNewsletter(fd: FormData) {
  return attempt(async () => {
    const f = reader(fd), email = f.email();
    // La même réponse dans tous les cas : personne ne peut savoir si une adresse était déjà inscrite.
    const done = `Merci ! L'adresse ${email} est inscrite.${mailReady() ? " Pour une première inscription, un message de confirmation arrive par e-mail. Regardez aussi dans les courriers indésirables." : ""}`;
    if (f.raw("site")) return done; // champ invisible : seul un robot le remplit
    await limit("newsletter-ip", await clientIp(), 20, 60);
    await limit("newsletter", email, 5, 24 * 60);
    await subscribe(email, await requestLang());
    after(flushMail);
    return done;
  });
}

export async function leaveNewsletter(token: string) {
  return attempt(async () => {
    const id = readLeave(String(token));
    if (!id) throw new UserError("Ce lien n'est pas valable.");
    await q("update subscribers set unsubscribed_at = now() where id = $1 and unsubscribed_at is null", [id]);
    return "Vous êtes désinscrit. Vous ne recevrez plus nos nouvelles.";
  });
}
