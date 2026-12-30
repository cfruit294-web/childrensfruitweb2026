import { inflateRawSync } from "node:zlib";

// Lecteur .xlsx réduit au nécessaire : les valeurs des cellules. Aucune formule n'est exécutée, aucun lien n'est suivi.
export type CellValue = string | number | boolean | null;
export type Row = { n: number; cells: CellValue[] };
const MAX_PART = 40 * 1024 * 1024, MAX_ROWS = 50_000, MAX_COLUMNS = 60;

/** Lit la liste des fichiers à la fin de l'archive, puis n'ouvre que ceux demandés, avec une taille limite. */
function unzip(data: Uint8Array) {
  const b = Buffer.from(data.buffer, data.byteOffset, data.byteLength), files = new Map<string, { at: number; size: number; method: number }>();
  let end = b.length - 22;
  while (end >= 0 && b.readUInt32LE(end) !== 0x06054b50) end--;
  if (end < 0) throw new Error("zip");
  let p = b.readUInt32LE(end + 16);
  for (let i = b.readUInt16LE(end + 10); i > 0; i--) {
    if (b.readUInt32LE(p) !== 0x02014b50) throw new Error("zip");
    const name = b.toString("utf8", p + 46, p + 46 + b.readUInt16LE(p + 28));
    files.set(name.replace(/\\/g, "/"), { at: b.readUInt32LE(p + 42), size: b.readUInt32LE(p + 20), method: b.readUInt16LE(p + 10) });
    p += 46 + b.readUInt16LE(p + 28) + b.readUInt16LE(p + 30) + b.readUInt16LE(p + 32);
  }
  return (name: string): string | null => {
    const f = files.get(name);
    if (!f) return null;
    const from = f.at + 30 + b.readUInt16LE(f.at + 26) + b.readUInt16LE(f.at + 28), raw = b.subarray(from, from + f.size);
    if (f.method === 0) return raw.toString("utf8");
    if (f.method !== 8) throw new Error("zip");
    return inflateRawSync(raw, { maxOutputLength: MAX_PART }).toString("utf8");
  };
}
const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const plain = (s: string) => s.replace(/&(?:#(\d+)|#x([0-9a-f]+)|(\w+));/gi, (all, d, h, name) => { const n = d ? Number(d) : h ? parseInt(h, 16) : 0; return name ? ENTITIES[name] ?? all : n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : ""; }).replace(/_x([0-9A-F]{4})_/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
const attr = (s: string, name: string) => { const m = new RegExp(`(?:^|\\s)(?:\\w+:)?${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`).exec(s); return m ? plain(m[1] ?? m[2]) : ""; };
/** Parcourt les balises une par une, avec le texte qui suit chacune. */
function* tags(xml: string) {
  for (const m of xml.matchAll(/<(\/?)(?:[\w.-]+:)?([\w.-]+)([^>]*)>([^<]*)/g)) yield { open: !m[1], name: m[2], attrs: m[3], alone: m[3].endsWith("/"), text: m[4] };
}
function strings(xml: string | null): string[] {
  const out: string[] = [];
  let now: string | null = null, phonetic = false;
  for (const t of xml ? tags(xml) : []) {
    if (t.name === "si") { if (t.open && !t.alone) now = ""; else { out.push(now ?? ""); now = null; } }
    else if (t.name === "rPh") phonetic = t.open && !t.alone;
    else if (t.name === "t" && t.open && !t.alone && now !== null && !phonetic) now += plain(t.text);
  }
  return out;
}
const columnOf = (ref: string) => { let n = 0; for (const c of /^[A-Z]{1,3}/.exec(ref)?.[0] ?? "") n = n * 26 + c.charCodeAt(0) - 64; return n - 1; };
function rows(xml: string, shared: string[]): Row[] {
  const out: Row[] = [];
  let row: Row | null = null, col = -1, type = "", value: string | null = null, inline = false;
  const finish = () => {
    if (!row || col < 0 || col >= MAX_COLUMNS || value === null) return;
    while (row.cells.length < col) row.cells.push(null);
    row.cells[col] = type === "s" ? shared[Number(value)] ?? "" : type === "b" ? value === "1" : type === "" || type === "n" ? (value.trim() === "" ? null : Number(value)) : value;
  };
  for (const t of tags(xml)) {
    if (t.name === "row") {
      if (t.open) { if (out.length >= MAX_ROWS) throw new Error("lignes"); row = { n: Number(attr(t.attrs, "r")) || (out.at(-1)?.n ?? 0) + 1, cells: [] }; out.push(row); col = -1; }
      if (!t.open || t.alone) row = null;
    } else if (t.name === "c" && row) {
      if (t.open) { const ref = attr(t.attrs, "r"); col = ref ? columnOf(ref) : col + 1; type = attr(t.attrs, "t"); value = null; }
      if (!t.open && value !== null) finish();
    } else if (t.name === "v" && t.open && !t.alone) value = plain(t.text);
    else if (t.name === "is") inline = t.open && !t.alone;
    else if (t.name === "t" && inline && t.open && !t.alone) value = (value ?? "") + plain(t.text);
  }
  return out;
}
export type Workbook = { date1904: boolean; sheet: (name: string) => Row[] | null };
export function readXlsx(data: Uint8Array): Workbook {
  const read = unzip(data), book = read("xl/workbook.xml"), rels = read("xl/_rels/workbook.xml.rels");
  if (!book || !rels) throw new Error("xlsx");
  const targets = new Map<string, string>(), sheets = new Map<string, string>(), shared = strings(read("xl/sharedStrings.xml"));
  let date1904 = false;
  for (const t of tags(rels)) if (t.name === "Relationship" && t.open) targets.set(attr(t.attrs, "Id"), attr(t.attrs, "Target").replace(/^\/?(?:xl\/)?/, "xl/"));
  for (const t of tags(book)) {
    if (t.name === "sheet" && t.open) sheets.set(attr(t.attrs, "name"), targets.get(/(?:^|\s)\w+:id\s*=\s*["']([^"']*)/.exec(t.attrs)?.[1] ?? "") ?? "");
    if (t.name === "workbookPr" && t.open) date1904 = /^(1|true)$/.test(attr(t.attrs, "date1904"));
  }
  return { date1904, sheet: (name) => { const file = sheets.get(name), xml = file ? read(file) : null; return xml === null ? null : rows(xml, shared); } };
}
/** Une date Excel est un nombre de jours. « 15/03/2027 » et « 2027-03-15 » sont aussi acceptés. */
export function cellDate(v: CellValue, date1904: boolean): string | null {
  if (typeof v === "number") return v >= 1 && v < 110_000 ? new Date(Math.round((Math.floor(v) + (date1904 ? 1462 : 0) - 25_569) * 86_400_000)).toISOString().slice(0, 10) : null;
  const s = String(v ?? "").trim(), m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s), iso = m ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : s.slice(0, 10);
  return /^\d{4}-\d\d-\d\d$/.test(iso) && !Number.isNaN(Date.parse(iso)) && new Date(iso).toISOString().slice(0, 10) === iso && (m || s.length === 10 || s[10] === "T") ? iso : null;
}
