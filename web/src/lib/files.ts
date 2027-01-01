import "server-only";
import { sha256 } from "@/lib/auth";
import { one, q, type Q } from "@/lib/db";
import { UserError } from "@/lib/errors";

export const MAX_FILE = 4 * 1024 * 1024;
type Kind = "proof" | "document" | "signature" | "stamp" | "receipt" | "report" | "media" | "certificate";

/** Le type est lu dans le contenu du fichier : son nom ne prouve rien. */
function sniff(b: Uint8Array): string | null {
  const starts = (...bytes: number[]) => bytes.every((x, i) => b[i] === x);
  if (starts(0xff, 0xd8, 0xff)) return "image/jpeg";
  if (starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "image/png";
  if (starts(0x25, 0x50, 0x44, 0x46, 0x2d)) return "application/pdf";
  return null;
}
const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "application/pdf": "pdf" };

export type Upload = { name: string; mime: string; data: Uint8Array };
export async function readUpload(value: FormDataEntryValue | null, { required, images }: { required?: string; images?: boolean } = {}): Promise<Upload | null> {
  if (!(value instanceof File) || !value.size) {
    if (required) throw new UserError(required);
    return null;
  }
  if (value.size > MAX_FILE) throw new UserError("Ce fichier dépasse 4 Mo. Envoyez une capture d'écran ou une photo plus légère.");
  const data = new Uint8Array(await value.arrayBuffer());
  const mime = sniff(data);
  if (!mime || (images && mime === "application/pdf")) throw new UserError(images ? "Choisissez une image PNG ou JPG." : "Choisissez une image JPG, PNG ou un fichier PDF.");
  const base = value.name.replace(/\.[^.]*$/, "").replace(/[^\p{L}\p{N} _-]/gu, "").trim().slice(0, 60) || "document";
  return { name: `${base}.${EXT[mime]}`, mime, data };
}

const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
export async function readExcel(value: FormDataEntryValue | null): Promise<Upload> {
  if (!(value instanceof File) || !value.size) throw new UserError("Choisissez le fichier Excel à importer.");
  if (value.size > MAX_FILE) throw new UserError("Ce fichier dépasse 4 Mo.");
  const data = new Uint8Array(await value.arrayBuffer());
  if (![0x50, 0x4b, 0x03, 0x04].every((x, i) => data[i] === x)) throw new UserError("Choisissez un fichier Excel au format .xlsx.");
  return { name: `${value.name.replace(/\.[^.]*$/, "").replace(/[^\p{L}\p{N} _-]/gu, "").trim().slice(0, 60) || "import"}.xlsx`, mime: XLSX, data };
}

export async function saveFile(run: Q, kind: Kind, file: Upload): Promise<string> {
  const row = await one<{ id: string }>("insert into files (kind, name, mime, size, sha256, data) values ($1, $2, $3, $4, $5, $6) returning id", [kind, file.name, file.mime, file.data.length, sha256(file.data), file.data], run);
  return row!.id;
}
export const loadFile = (id: string, run: Q = q) => one<Upload & { kind: Kind }>("select name, mime, data, kind from files where id = $1::uuid", [id], run);

export const fileResponse = (f: Upload, inline = false) =>
  new Response(Buffer.from(f.data), {
    headers: {
      "Content-Type": f.mime,
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(f.name)}`,
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
