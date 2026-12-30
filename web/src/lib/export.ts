import "server-only";
import type { PDFFont } from "pdf-lib";
import writeXlsx from "write-excel-file/node";
import { decimalsOf, formatMoney, toInput } from "@/lib/money";
import { GREY, LINE, NAVY, newPdf, wrap } from "@/lib/receipts";
import type { Column, Table } from "@/lib/reports";
import { formatDate, formatNumber } from "@/lib/site";

type Cell = Table["rows"][number][number];
export function cellText(v: Cell, c: Column, currency: string): string {
  if (v === null || v === "") return "";
  if (c.kind === "money") return formatMoney(Number(v), currency);
  if (c.kind === "int") return formatNumber(Number(v));
  return c.kind === "date" && /^\d{4}-/.test(String(v)) ? formatDate(String(v)) : String(v);
}
const allRows = (t: Table) => [...t.rows, ...(t.total ? [t.total] : [])];

/** Un texte qui commence comme une formule serait exécuté par Excel : l'apostrophe l'en empêche. */
const inert = (s: string) => (/^[=+\-@\t\r]/.test(s) ? `'${s}` : s);

const csvLine = (cells: string[]) => cells.map((c) => (/[";\n\r]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(";");
/** Tableau simple, une ligne de titres puis les données. */
export const csvText = (rows: string[][]) => `\uFEFF${rows.map((r) => csvLine(r.map(inert))).join("\r\n")}\r\n`;

export function toCsv(title: string, tables: Table[]): Uint8Array {
  const raw = (v: Cell, c: Column, cur: string) => (v === null ? "" : c.kind === "money" ? toInput(Number(v), cur) : typeof v === "number" ? String(v) : inert(v));
  const line = csvLine, out = [line([inert(title)])];
  for (const t of tables) out.push("", line([t.title, t.currency]), line(t.columns.map((c) => c.label)), ...allRows(t).map((r) => line(r.map((v, i) => raw(v, t.columns[i], t.currency)))));
  return new TextEncoder().encode(`\uFEFF${out.join("\r\n")}\r\n`);
}

export type XCell = { value?: string | number | Date; type?: StringConstructor | NumberConstructor | DateConstructor; format?: string; fontWeight?: "bold"; formula?: string; backgroundColor?: string; wrap?: boolean } | null;
export type Sheet = { sheet: string; data: XCell[][]; columns: { width: number }[]; stickyRowsCount?: number };
export const toBook = async (sheets: Sheet[]) => new Uint8Array(await writeXlsx(sheets as unknown as Parameters<typeof writeXlsx>[0]).toBuffer());
export const toXlsx = (title: string, tables: Table[]) => toBook([toSheet(title, title, tables)]);
export function toSheet(name: string, title: string, tables: Table[]): Sheet {
  const bold = { fontWeight: "bold" as const };
   type C = XCell;
  const data: C[][] = [[{ value: title, type: String, ...bold }]];
  for (const t of tables) {
    const d = decimalsOf(t.currency);
    data.push([], [{ value: `${t.title} (${t.currency})`, type: String, ...bold }], t.columns.map((c) => ({ value: c.label, type: String, ...bold })));
    allRows(t).forEach((r, i) => data.push(r.map((v, j): C => {
      const kind = t.columns[j].kind, style = i >= t.rows.length ? bold : {};
      if (v === null || v === "") return null;
      if (kind === "money") return { value: Number(v) / 10 ** d, type: Number, format: d ? "#,##0.00" : "#,##0", ...style };
      if (kind === "int") return { value: Number(v), type: Number, format: "#,##0", ...style };
      if (kind === "date" && /^\d{4}-/.test(String(v))) return { value: new Date(String(v)), type: Date, format: "dd/mm/yyyy", ...style };
      return { value: String(v), type: String, ...style };
    })));
  }
  const width = Math.max(1, ...tables.map((t) => t.columns.length));
  return { sheet: name.replace(/[\\/?*[\]:]/g, " ").slice(0, 31), data, columns: Array.from({ length: width }, (_, i) => ({ width: i ? 20 : 34 })) };
}

export async function toPdf(title: string, subtitle: string, tables: Table[]): Promise<Uint8Array> {
  const { pdf, regular, bold, safe, logo } = await newPdf(title);
  const W = 841.89, H = 595.28, M = 40, S = 8;
  let page = pdf.addPage([W, H]), y = H - M;
  const next = () => { page = pdf.addPage([W, H]); y = H - M; };
  const l = logo.scaleToFit(110, 34);
  page.drawImage(logo, { x: W - M - l.width, y: H - M - 26, width: l.width, height: l.height });
  page.drawText(safe(title), { x: M, y: y - 14, size: 18, font: bold, color: NAVY });
  page.drawText(safe(subtitle), { x: M, y: y - 32, size: 9, font: regular, color: GREY });
  y -= 58;
  if (!tables.length) page.drawText(safe("Aucune opération sur cette période."), { x: M, y, size: 10, font: regular, color: NAVY });
  for (const t of tables) {
    const weights = t.columns.map((c, i) => (c.label === "Description" ? 2.4 : c.kind === "money" ? 1.15 : c.kind ? 1 : i === 0 ? 1.7 : 1.3));
    const unit = (W - 2 * M) / weights.reduce((a, b) => a + b, 0), widths = weights.map((w) => w * unit);
    const row = (cells: string[], font: PDFFont) => {
      const lines = cells.map((c, i) => wrap(safe(c), font, S, widths[i] - 8));
      const height = Math.max(1, ...lines.map((x) => x.length)) * 11 + 5;
      if (y - height < M) next();
      let x = M;
      lines.forEach((parts, i) => {
        parts.forEach((s, k) => page.drawText(s, { x: t.columns[i].kind === "money" || t.columns[i].kind === "int" ? x + widths[i] - 8 - font.widthOfTextAtSize(s, S) : x, y: y - 9 - k * 11, size: S, font, color: NAVY }));
        x += widths[i];
      });
      y -= height;
      page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.5, color: LINE });
    };
    if (y < M + 70) next();
    page.drawText(safe(`${t.title} (${t.currency})`), { x: M, y: y - 10, size: 11, font: bold, color: NAVY });
    y -= 20;
    row(t.columns.map((c) => c.label), bold);
    t.rows.forEach((r) => row(r.map((v, i) => cellText(v, t.columns[i], t.currency)), regular));
    if (t.total) row(t.total.map((v, i) => cellText(v, t.columns[i], t.currency)), bold);
    y -= 22;
  }
  pdf.getPages().forEach((p, i, all) => p.drawText(`${i + 1} / ${all.length}`, { x: W - M - 24, y: 20, size: 7.5, font: regular, color: GREY }));
  return pdf.save();
}
