import "server-only";
import { randomBytes, randomInt } from "node:crypto";
import { cookies, headers } from "next/headers";
import { after } from "next/server";
import { audit } from "@/lib/audit";
import { closeOtherSessions, cookieName, isLocal, limit, newToken, openSession, sameText, sha256, sign, TWOFA_SETUP } from "@/lib/auth";
import { one, q, tx, type Q } from "@/lib/db";
import { UserError } from "@/lib/errors";
import { speak, to } from "@/lib/lang";
import { requestLang } from "@/lib/lang-server";
import { flushMail, mailReady, notifyMember, notifyStaff, sendNow } from "@/lib/notify";
import { isStaff, type Role, type User } from "@/lib/permissions";
import { adminOpen } from "@/lib/place";
import { dropTicket, getTicket, seal, setTicket, unseal } from "@/lib/seal";
import { SITE_URL } from "@/lib/site";
import { base32, matchStep, newSecret } from "@/lib/totp";

export const home = (user: Pick<User, "role">) => (isStaff(user) ? "/gestion" : "/espace");
const TWOFA = "cf_2fa";
type Login = { id: number; role: Role; password_hash: string | null; totp_secret: string | null; totp_enabled_at: Date | null; totp_step: number; recovery: string[] };
const load = (id: number, run?: Q) => one<Login>(`select id, role, password_hash, totp_secret, totp_enabled_at, totp_step, recovery from users where id = $1 and active${run ? " for update" : ""}`, [id], run);
const mark = (u: Login) => sha256(`${u.password_hash ?? ""}|${u.totp_secret ?? ""}`).slice(0, 24);

/** Seule porte d'entrée : mot de passe ou lien. Avec la double authentification, il reste une étape. */
export async function enter(id: number, back = ""): Promise<string> {
  const u = await load(id);
  if (!u) throw new UserError("Ce compte n'est plus actif.");
  if (isStaff(u) && !adminOpen(await headers())) throw new UserError("Un compte de l'équipe ne s'ouvre pas depuis ce pays.");
  if (u.totp_enabled_at) { await setTicket(TWOFA, { id, mark: mark(u), back }, 10); return isStaff(u) ? "/gestion/connexion/verification" : "/connexion/verification"; }
  await openSession(u);
  await noteDevice(u);
  return back || (isStaff(u) ? TWOFA_SETUP : home(u));
}
/** Retour après connexion : seulement une page de la Web TV ou des formations, jamais un autre site. */
export const safeBack = (s: unknown) => (typeof s === "string" && /^\/(webtv\/[\w-]{1,200}|formations\/[a-z0-9-]{1,80}(\/(questionnaire\/)?\d{1,15})?)$/.test(s) ? s : "");
export const pendingLogin = () => getTicket<{ id: number; mark: string; back: string }>(TWOFA);
export async function secondStep(code: string): Promise<string> {
  const t = await pendingLogin(), u = t && (await load(t.id));
  if (!t || !u?.totp_enabled_at || mark(u) !== t.mark) throw new UserError("Cette étape a expiré. Reconnectez-vous.");
  await checkCode(u.id, code);
  await dropTicket(TWOFA);
  await openSession(u);
  await noteDevice(u);
  return t.back || home(u);
}
const DEVICE = "cf_appareil";
/** Équipe : prévient la personne quand son compte s'ouvre sur un appareil jamais vu. */
async function noteDevice(u: Pick<Login, "id" | "role">) {
  if (!isStaff(u)) return;
  const jar = await cookies(), name = await cookieName(DEVICE), token = jar.get(name)?.value ?? newToken();
  jar.set(name, token, { httpOnly: true, sameSite: "lax", secure: !(await isLocal()), path: "/", maxAge: 365 * 86400 });
  await tx(async (run) => {
    const added = await one("insert into devices (user_id, device_hash) values ($1, $2) on conflict do nothing returning user_id", [u.id, sha256(token)], run);
    if (!added || !(await one("select 1 from devices where user_id = $1 and device_hash <> $2", [u.id, sha256(token)], run))) return;
    const who = await one<{ id: number; name: string; email: string }>("select id, name, email from users where id = $1", [u.id], run);
    await audit(run, who!, "Connexion depuis un nouvel appareil", "user", u.id);
    await notifyMember(run, who!, (say) => ({ title: say("Connexion depuis un nouvel appareil", "Sign-in from a new device"), body: say("Si ce n'est pas vous, changez tout de suite votre mot de passe et prévenez l'administrateur.", "If this was not you, change your password right away and tell the administrator."), link: "/gestion/profil#securite" }));
  });
  after(flushMail);
}

const recoveryHash = (id: number, code: string) => sign(`secours:${id}:${code}`);
/** Code de l'application, ou code de secours. Chacun ne sert qu'une fois. */
export async function checkCode(id: number, raw: string) {
  await limit("double", String(id), 8, 15);
  const code = raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
  await tx(async (run) => {
    const u = await load(id, run), secret = u?.totp_secret && unseal<string>("totp", u.totp_secret);
    if (!u?.totp_enabled_at || !secret) throw new UserError("Double authentification indisponible. Contactez notre équipe.");
    const step = matchStep(secret, code, Number(u.totp_step)), hash = recoveryHash(id, code);
    if (step !== null) await run("update users set totp_step = $2 where id = $1", [id, step]);
    else if (u.recovery.includes(hash)) {
      await run("update users set recovery = array_remove(recovery, $2) where id = $1", [id, hash]);
      await audit(run, { id, name: "Titulaire du compte" }, "Code de secours utilisé", "user", id);
    } else throw new UserError("Code incorrect. Attendez le code suivant, puis réessayez.");
  });
}
export async function startTotp(id: number) {
  await tx(async (run) => {
    const u = await load(id, run);
    if (u?.totp_enabled_at) throw new UserError("La double authentification est déjà active.");
    await run("update users set totp_secret = $2 where id = $1", [id, seal("totp", newSecret())]);
  });
}
export async function totpSetup(id: number): Promise<string | null> {
  const u = await load(id);
  return u?.totp_secret && !u.totp_enabled_at ? unseal<string>("totp", u.totp_secret) : null;
}
export async function confirmTotp(user: User, raw: string): Promise<string[]> {
  await limit("double", String(user.id), 8, 15);
  const codes = Array.from({ length: 8 }, () => base32(randomBytes(10)).slice(0, 10));
  await tx(async (run) => {
    const u = await load(user.id, run), secret = u?.totp_secret && unseal<string>("totp", u.totp_secret);
    if (!u || u.totp_enabled_at || !secret) throw new UserError("Rechargez la page, puis recommencez.");
    const step = matchStep(secret, raw.replace(/\s/g, ""), 0);
    if (step === null) throw new UserError("Code incorrect. Vérifiez l'heure du téléphone, puis recopiez le code affiché.");
    await run("update users set totp_enabled_at = now(), totp_step = $2, recovery = $3::text[] where id = $1", [user.id, step, `{${codes.map((c) => recoveryHash(user.id, c)).join(",")}}`]);
    await closeOtherSessions(user.id, run); // une session ouverte sans code ne doit pas gagner les droits
    await audit(run, user, "Double authentification activée", "user", user.id);
    await notifyMember(run, user, (say) => ({ title: say("Double authentification activée", "Two-step verification turned on"), body: say("Si ce n'est pas vous, contactez vite notre équipe.", "If this was not you, contact our team right away.") }));
  });
  return codes.map((c) => `${c.slice(0, 5)}-${c.slice(5)}`);
}
export const CLEAR_TOTP = "totp_secret = null, totp_enabled_at = null, totp_step = 0, recovery = '{}'";

/** Code à 6 chiffres, valable 15 minutes et 5 essais. Le code n'est pas gardé : seulement son empreinte. */
export async function sendCode(user: { id: number; email: string }) {
  if (!mailReady()) throw new UserError("L'envoi d'e-mails n'est pas encore activé. Notre équipe confirmera votre adresse.");
  await limit("code-mail", String(user.id), 5, 60);
  await limit("code-adresse", user.email, 6, 60);
  const lang = await requestLang(), say = speak(lang), page = SITE_URL + to(lang, "/espace"), code = String(randomInt(1_000_000)).padStart(6, "0");
  await tx((run) => run("insert into email_codes (user_id, code_hash, expires_at) values ($1, $2, now() + interval '15 minutes') on conflict (user_id) do update set code_hash = excluded.code_hash, expires_at = excluded.expires_at, attempts = 0", [user.id, sign(`mail:${user.id}:${user.email}:${code}`)]));
  if (!(await sendNow(user.email, say(`${code} est votre code Children's Fruit`, `${code} is your Children's Fruit code`), say(`Votre code : ${code}\n\nIl est valable 15 minutes. Écrivez-le dans votre espace pour confirmer votre adresse e-mail :\n${page}\n\nSi vous n'avez pas créé de compte, ignorez ce message et ne donnez ce code à personne.`, `Your code: ${code}\n\nIt is valid for 15 minutes. Enter it in your account to confirm your e-mail address:\n${page}\n\nIf you did not create an account, ignore this message and do not give this code to anyone.`), lang))) {
    await q("delete from email_codes where user_id = $1", [user.id]); // personne ne l'a reçu : la page propose d'en demander un autre
    throw new UserError("L'e-mail n'est pas parti. Réessayez dans quelques minutes.");
  }
}
/** Un code est bien parti et peut encore servir. */
export const codeSent = async (id: number) => Boolean(await one("select 1 from email_codes where user_id = $1 and expires_at > now() and attempts < 5", [id]));
export async function confirmEmail(user: User, raw: string) {
  await limit("code-essai", String(user.id), 20, 60);
  const code = raw.replace(/\s/g, "");
  // L'essai est compté même si le code est faux : la transaction se termine toujours.
  const good = await tx(async (run) => {
    const row = await one<{ code_hash: string }>("update email_codes set attempts = attempts + 1 where user_id = $1 and expires_at > now() and attempts < 5 returning code_hash", [user.id], run);
    if (!row) return null;
    if (!sameText(row.code_hash, sign(`mail:${user.id}:${user.email}:${code}`))) return false;
    await verified(run, user.id);
    return true;
  });
  if (good === null) throw new UserError("Ce code n'est plus valable. Demandez-en un nouveau.");
  if (!good) throw new UserError("Code incorrect. Vérifiez le dernier e-mail reçu.");
}
/** L'équipe n'est prévenue qu'une fois l'adresse confirmée. */
export async function verified(run: Q, id: number) {
  const u = await one<{ name: string; email: string; role: Role; approved: boolean }>("update users set email_verified_at = now() where id = $1 and email_verified_at is null returning name, email, role, approved_at is not null approved", [id], run);
  if (!u) return;
  await run("delete from email_codes where user_id = $1", [id]);
  await audit(run, { id, name: u.name }, "Adresse e-mail confirmée", "user", id);
  if (!u.approved && !isStaff(u) && u.role !== "student") await announce(run, u);
}
export const announce = (run: Q, u: { name: string; email: string; role: Role }) =>
  notifyStaff(run, "users.manage", u.role === "student" ? { title: "Adresse d'un étudiant à confirmer", body: `${u.name}, ${u.email}`, link: "/gestion/acces?etat=etudiants" } : { title: "Nouveau compte à valider", body: `${u.name} (${u.role === "volunteer" ? "bénévole" : "partenaire"}), ${u.email}`, link: "/gestion/acces" });
