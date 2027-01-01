"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { attempt } from "@/lib/action";
import { getUser, limit } from "@/lib/auth";
import { printable } from "@/lib/certificate-pdf";
import { confirmName } from "@/lib/certificates";
import { tx } from "@/lib/db";
import { UserError } from "@/lib/errors";
import { reader } from "@/lib/form";
import { flushMail } from "@/lib/notify";

export async function saveName(fd: FormData) {
  return attempt(async () => {
    const user = await getUser();
    if (!user) throw new UserError("Votre session a expiré. Reconnectez-vous.");
    await limit("nom-officiel", String(user.id), 20, 60);
    const f = reader(fd);
    if (!(await printable(f.raw("official_name")))) throw new UserError("Une lettre de ce nom ne peut pas être imprimée. Contactez notre équipe.");
    const asked = await tx((run) => confirmName(run, user, f));
    after(flushMail);
    revalidatePath("/[lang]/(site)/espace", "layout");
    return asked ? "Nom confirmé. Votre certificat est demandé." : "Nom confirmé.";
  });
}
