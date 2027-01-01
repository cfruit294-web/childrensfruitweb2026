import "server-only";
import { createHash, createHmac, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { hasDb, one, q, type Q } from "@/lib/db";
import { UserError } from "@/lib/errors";
import { weakPassword } from "@/lib/password-rules";
import { to } from "@/lib/lang";
import { getLang, inAdmin } from "@/lib/lang-server";
import { adminOpen, visitorIp } from "@/lib/place";
import { can, FUNCTIONS_SQL, isStaff, needsTwofa, STAFF_SQL, type Permission, type User } from "@/lib/permissions";

/** En ligne, le préfixe __Host- interdit à un autre site ou sous-domaine de poser ce cookie à notre place. */
export const isLocal = async () => /^(localhost|127\.0\.0\.1)(:|$)/.test((await headers()).get("host") ?? "");
export const cookieName = async (name: string) => ((await isLocal()) ? name : `__Host-${name}`);
const COOKIE = "cf_session";
const HOURS = { staff: 12, partner: 24 * 7 };
/** Équipe : déconnexion après ce temps sans activité, pour un ordinateur laissé ouvert. */
const IDLE = 60;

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

/** `about` : adresse et nom, trop faciles à deviner. */
export function checkNewPassword(password: string, again: string, about: string[] = []) {
  if (password.length < 10) throw new UserError("Le mot de passe doit avoir au moins 10 caractères.");
  if (password.length > 200) throw new UserError("Ce mot de passe est trop long.");
  if (weakPassword(password, about)) throw new UserError("Ce mot de passe est trop facile à deviner. Essayez plutôt trois ou quatre mots sans rapport entre eux.");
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
  return visitorIp(await headers());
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
  (await cookies()).set(await cookieName(COOKIE), token, { httpOnly: true, sameSite: "lax", secure: !(await isLocal()), path: "/", maxAge: hours * 3600 });
}
export async function closeSession() {
  const jar = await cookies();
  const name = await cookieName(COOKIE), token = jar.get(name)?.value;
  if (token) await q("delete from sessions where token_hash = $1", [sha256(token)]);
  jar.set(name, "", { httpOnly: true, sameSite: "lax", secure: !(await isLocal()), path: "/", maxAge: 0 });
}
/** Garde la session en cours et ferme les autres. */
export async function closeOtherSessions(userId: number, run: Q) {
  const token = (await cookies()).get(await cookieName(COOKIE))?.value ?? "";
  await run("delete from sessions where user_id = $1 and token_hash <> $2", [userId, sha256(token)]);
}
export const closeAllSessions = (userId: number, run: Q = q) => run("delete from sessions where user_id = $1", [userId]);

export const getUser = cache(async (): Promise<User | null> => {
  const token = (await cookies()).get(await cookieName(COOKIE))?.value;
  if (!token || !hasDb()) return null;
  const row = await one<User & { stale: boolean }>(
    `select u.id, u.email, u.name, u.role, ${FUNCTIONS_SQL}, u.can_verify, u.phone, u.country, u.city, u.approved_at is not null approved, u.email_verified_at is not null verified, u.totp_enabled_at is not null twofa, u.access, u.lang, s.seen_at < now() - interval '2 minutes' stale from sessions s join users u on u.id = s.user_id where s.token_hash = $1 and s.expires_at > now() and u.active and (u.role not in ${STAFF_SQL} or s.seen_at > now() - $2::int * interval '1 minute')`,
    [sha256(token), IDLE],
  );
  if (!row || (isStaff(row) && !adminOpen(await headers()))) return null; // une session d'équipe volée ne sert à rien depuis un autre pays
  const { stale, ...user } = row;
  if (stale) await q("update sessions set seen_at = now() where token_hash = $1", [sha256(token)]);
  return user;
});
/** Première connexion de l'équipe : activer la double authentification avant d'entrer. */
export const TWOFA_SETUP = "/gestion/connexion/securite";
export async function requireUser(): Promise<User> {
  const user = await getUser();
  if (!user) redirect((await inAdmin()) ? "/gestion/connexion" : to(await getLang(), "/connexion"));
  if (needsTwofa(user) && (await inAdmin())) redirect(TWOFA_SETUP);
  return user;
}
/** Pour les pages : sans le droit demandé, la page n'existe pas. */
export async function requirePermission(permission: Permission): Promise<User> {
  const user = await requireUser();
  if (!can(user, permission)) notFound();
  return user;
}
