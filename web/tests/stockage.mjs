// Faux stockage S3, en mémoire, pour les essais. Il refuse une signature fausse ou expirée, comme le vrai.
// À la main : node tests/stockage.mjs 3109 [dossier]  (clé « cle », secret « secret », bucket « essai »). Avec un dossier, les fichiers restent d'une fois à l'autre.
import { createHash, createHmac, randomUUID } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";

class Disk extends Map {
  constructor(dir, file) { super(); mkdirSync(dir, { recursive: true }); for (const f of readdirSync(dir)) super.set(decodeURIComponent(f), readFileSync(join(dir, f))); this.file = file; }
  set(name, body) { if (this.file) writeFileSync(this.file(name), body); return super.set(name, body); }
  delete(name) { if (super.delete(name)) rmSync(this.file(name), { force: true }); return true; }
}
const h = (k, s, f) => createHmac("sha256", k).update(s).digest(f);
export async function openStorage({ port = 0, key = "cle", secret = "secret", origin = "*", dir = "" } = {}) {
  const file = (name) => join(dir, encodeURIComponent(name)), objects = dir ? new Disk(dir, file) : new Map(), uploads = new Map(), state = { objects, uploads, down: false };
  const signed = (method, url) => {
    const [path, query = ""] = url.split("?"), p = new URLSearchParams(query), got = p.get("X-Amz-Signature"), date = p.get("X-Amz-Date") ?? "", scope = (p.get("X-Amz-Credential") ?? "").split("/").slice(1);
    if (p.get("X-Amz-Credential")?.split("/")[0] !== key) return false;
    const at = Date.parse(date.replace(/(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z/, "$1-$2-$3T$4:$5:$6Z"));
    if (!(Date.now() < at + Number(p.get("X-Amz-Expires")) * 1000)) return false;
    const canon = [method, path, query.split("&").filter((x) => !x.startsWith("X-Amz-Signature=")).sort().join("&"), `host:127.0.0.1:${server.address().port}`, "", "host", "UNSIGNED-PAYLOAD"].join("\n");
    const k = h(h(h(h(`AWS4${secret}`, scope[0]), scope[1]), scope[2]), scope[3]);
    return got === h(k, ["AWS4-HMAC-SHA256", date, scope.join("/"), createHash("sha256").update(canon).digest("hex")].join("\n"), "hex");
  };
  const server = createServer(async (req, res) => {
    const chunks = []; for await (const c of req) chunks.push(c);
    const body = Buffer.concat(chunks), [path, query] = req.url.split("?"), p = new URLSearchParams(query), name = decodeURIComponent(path).replace(/^\/essai\//, ""), up = uploads.get(p.get("uploadId"));
    if (req.headers.origin) { res.setHeader("Access-Control-Allow-Origin", origin); res.setHeader("Access-Control-Expose-Headers", "ETag, Accept-Ranges, Content-Range, Content-Length"); }
    const send = (code, text = "", headers = {}) => { res.writeHead(code, headers); res.end(text); };
    if (req.method === "OPTIONS") return send(204, "", { "Access-Control-Allow-Methods": "GET, PUT, HEAD", "Access-Control-Allow-Headers": "content-type, range" });
    if (state.down) return req.socket.destroy();
    if (!path.startsWith("/essai/") || !signed(req.method, req.url)) return send(403, "<Error><Code>SignatureDoesNotMatch</Code></Error>");
    if (req.method === "POST" && p.has("uploads")) { const id = randomUUID(); uploads.set(id, { name, parts: new Map() }); return send(200, `<R><UploadId>${id}</UploadId></R>`); }
    if (p.has("uploadId") && !up) return send(404, "<Error><Code>NoSuchUpload</Code></Error>");
    if (req.method === "PUT" && up) { const tag = `"${createHash("md5").update(body).digest("hex")}"`; up.parts.set(Number(p.get("partNumber")), { tag, body }); return send(200, "", { ETag: tag }); }
    if (req.method === "POST" && up) {
      const asked = [...body.toString().matchAll(/<PartNumber>(\d+)<\/PartNumber><ETag>([^<]+)/g)].map((m) => [up.parts.get(Number(m[1])), m[2]]);
      if (!asked.length || asked.some(([x, tag]) => x?.tag !== tag)) return send(200, "<Error><Code>InvalidPart</Code></Error>"); // S3 répond parfois 200 avec une erreur
      objects.set(name, Buffer.concat(asked.map(([x]) => x.body))); uploads.delete(p.get("uploadId")); return send(200, "<CompleteMultipartUploadResult/>");
    }
    if (req.method === "DELETE") { if (up) uploads.delete(p.get("uploadId")); else objects.delete(name); return send(204); }
    if (req.method === "PUT") { objects.set(name, body); return send(200, "", { ETag: '"x"' }); }
    const o = objects.get(name);
    if (!o) return send(404, "<Error><Code>NoSuchKey</Code></Error>");
    const m = /bytes=(\d+)-(\d*)/.exec(req.headers.range ?? ""), from = m ? Number(m[1]) : 0, to = Math.min(m?.[2] ? Number(m[2]) : o.length - 1, o.length - 1), type = p.get("response-content-type") ?? "application/octet-stream";
    return send(m ? 206 : 200, o.subarray(from, to + 1), { "Content-Type": type, "Accept-Ranges": "bytes", "Content-Length": to - from + 1, ...(m && { "Content-Range": `bytes ${from}-${to}/${o.length}` }) });
  });
  await new Promise((r) => server.listen(port, "127.0.0.1", r));
  return Object.assign(state, { url: `http://127.0.0.1:${server.address().port}`, close: () => { server.closeAllConnections(); server.close(); } });
}
if (process.argv[1]?.endsWith("stockage.mjs")) console.log((await openStorage({ port: Number(process.argv[2]) || 3109, dir: process.argv[3] })).url);
