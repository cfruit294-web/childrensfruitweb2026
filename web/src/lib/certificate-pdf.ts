import "server-only";
import { degrees, rgb, type PDFFont } from "pdf-lib";
import QRCode from "qrcode";
import { audit } from "@/lib/audit";
import { SLOT_TITLES, SLOTS, type CertificateModel, type Slot } from "@/lib/certificate-types";
import { getCertificate, getMissing, getSigned, type Certificate } from "@/lib/certificates";
import { one, tx, type Q } from "@/lib/db";
import { UserError } from "@/lib/errors";
import { loadFile, saveFile } from "@/lib/files";
import { speak, type Lang } from "@/lib/learn-text";
import { inCourse, notifyMember, notifyStaff } from "@/lib/notify";
import type { User } from "@/lib/permissions";
import { GOLD, GREY, NAVY, newPdf, wrap } from "@/lib/receipts";
import { getSetting } from "@/lib/settings";
import { SITE_URL } from "@/lib/site";

type Content = { language: Lang; name: string; course: string; achieved_on: string; issued_at: Date | null; number: string | null; public_id: string | null; code?: string; signed: { slot: Slot; name: string; image: { mime: string; data: Uint8Array } | null }[] };
const W = 841.89, H = 595.28;
const GREEN = rgb(0.04, 0.36, 0.2), PALE = rgb(0.93, 0.93, 0.93);
const dateText = (lang: Lang, d: string | Date) => new Intl.DateTimeFormat(lang === "en" ? "en-GB" : "fr-FR", { dateStyle: "long", timeZone: "Africa/Abidjan" }).format(new Date(d));

/** A4 paysage. Sans numéro, c'est un aperçu : barré, sans signature et sans code. */
export async function drawCertificate(c: Content, model: CertificateModel, org: string): Promise<Uint8Array> {
  const say = speak(c.language), t = model[c.language], draft = !c.number, main = model.color === "green" ? GREEN : NAVY;
  const { pdf, regular, bold, safe, logo } = await newPdf(`${t.title}${c.number ? ` ${c.number}` : ""}`);
  const page = pdf.addPage([W, H]);
  const center = (s: string, y: number, size: number, font: PDFFont, color = main, x = W / 2) => { const v = safe(s); page.drawText(v, { x: x - font.widthOfTextAtSize(v, size) / 2, y, size, font, color }); };
  /** Réduit la taille, puis passe à deux lignes : un nom long tient toujours. */
  const fit = (s: string, font: PDFFont, max: number, min: number, width: number) => { let size = max; while (size > min && font.widthOfTextAtSize(safe(s), size) > width) size -= 0.5; let lines = wrap(safe(s), font, size, width); while (lines.length > 2 && size > 9) lines = wrap(safe(s), font, --size, width); return { size, lines }; };

  page.drawRectangle({ x: 0, y: 0, width: W, height: H, color: rgb(1, 1, 1) });
  page.drawRectangle({ x: 18, y: 18, width: W - 36, height: H - 36, borderColor: main, borderWidth: 7 });
  page.drawRectangle({ x: 29, y: 29, width: W - 58, height: H - 58, borderColor: GOLD, borderWidth: 1.4 });
  for (const [x, y] of [[29, 29], [W - 29, 29], [29, H - 29], [W - 29, H - 29]]) page.drawSvgPath("M 0 -13 L 13 0 L 0 13 L -13 0 Z", { x, y, color: GOLD, borderColor: rgb(1, 1, 1), borderWidth: 2 });
  if (draft) for (const y of [120, 330]) page.drawText(say("APERÇU SANS VALEUR", "PREVIEW, NOT VALID"), { x: 130, y, size: 52, font: bold, color: PALE, rotate: degrees(14) });

  const l = logo.scaleToFit(170, 56);
  page.drawImage(logo, { x: (W - l.width) / 2, y: 490, width: l.width, height: l.height });
  center(org, 472, 11, regular, GREY);
  const title = fit(t.title.toUpperCase(), bold, 33, 14, 640);
  center(title.lines[0], 426, title.size, bold);
  page.drawRectangle({ x: W / 2 - 45, y: 412, width: 90, height: 2.5, color: GOLD });
  center(t.intro, 384, 13, regular, GREY);
  const name = fit(c.name, bold, 36, 20, 660);
  name.lines.forEach((s, i) => center(s, 340 - i * (name.size + 3) + (name.lines.length - 1) * 10, name.size, bold, GOLD));
  const low = 328 - (name.lines.length - 1) * (name.size - 7);
  page.drawLine({ start: { x: 200, y: low }, end: { x: W - 200, y: low }, thickness: 0.8, color: GOLD });
  center(t.body, low - 25, 13, regular, GREY);
  const course = fit(c.course, bold, 21, 14, 640);
  course.lines.forEach((s, i) => center(s, low - 55 - i * (course.size + 4), course.size, bold));
  const dates = [`${say("Réussite le", "Completed on")} ${dateText(c.language, c.achieved_on)}`, c.issued_at ? `${say("Délivré le", "Issued on")} ${dateText(c.language, c.issued_at)}` : say("Date de délivrance : à venir", "Issue date: to come")];
  center(dates.join("     "), 207, 11.5, regular);

  // Trois signatures autorisées, puis le code de vérification.
  for (const [i, slot] of SLOTS.entries()) {
    const x = 145 + i * 178, s = c.signed.find((v) => v.slot === slot);
    if (s?.image && !draft) {
      const image = s.image.mime === "image/png" ? await pdf.embedPng(s.image.data) : await pdf.embedJpg(s.image.data), size = image.scaleToFit(140, 58);
      page.drawImage(image, { x: x - size.width / 2, y: 116 + (58 - size.height) / 2, width: size.width, height: size.height });
    } else if (draft) center(say("signature à la délivrance", "signed when issued"), 130, 8.5, regular, GREY, x);
    page.drawLine({ start: { x: x - 75, y: 110 }, end: { x: x + 75, y: 110 }, thickness: 0.7, color: GREY });
    if (s) { const n = fit(s.name, bold, 10, 6, 165); center(n.lines[0], 96, n.size, bold, main, x); }
    center(SLOT_TITLES[slot][c.language], 83, 8.5, regular, GREY, x);
  }
  if (!draft && c.public_id) {
    page.drawImage(await pdf.embedPng(await QRCode.toBuffer(`${SITE_URL}/certificat/${c.public_id}`, { margin: 1, width: 400, errorCorrectionLevel: "M" })), { x: 667, y: 100, width: 86, height: 86 });
    center(say("Scannez pour vérifier", "Scan to verify"), 87, 8, regular, GREY, 710);
    center(`${SITE_URL.replace(/^https?:\/\//, "")}/certificat`, 76, 7, regular, GREY, 710);
  } else center(say("Code de vérification", "Verification code"), 130, 8.5, regular, GREY, 710);
  if (draft) center(say("Numéro donné à la délivrance", "Number given when issued"), 48, 10, bold, main);
  else {
    center(`${say("Numéro de vérification :", "Verification number:")} ${c.code}`, 56, 11.5, bold, main);
    center(`${say("Registre", "Register")} ${c.number}`, 41, 8.5, regular, GREY);
  }
  return pdf.save();
}
/** Toutes les lettres de ce nom existent-elles dans la police ? Sinon il serait imprimé avec des « ? ». */
export async function printable(name: string): Promise<boolean> { return !(await newPdf("")).safe(name).includes("?"); }

/** Une image abîmée bloquerait la délivrance : elle est refusée dès l'envoi. */
export async function readableImage(f: { mime: string; data: Uint8Array }): Promise<boolean> {
  const { pdf } = await newPdf("");
  try { await (f.mime === "image/png" ? pdf.embedPng(f.data) : pdf.embedJpg(f.data)); return true; } catch { return false; }
}

const model = async (run?: Q) => ({ model: await getSetting("certificate", run), org: (await getSetting("org", run)).name });
export async function previewCertificate(c: Certificate): Promise<Uint8Array> {
  const m = await model();
  return drawCertificate({ language: c.language, name: c.name, course: c.course_title, achieved_on: c.achieved_on, issued_at: null, number: null, public_id: null, signed: [] }, m.model, m.org);
}
export async function sampleCertificate(language: Lang): Promise<Uint8Array> {
  const m = await model(), say = speak(language);
  return drawCertificate({ language, name: say("Prénom et nom de l'étudiant", "Student's full name"), course: say("Titre de la formation", "Course title"), achieved_on: new Date().toISOString().slice(0, 10), issued_at: null, number: null, public_id: null, signed: [] }, m.model, m.org);
}

/** Délivre un certificat approuvé : numéro, signatures et PDF en une seule opération. La base revérifie les deux accords et les trois signatures. */
export const issueCertificate = (id: number, by: User) => tx(async (run) => {
  const before = await one<{ status: string }>("select status from certificates where id = $1 for update", [id], run);
  if (before?.status !== "approved") throw new UserError("Ce certificat n'est pas prêt à être délivré. Rechargez la page.");
  await run("update certificates set status = 'issued' where id = $1", [id]);
  const c = (await getCertificate(id, run))!, m = await model(run), signed = [];
  for (const s of await getSigned(id, run)) signed.push({ ...s, image: (await loadFile(s.file_id, run)) ?? null });
  if (signed.some((s) => !s.image)) throw new Error("Image de signature introuvable");
  const data = await drawCertificate({ ...c, course: c.course_title, signed }, m.model, m.org);
  const file = await saveFile(run, "certificate", { name: `${c.number}.pdf`, mime: "application/pdf", data });
  await run("update certificates set file_id = $2::uuid where id = $1", [id, file]);
  await audit(run, by, "Certificat délivré", "certificate", id, null, { numero: c.number, nom: c.name, formation: c.course_title, version: c.revision });
  await notifyMember(run, { id: c.user_id, email: c.email }, inCourse(c.language, (say) => ({ title: say("Votre certificat est prêt", "Your certificate is ready"), body: say(`« ${c.course_title} », numéro de vérification ${c.code}. Félicitations !`, `“${c.course_title}”, verification number ${c.code}. Congratulations!`), link: "/espace/certificats", fileId: file })));
  return c.number!;
});
/** Délivre tout ce qui attendait une signature. Rien si une condition manque encore. */
export async function issueReady(by: User): Promise<number> {
  if ((await getMissing()).length) return 0;
  const ready = await tx((run) => run<{ id: number }>("select id from certificates where status = 'approved' order by id limit 50"));
  let n = 0;
  for (const c of ready) { await issueCertificate(c.id, by); n++; }
  return n;
}
export const askSignatures = (run: Q, c: Pick<Certificate, "id" | "name">) => notifyStaff(run, "certificates.sign", { title: "Un certificat attend les signatures", body: `${c.name} : le certificat est approuvé. Il sera délivré quand les trois signatures seront autorisées.`, link: "/gestion/certificats/signatures" });
