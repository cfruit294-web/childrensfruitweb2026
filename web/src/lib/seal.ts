import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { cookieName, isLocal, keyFor } from "@/lib/auth";

/** Chiffré et signé avec AUTH_SECRET. Chaque usage a sa clé : un jeton ne sert jamais à autre chose. */
export function seal(purpose: string, value: unknown): string {
  const iv = randomBytes(12), c = createCipheriv("aes-256-gcm", keyFor(purpose), iv);
  const data = Buffer.concat([c.update(JSON.stringify(value), "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), data]).toString("base64url");
}
export function unseal<T>(purpose: string, text: string): T | null {
  try {
    const b = Buffer.from(text, "base64url"), d = createDecipheriv("aes-256-gcm", keyFor(purpose), b.subarray(0, 12), { authTagLength: 16 });
    d.setAuthTag(b.subarray(12, 28));
    return JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString("utf8")) as T;
  } catch { return null; }
}

/** Étape en cours, gardée quelques minutes dans un cookie illisible. */
export async function setTicket(name: string, value: object, minutes: number) {
  (await cookies()).set(await cookieName(name), seal(name, { ...value, exp: Date.now() + minutes * 60_000 }), { httpOnly: true, sameSite: "lax", secure: !(await isLocal()), path: "/", maxAge: minutes * 60 });
}
export async function getTicket<T>(name: string): Promise<T | null> {
  const raw = (await cookies()).get(await cookieName(name))?.value, v = raw ? unseal<T & { exp: number }>(name, raw) : null;
  return v && v.exp > Date.now() ? v : null;
}
export const dropTicket = async (name: string) => { (await cookies()).set(await cookieName(name), "", { httpOnly: true, sameSite: "lax", secure: !(await isLocal()), path: "/", maxAge: 0 }); };
