"use server";

import { after } from "next/server";
import { attempt, type State } from "@/lib/action";
import { audit } from "@/lib/audit";
import { clientIp, getUser, limit, readTracking, trackingPath } from "@/lib/auth";
import { tx } from "@/lib/db";
import { createIntention, getDonation, submitProof } from "@/lib/donations";
import { UserError } from "@/lib/errors";
import { readUpload } from "@/lib/files";
import { reader } from "@/lib/form";
import { requestLang } from "@/lib/lang-server";
import { flushMail } from "@/lib/notify";

export async function donate(fd: FormData): Promise<State> {
  return attempt(async () => {
    const f = reader(fd);
    if (f.raw("website")) throw new UserError("Rechargez la page, puis recommencez.");
    await limit("don", await clientIp(), 10, 60);
    const user = await getUser(), lang = await requestLang();
    const { ref } = await tx((run) => createIntention(run, f, user, Boolean(user), lang));
    after(flushMail);
    return { ok: "Merci.", go: `${trackingPath(ref)}?merci=1` };
  });
}

async function fromToken(token: string) {
  const ref = readTracking(token);
  const d = ref && (await getDonation("ref", ref));
  if (!d) throw new UserError("Ce lien de suivi n'est pas valide.");
  return d;
}

export async function sendProof(token: string, fd: FormData): Promise<State> {
  return attempt(async () => {
    const d = await fromToken(token);
    await limit("preuve", d.ref, 10, 60);
    await limit("preuve-ip", await clientIp(), 20, 60);
    const file = await readUpload(fd.get("file"), { required: "Ajoutez la capture d'écran ou le reçu du paiement." });
    const user = await getUser();
    await tx((run) => submitProof(run, d.id, reader(fd), file!, user));
    after(flushMail);
    return { ok: "Merci.", go: `${trackingPath(d.ref)}?preuve=1` };
  });
}

/** Le lien secret prouve que la personne connectée est bien le donateur. */
export async function attach(token: string): Promise<State> {
  return attempt(async () => {
    const d = await fromToken(token);
    const user = await getUser();
    if (!user) throw new UserError("Connectez-vous d'abord.");
    await tx(async (run) => {
      const [row] = await run<{ id: number }>("update donations set user_id = $2 where id = $1 and user_id is null returning id", [d.id, user.id]);
      if (!row) throw new UserError("Ce don est déjà rattaché à un compte.");
      await run("update notifications set user_id = $2 where donation_id = $1 and for_donor and user_id is null", [d.id, user.id]);
      await audit(run, user, "Don rattaché à un compte", "donation", d.id, null, { ref: d.ref });
    });
    return { ok: "Merci.", go: "/espace/dons" };
  });
}
