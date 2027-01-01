"use server";

import { after } from "next/server";
import { staff } from "@/lib/action";
import { audit } from "@/lib/audit";
import { askSignatures, issueCertificate, issueReady, printable, readableImage } from "@/lib/certificate-pdf";
import { COLORS, SLOTS, type CertificateModel, type Slot } from "@/lib/certificate-types";
import * as certificates from "@/lib/certificates";
import { tx } from "@/lib/db";
import { UserError } from "@/lib/errors";
import { readUpload } from "@/lib/files";
import { reader } from "@/lib/form";
import { flushMail } from "@/lib/notify";
import { getSetting, saveSetting } from "@/lib/settings";

/** Fondateur ou Vice-président. Le deuxième accord délivre le certificat si les trois signatures sont autorisées. */
export async function decideCertificate(id: number, revision: number, fd: FormData) {
  return staff(["certificates.found", "certificates.preside"], async (user) => {
    const status = await tx((run) => certificates.decide(run, user, Number(id), Number(revision), reader(fd)));
    after(flushMail);
    if (status !== "approved") return "Décision enregistrée.";
    if ((await certificates.getMissing()).length) {
      await tx(async (run) => askSignatures(run, (await certificates.getCertificate(Number(id), run))!));
      return "Décision enregistrée. Le certificat sera délivré quand les trois signatures seront autorisées.";
    }
    // L'accord est déjà enregistré : un problème de création du PDF ne l'annule pas.
    const made = await issueCertificate(Number(id), user).catch((e) => { console.error("[certificat]", e); return null; });
    return made ? `Décision enregistrée. Certificat délivré : ${made}.` : "Décision enregistrée, mais le certificat n'a pas pu être créé. Rechargez la page, puis utilisez « Délivrer le certificat ».";
  });
}
export async function deliver(id: number) {
  return staff(["certificates.found", "certificates.preside", "courses.manage"], async (user) => { const n = await issueCertificate(Number(id), user); after(flushMail); return `Certificat délivré : ${n}.`; });
}
export async function sendAgain(id: number, fd: FormData) {
  return staff("courses.manage", async (user) => { await tx((run) => certificates.resubmit(run, user, Number(id), reader(fd))); after(flushMail); return "Dossier renvoyé au Fondateur."; });
}
export async function revokeCertificate(id: number, fd: FormData) {
  return staff("certificates.revoke", async (user) => { await tx((run) => certificates.revoke(run, user, Number(id), reader(fd))); after(flushMail); return "Certificat révoqué."; });
}
export async function openAgain(id: number) {
  return staff("courses.manage", async (user) => { const next = await tx((run) => certificates.reopen(run, user, Number(id))); after(flushMail); return { ok: "Nouveau dossier ouvert.", go: `/gestion/certificats/${next}` }; });
}
export async function fixName(student: number, fd: FormData) {
  return staff("courses.manage", async (user) => {
    const f = reader(fd);
    if (!(await printable(f.raw("official_name")))) throw new UserError("Une lettre de ce nom ne peut pas être imprimée sur le certificat.");
    await tx((run) => certificates.changeName(run, user, Number(student), f));
    after(flushMail);
    return "Nom corrigé. L'étudiant est prévenu.";
  });
}

// ─── Signatures : chacun la sienne ───
const slotOf = (slot: string): Slot => { const s = SLOTS.find((x) => x === slot); if (!s) throw new UserError("Emplacement inconnu."); return s; };
export async function signSlot(slot: string, fd: FormData) {
  return staff("certificates.sign", async (user) => {
    const f = reader(fd), image = await readUpload(f.file("image"), { required: "Choisissez l'image de votre signature.", images: true });
    if (!(await readableImage(image!))) throw new UserError("Cette image est abîmée ou d'un format inhabituel. Enregistrez-la de nouveau en PNG ou JPG.");
    await tx((run) => certificates.authorizeSignature(run, user, slotOf(slot), image!, f));
    const n = await issueReady(user);
    after(flushMail);
    return n ? `Signature autorisée. Certificats délivrés : ${n}.` : "Signature autorisée.";
  });
}
export async function unsignSlot(slot: string) {
  return staff("certificates.sign", async (user) => { await tx((run) => certificates.withdrawSignature(run, user, slotOf(slot))); return "Signature retirée. Aucun nouveau certificat ne la portera."; });
}

export async function saveModel(fd: FormData) {
  return staff("settings.manage", async (user) => {
    const f = reader(fd), texts = (l: string, name: string) => ({ title: f.text(`${l}_title`, `Titre (${name})`, { max: 60, required: true }), intro: f.text(`${l}_intro`, `Phrase avant le nom (${name})`, { max: 100, required: true }), body: f.text(`${l}_body`, `Phrase avant la formation (${name})`, { max: 110, required: true }) });
    const model: CertificateModel = { color: f.pick("color", "Couleur", Object.keys(COLORS) as (keyof typeof COLORS)[]), fr: texts("fr", "français"), en: texts("en", "anglais") };
    await tx(async (run) => { const before = await getSetting("certificate", run); await saveSetting(run, "certificate", model); await audit(run, user, "Modèle du certificat modifié", "setting", "certificate", before, model); });
    return "Modèle enregistré. Les certificats déjà délivrés ne changent pas.";
  });
}
