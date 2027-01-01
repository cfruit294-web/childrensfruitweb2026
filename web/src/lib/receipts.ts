import "server-only";
import { readFileSync } from "node:fs";
import path from "node:path";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import QRCode from "qrcode";
import { trackingPath } from "@/lib/auth";
import { one, q, tx, type Q } from "@/lib/db";
import type { ReceiptData } from "@/lib/donations";
import { UserError } from "@/lib/errors";
import { loadFile, saveFile } from "@/lib/files";
import { formatMoney } from "@/lib/money";
import { notifyDonor } from "@/lib/notify";
import { getSetting } from "@/lib/settings";
import { formatDate, SITE_URL } from "@/lib/site";

const asset = (name: string) => readFileSync(path.join(process.cwd(), "src/assets", name));
export const NAVY = rgb(0.047, 0.122, 0.227), GOLD = rgb(0.72, 0.53, 0.13), GREY = rgb(0.35, 0.39, 0.44), LINE = rgb(0.87, 0.85, 0.8);

export async function newPdf(title: string) {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  pdf.setTitle(title);
  pdf.setAuthor("Children's Fruit");
  const regular = await pdf.embedFont(asset("Poppins-Regular.ttf"), { subset: true });
  const bold = await pdf.embedFont(asset("Poppins-SemiBold.ttf"), { subset: true });
  const known = new Set(regular.getCharacterSet());
  /** Un caractère absent de la police ne doit pas bloquer le document. */
  const safe = (s: string) => Array.from(s.replace(/[\u202f\u00a0\s]/g, " ").replace(/[’]/g, "'")).map((c) => (known.has(c.codePointAt(0)!) ? c : c.normalize("NFD")[0] !== c && known.has(c.normalize("NFD").codePointAt(0)!) ? c.normalize("NFD")[0] : "?")).join("");
  const logo = await pdf.embedPng(asset("logo.png"));
  return { pdf, regular, bold, safe, logo };
}

export function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (let word of text.split(" ")) {
    while (font.widthOfTextAtSize(word, size) > width) {
      let n = word.length;
      while (font.widthOfTextAtSize(word.slice(0, n), size) > width) n--;
      if (line) lines.push(line);
      lines.push(word.slice(0, n));
      word = word.slice(n);
      line = "";
    }
    const next = line ? `${line} ${word}` : word;
    if (font.widthOfTextAtSize(next, size) > width) { lines.push(line); line = word; } else line = next;
  }
  return line ? [...lines, line] : lines;
}

async function drawImage(run: Q, pdf: PDFDocument, page: PDFPage, fileId: string, box: { x: number; y: number; w: number; h: number }) {
  const file = await loadFile(fileId, run);
  if (!file) throw new Error("Image officielle introuvable");
  const image = file.mime === "image/png" ? await pdf.embedPng(file.data) : await pdf.embedJpg(file.data);
  const s = image.scaleToFit(box.w, box.h);
  page.drawImage(image, { x: box.x + (box.w - s.width) / 2, y: box.y + (box.h - s.height) / 2, width: s.width, height: s.height });
}

type Row = { id: number; number: string; public_id: string; data: ReceiptData; issued_at: Date; file_id: string | null; donation_id: number };

async function render(run: Q, r: Row, official: { signatory: string; title: string; signature: string; stamp: string }): Promise<Uint8Array> {
  const d = r.data;
  const { pdf, regular, bold, safe, logo } = await newPdf(`Décharge de don ${r.number}`);
  const page = pdf.addPage([595.28, 841.89]);
  const L = 56, R = 539, W = R - L;
  const text = (s: string, x: number, y: number, size = 10, font = regular, color = NAVY) => page.drawText(safe(s), { x, y, size, font, color });
  page.drawRectangle({ x: 0, y: 830, width: 595.28, height: 12, color: NAVY });
  page.drawRectangle({ x: 0, y: 827, width: 595.28, height: 3, color: GOLD });
  const l = logo.scaleToFit(170, 52);
  page.drawImage(logo, { x: L, y: 762, width: l.width, height: l.height });
  [d.org.name, d.org.address, d.org.phone, d.org.email].filter(Boolean).forEach((s, i) => {
    const font = i ? regular : bold, size = i ? 9 : 11;
    text(s, R - font.widthOfTextAtSize(safe(s), size), 800 - i * 14, size, font, i ? GREY : NAVY);
  });
  text("DÉCHARGE DE DON", L, 700, 24, bold);
  page.drawRectangle({ x: L, y: 690, width: 60, height: 3, color: GOLD });
  text(`N° ${r.number}`, L, 666, 13, bold, GOLD);
  text(`Émise le ${formatDate(r.issued_at.toISOString())}. Référence du don : ${d.ref}`, L, 648, 9.5, regular, GREY);

  page.drawRectangle({ x: L, y: 560, width: W, height: 68, color: rgb(0.984, 0.965, 0.925) });
  text("Montant reçu", L + 18, 606, 9.5, regular, GREY);
  text(formatMoney(d.amount, d.currency), L + 18, 578, 22, bold);
  let y = 534;
  const rows: [string, string][] = [
    ["Reçu de", d.name], ["Organisation", d.organization], ["Montant en lettres", d.words && d.words[0].toUpperCase() + d.words.slice(1)], ["Date de réception", formatDate(d.receivedOn)],
    ["Moyen de paiement", d.channel], ["Référence de paiement", d.txRef], ["Projet soutenu", d.project], ["Précision", d.purpose],
  ];
  for (const [label, value] of rows.filter((x) => x[1])) {
    const lines = wrap(safe(value), bold, 10.5, W - 165);
    text(label, L, y, 9.5, regular, GREY);
    lines.forEach((s, i) => page.drawText(s, { x: L + 160, y: y - i * 14, size: 10.5, font: bold, color: NAVY }));
    y -= lines.length * 14 + 9;
    page.drawLine({ start: { x: L, y: y + 5 }, end: { x: R, y: y + 5 }, thickness: 0.6, color: LINE });
    y -= 8;
  }
  const statement = `${d.org.name} confirme avoir reçu la somme indiquée ci-dessus, à titre de don, et remercie sincèrement son donateur. Ce document atteste la réception du don. Il ne constitue pas un certificat de déduction fiscale.`;
  wrap(safe(statement), regular, 10, W).forEach((s) => { y -= 15; page.drawText(s, { x: L, y, size: 10, font: regular, color: NAVY }); });

  const url = `${SITE_URL}/decharge/${r.public_id}`;
  page.drawImage(await pdf.embedPng(await QRCode.toBuffer(url, { margin: 1, width: 300, errorCorrectionLevel: "M" })), { x: L, y: 80, width: 84, height: 84 });
  text("Vérifier ce document", L + 94, 146, 9, bold);
  ["Scannez ce code, ou saisissez", "le numéro à cette adresse :"].forEach((s, i) => text(s, L + 94, 132 - i * 11, 8, regular, GREY));
  const site = `${SITE_URL.replace("https://", "")}/decharge`;
  text(site, L + 94, 108, Math.min(8, (8 * 140) / regular.widthOfTextAtSize(site, 8)), regular, GREY);
  await drawImage(run, pdf, page, official.signature, { x: 300, y: 112, w: 120, h: 72 });
  await drawImage(run, pdf, page, official.stamp, { x: 432, y: 98, w: 106, h: 100 });
  page.drawLine({ start: { x: 300, y: 106 }, end: { x: 425, y: 106 }, thickness: 0.6, color: GREY });
  text(official.signatory, 300, 92, 9, bold);
  text(official.title, 300, 80, 8.5, regular, GREY);
  text(`Don vérifié par ${d.issuedBy}. Identifiant : ${r.public_id}`, L, 44, 7.5, regular, GREY);
  return pdf.save();
}

/** Crée le PDF une seule fois. Sans signature ni cachet officiels, la décharge reste en attente. */
export async function issuePdf(receiptId: number): Promise<string> {
  return tx(async (run) => {
    const r = await one<Row>("select id, number, public_id, data, issued_at, file_id, donation_id from receipts where id = $1 for update", [receiptId], run);
    if (!r) throw new UserError("Décharge introuvable.");
    if (r.file_id) return r.file_id;
    const official = await getSetting("receipt", run);
    if (!official.signature || !official.stamp || !official.signatory) throw new UserError("La signature, le nom du signataire et le cachet officiels doivent être ajoutés dans Paramètres avant de créer le PDF.");
    const data = await render(run, { ...r, issued_at: new Date(r.issued_at) }, official);
    const fileId = await saveFile(run, "receipt", { name: `Décharge ${r.number}.pdf`, mime: "application/pdf", data });
    await run("update receipts set file_id = $2::uuid where id = $1", [r.id, fileId]);
    const d = await one<{ id: number; ref: string; user_id: number | null; email: string }>("select id, ref, user_id, email from donations where id = $1", [r.donation_id], run);
    await notifyDonor(run, d!, (say) => ({ title: say("Votre décharge de don est disponible", "Your donation receipt is available"), body: say(`Décharge numéro ${r.number}.`, `Receipt number ${r.number}. The document is in French.`), link: trackingPath(d!.ref), fileId }));
    return fileId;
  });
}

/** Reprise des PDF en attente. Aucun effet sur la comptabilité. */
export async function issuePending(): Promise<number> {
  const pending = await q<{ id: number }>("select id from receipts where file_id is null and revoked_at is null order by id limit 50");
  for (const r of pending) await issuePdf(r.id);
  return pending.length;
}
