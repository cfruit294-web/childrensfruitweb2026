import "server-only";
import { createHash, createHmac, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { hasDb, one, q, type Q } from "@/lib/db";
import { UserError } from "@/lib/errors";
import { can, isStaff, type Permission, type User } from "@/lib/permissions";

const COOKIE = "cf_session";
const HOURS = { staff: 12, partner: 24 * 7 };

export const sha256 = (s: string | Uint8Array) => createHash("sha256").update(s).digest("hex");
export const newToken = () => randomBytes(32).toString("base64url");

const derive = (password: string, salt: Buffer) =>
  new Promise<Buffer>((ok, ko) => scrypt(password.normalize("NFKC"), salt, 64, { N: 2 ** 16, r: 8, p: 1, maxmem: 2 ** 27 }, (e, key) => (e ? ko(e) : ok(key))));
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  return `${salt.toString("base64")}.${(await derive(password, salt)).toString("base64")}`;
}
const DUMMY = `${Buffer.alloc(16).toString("base64")}.${Buffer.alloc(64).toString("base64")}`;
/** Même durée que le compte existe ou non. */
export async function checkPassword(password: string, saved?: string | null): Promise<boolean> {
  const stored = saved ?? DUMMY;
  const [salt, key] = stored.split(".").map((s) => Buffer.from(s, "base64"));
  return timingSafeEqual(await derive(password, salt), key) && stored !== DUMMY;
}

export function checkNewPassword(password: string, again: string) {
  if (password.length < 10) throw new UserError("Le mot de passe doit avoir au moins 10 caractères.");
  if (password.length > 200) throw new UserError("Ce mot de passe est trop long.");
  if (password !== again) throw new UserError("Les deux mots de passe sont différents.");
}

function secret(): string {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 32) throw new Error("AUTH_SECRET manquant (32 caractères au moins)");
  return s;
}
/** Une clé différente par usage. */
export const keyFor = (purpose: string) => createHmac("sha256", secret()).update(`cle:${purpose}`).digest();
export const sign = (text: string) => createHmac("sha256", secret()).update(text).digest("base64url");
export function sameText(a: string, b: string): boolean {
  return timingSafeEqual(Buffer.from(sha256(a)), Buffer.from(sha256(b)));
}

/** Lien de suivi d'un don : impossible à deviner, retrouvable par l'équipe. */
export const trackingPath = (ref: string) => `/don/suivi/${ref}.${sign(`don:${ref}`)}`;
export function readTracking(token: string): string | null {
  const [ref, mac = ""] = token.split("."); // ni le numéro ni la signature ne contiennent de caractère spécial
  return sameText(mac, sign(`don:${ref}`)) ? ref : null;
}

export async function clientIp(): Promise<string> {
  const h = await headers();
  return (h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0] ?? "local").trim();
}

/** Limite d'essais, comptée dans la base. */
export async function limit(action: string, who: string, max: number, minutes: number) {
  const row = await one<{ hits: number }>(
    `insert into rate_limits as r (key, hits, reset_at) values ($1, 1, now() + $2::int * interval '1 minute')
     on conflict (key) do update set hits = case when r.reset_at < now() then 1 else r.hits + 1 end,
       reset_at = case when r.reset_at < now() then excluded.reset_at else r.reset_at end returning hits`,
    [`${action}:${sha256(who).slice(0, 32)}`, minutes],
  );
  if (row?.hits === 1) await q("delete from rate_limits where reset_at < now() - interval '1 day'");
  if ((row?.hits ?? 0) > max) throw new UserError("Trop d'essais. Patientez quelques minutes, puis recommencez.");
}

export async function openSession(user: Pick<User, "id" | "role">) {
  const token = newToken();
  const hours = isStaff(user) ? HOURS.staff : HOURS.partner;
  await q("delete from sessions where expires_at < now()");
  await q("insert into sessions (token_hash, user_id, expires_at) values ($1, $2, now() + $3::int * interval '1 hour')", [sha256(token), user.id, hours]);
  await q("update users set last_login_at = now() where id = $1", [user.id]);
  const host = (await headers()).get("host") ?? "";
  (await cookies()).set(COOKIE, token, { httpOnly: true, sameSite: "lax", secure: !/^(localhost|127\.0\.0\.1)(:|$)/.test(host), path: "/", maxAge: hours * 3600 });
}
export async function closeSession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await q("delete from sessions where token_hash = $1", [sha256(token)]);
  jar.delete(COOKIE);
}
export const closeAllSessions = (userId: number, run: Q = q) => run("delete from sessions where user_id = $1", [userId]);

export const getUser = cache(async (): Promise<User | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token || !hasDb()) return null;
  return (await one<User>(
    "select u.id, u.email, u.name, u.role, u.can_verify, u.phone, u.country, u.city, u.approved_at is not null approved, u.email_verified_at is not null verified, u.totp_enabled_at is not null twofa, u.access from sessions s join users u on u.id = s.user_id where s.token_hash = $1 and s.expires_at > now() and u.active",
    [sha256(token)],
  )) ?? null;
});
export async function requireUser(): Promise<User> {
  const user = await getUser();
  if (!user) redirect("/connexion");
  return user;
}
/** Pour les pages : sans le droit demandé, la page n'existe pas. */
export async function requirePermission(permission: Permission): Promise<User> {
  const user = await requireUser();
  if (!can(user, permission)) notFound();
  return user;
}
