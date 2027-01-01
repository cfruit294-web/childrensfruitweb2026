import "server-only";
import { createHash, createHmac } from "node:crypto";
import { storageConfig } from "@/lib/storage-config";

export const storageReady = () => storageConfig(process.env) !== null;
const config = () => { const c = storageConfig(process.env); if (!c) throw new Error("Stockage non réglé"); return c; };
const enc = (s: string) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
const hmac = (key: string | Buffer, s: string) => createHmac("sha256", key).update(s).digest();

/** Adresse signée (AWS Signature V4) : elle permet une seule opération, sur un seul fichier, pendant un temps limité. */
export function signUrl(o: { method: string; url: string; query?: Record<string, string>; key: string; secret: string; region?: string; seconds: number; at?: Date }): string {
  const { host, pathname, origin } = new URL(o.url), stamp = (o.at ?? new Date()).toISOString().replace(/[-:]|\.\d{3}/g, ""), day = stamp.slice(0, 8), region = o.region ?? "auto", scope = `${day}/${region}/s3/aws4_request`;
  const params = { ...o.query, "X-Amz-Algorithm": "AWS4-HMAC-SHA256", "X-Amz-Credential": `${o.key}/${scope}`, "X-Amz-Date": stamp, "X-Amz-Expires": String(o.seconds), "X-Amz-SignedHeaders": "host" };
  const query = Object.entries(params).map(([k, v]) => `${enc(k)}=${enc(v)}`).sort().join("&");
  const request = [o.method, pathname, query, `host:${host}`, "", "host", "UNSIGNED-PAYLOAD"].join("\n");
  const signing = ["aws4_request"].reduce<Buffer>(hmac, hmac(hmac(hmac(`AWS4${o.secret}`, day), region), "s3"));
  const signature = createHmac("sha256", signing).update(["AWS4-HMAC-SHA256", stamp, scope, createHash("sha256").update(request).digest("hex")].join("\n")).digest("hex");
  return `${origin}${pathname}?${query}&X-Amz-Signature=${signature}`;
}
const sign = (method: string, path: string, query: Record<string, string> = {}, seconds = 300) => { const c = config(); return signUrl({ method, url: `${c.endpoint}/${enc(c.bucket)}/${path.split("/").map(enc).join("/")}`, query, key: c.key, secret: c.secret, seconds }); };
async function call(method: string, path: string, { query, body, headers, missing }: { query?: Record<string, string>; body?: string; headers?: Record<string, string>; missing?: boolean } = {}) {
  const r = await fetch(sign(method, path, query), { method, body, headers, cache: "no-store", signal: AbortSignal.timeout(30_000) });
  const text = r.ok && method === "GET" ? "" : await r.text();
  // Le service répond parfois « 200 » avec une erreur dans le texte.
  if ((!r.ok && !(missing && r.status === 404)) || (r.ok && text.includes("<Error>"))) throw new Error(`Stockage ${r.status} ${/<Code>([^<]*)/.exec(text)?.[1] ?? ""}`.trim());
  return { r, text };
}
const xml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export const PART = 10 * 1024 * 1024;
export const partsOf = (size: number) => Math.max(1, Math.ceil(size / PART));
export async function startUpload(path: string, mime: string): Promise<string> {
  const { text } = await call("POST", path, { query: { uploads: "" }, headers: { "Content-Type": mime } }), id = /<UploadId>([^<]+)</.exec(text)?.[1];
  if (!id) throw new Error("Stockage : envoi refusé");
  return id.replace(/&amp;/g, "&");
}
/** Le navigateur envoie chaque morceau directement au stockage, avec ces adresses. */
export const partUrls = (path: string, upload: string, size: number) => Array.from({ length: partsOf(size) }, (_, i) => sign("PUT", path, { partNumber: String(i + 1), uploadId: upload }, 12 * 3600));
export const endUpload = (path: string, upload: string, tags: string[]) => call("POST", path, { query: { uploadId: upload }, body: `<CompleteMultipartUpload>${tags.map((t, i) => `<Part><PartNumber>${i + 1}</PartNumber><ETag>${xml(t)}</ETag></Part>`).join("")}</CompleteMultipartUpload>` });
export const cancelUpload = (path: string, upload: string) => call("DELETE", path, { query: { uploadId: upload }, missing: true });
/** Taille réelle et premiers octets du fichier reçu. */
export async function peek(path: string): Promise<{ size: number; head: Uint8Array }> {
  const { r } = await call("GET", path, { headers: { Range: "bytes=0-1023" } });
  if (r.status !== 206) { await r.body?.cancel(); throw new Error("Stockage : lecture partielle refusée"); }
  return { size: Number(/\/(\d+)$/.exec(r.headers.get("content-range") ?? "")?.[1] ?? 0), head: new Uint8Array(await r.arrayBuffer()) };
}
export const removeObject = (path: string) => call("DELETE", path, { missing: true });
export const readUrl = (path: string, mime: string, seconds = 4 * 3600) => sign("GET", path, { "response-content-type": mime, "response-content-disposition": "inline", "response-cache-control": "private, max-age=14400" }, seconds);
/** Écrit, relit et efface un petit fichier. */
export async function tryStorage() {
  const path = `essai/${crypto.randomUUID()}.txt`;
  await call("PUT", path, { body: "essai" });
  try { if ((await peek(path)).size !== 5) throw new Error("Stockage : fichier différent"); } finally { await removeObject(path); }
}
