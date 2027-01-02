"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { attempt, type State } from "@/lib/action";
import { audit } from "@/lib/audit";
import { checkNewPassword, checkPassword, clientIp, closeAllSessions, closeOtherSessions, closeSession, getUser, hashPassword, limit, newToken, openSession, sameText, sha256, TWOFA_SETUP } from "@/lib/auth";
import { one, tx, type Q } from "@/lib/db";
import { UserError } from "@/lib/errors";
import { reader } from "@/lib/form";
import { announce, CLEAR_TOTP, codeSent, confirmEmail, confirmTotp, enter, safeBack, secondStep, sendCode, startTotp, checkCode, verified } from "@/lib/login";
import { readBirth } from "@/lib/learning";
import { speak } from "@/lib/lang";
import { requestLang } from "@/lib/lang-server";
import { flushMail, mailOnly, mailReady, notifyMember } from "@/lib/notify";
import { isStaff, type Role, type User } from "@/lib/permissions";

/** Vérifie l'adresse et le mot de passe, avec les mêmes limites sur les deux pages de connexion. */
async function identify(fd: FormData) {
  const email = reader(fd).email(), ip = await clientIp();
  await limit("connexion-ip", ip, 30, 15);
  await limit("connexion", `${email}|${ip}`, 8, 15);
  await limit("connexion-compte", email, 60, 15); // large : un inconnu ne doit pas pouvoir bloquer quelqu'un
  const user = await one<User & { password_hash: string | null; active: boolean; email_verified_at: Date | null }>("select * from users where email = $1", [email]);
  const ok = await checkPassword(String(fd.get("password") ?? "").slice(0, 200), user?.password_hash);
  if (!ok || !user?.active) throw new UserError("Adresse e-mail ou mot de passe incorrect.");
  return user;
}
export async function login(fd: FormData): Promise<State> {
  return attempt(async () => {
    const user = await identify(fd), go = await enter(user.id, safeBack(fd.get("retour")));
    if (!user.email_verified_at && !isStaff(user) && !(await codeSent(user.id))) await firstCode(user); // adresse jamais confirmée : un nouveau code part tout seul
    return { ok: "Bienvenue.", go };
  });
}
/** Porte de l'administration : un membre ou un étudiant n'y ouvre aucune session. */
export async function loginAdmin(fd: FormData): Promise<State> {
  return attempt(async () => {
    const user = await identify(fd);
    if (!isStaff(user)) throw new UserError("Ce compte n'a pas accès à l'administration. Connectez-vous depuis le site.");
    return { ok: "Bienvenue.", go: await enter(user.id) };
  });
}
export async function loginCode(fd: FormData): Promise<State> {
  return attempt(async () => ({ ok: "Bienvenue.", go: await secondStep(reader(fd).text("code", "Code", { max: 20, required: true })) }));
}
/** admin : la personne quitte la gestion et retrouve sa page de connexion. */
export async function logout(admin?: unknown) {
  await closeSession();
  return { ok: "À bientôt.", go: admin === true ? "/gestion/connexion" : "/connexion" } satisfies State;
}

export async function register(fd: FormData): Promise<State> {
  return attempt(async () => {
    const f = reader(fd), email = f.email(), name = f.text("name", "Nom complet", { max: 120, required: true }), password = String(fd.get("password") ?? "");
    const kind = f.pick("kind", "Type de compte", ["volunteer", "partner", "student"] as const), student = kind === "student", birth = student ? readBirth(f) : null;
    await limit("inscription", await clientIp(), 30, 60); // large : un groupe s'inscrit souvent par le même Wi-Fi
    checkNewPassword(password, String(fd.get("again") ?? ""), [email, name]);
    const hash = await hashPassword(password), lang = await requestLang();
    const user = await tx(async (run) => {
      const row = await one<{ id: number; role: Role }>("insert into users (email, name, password_hash, phone, country, city, role, about, birth_date, lang) values ($1, $2, $3, $4, $5, $6, $7, $8, $9::date, $10) on conflict (email) do nothing returning id, role", [email, name, hash, f.text("phone", "Téléphone", { max: 30, required: !student }), f.text("country", "Pays", { max: 80 }), f.text("city", "Ville", { max: 80 }), kind, f.text("about", "Présentation", { max: 600 }), birth, lang], run);
      if (!row) throw new UserError("Ce compte n'a pas pu être créé. Si vous en avez déjà un, connectez-vous.");
      await audit(run, { id: row.id, name }, { volunteer: "Compte bénévole créé", partner: "Compte partenaire créé", student: "Compte étudiant créé" }[kind], "user", row.id);
      if (!mailReady()) await announce(run, { name, email, role: kind }); // sinon, après la confirmation de l'adresse
      return row;
    });
    after(flushMail);
    await openSession(user);
    await firstCode({ id: user.id, email });
    return { ok: "Bienvenue.", go: safeBack(fd.get("retour")) || "/espace" };
  });
}
/** Le compte existe déjà : un e-mail en panne ne bloque pas l'entrée. La page le dit et propose de redemander le code. */
const firstCode = async (u: { id: number; email: string }) => { if (mailReady()) await sendCode(u).catch(() => undefined); };


const signedIn = async () => {
  const user = await getUser();
  if (!user) throw new UserError("Votre session a expiré. Reconnectez-vous.");
  return user;
};
export async function resendCode(): Promise<State> {
  return attempt(async () => {
    const user = await signedIn();
    if (user.verified) throw new UserError("Votre adresse est déjà confirmée.");
    await sendCode(user);
    revalidatePath("/[lang]", "layout"); // la page montre alors la case du code
    return `Un nouveau code est parti à ${user.email}. Regardez aussi dans les indésirables.`;
  });
}
/** Adresse mal écrite ou boîte inaccessible : possible seulement tant qu'aucune adresse n'est confirmée. */
export async function changeEmail(fd: FormData): Promise<State> {
  return attempt(async () => {
    const user = await signedIn(), email = reader(fd).email();
    if (user.verified || isStaff(user)) throw new UserError("Votre adresse est déjà confirmée.");
    if (email === user.email) throw new UserError("C'est déjà l'adresse de votre compte. Demandez un nouveau code.");
    await limit("changer-adresse", String(user.id), 5, 60);
    await tx(async (run) => {
      if (await one("select 1 from users where email = $1", [email], run)) throw new UserError("Cette adresse ne peut pas être utilisée. Si vous avez déjà un compte, connectez-vous.");
      if (!(await one("update users set email = $2 where id = $1 and email_verified_at is null returning id", [user.id, email], run))) throw new UserError("Votre adresse est déjà confirmée.");
      await run("delete from email_codes where user_id = $1", [user.id]);
      await dropResets(run, user.id); // un lien parti à l'ancienne adresse ne doit plus ouvrir ce compte
      await closeOtherSessions(user.id, run);
      await audit(run, user, "Adresse e-mail corrigée avant confirmation", "user", user.id);
    });
    revalidatePath("/[lang]", "layout");
    await sendCode({ id: user.id, email });
    return `Adresse changée. Un nouveau code est parti à ${email}. Regardez aussi dans les indésirables.`;
  });
}
export async function verifyEmail(fd: FormData): Promise<State> {
  return attempt(async () => {
    const user = await signedIn();
    if (!user.verified) await confirmEmail(user, reader(fd).text("code", "Code", { max: 20, required: true }));
    after(flushMail);
    return { ok: "Adresse confirmée.", go: safeBack(fd.get("retour")) || "/espace" };
  });
}

export async function beginTwofa(fd: FormData): Promise<State> {
  return attempt(async () => {
    const user = await signedIn();
    await checkOwner(user, fd);
    await startTotp(user.id);
    return { ok: "Continuez.", go: isStaff(user) ? TWOFA_SETUP : "/espace/profil?etape=1#securite" };
  });
}
export async function confirmTwofa(fd: FormData): Promise<State> {
  return attempt(async () => {
    const user = await signedIn(), codes = await confirmTotp(user, reader(fd).text("code", "Code", { max: 10, required: true }));
    after(flushMail);
    return `La double authentification est active. Notez ces codes de secours et gardez-les en lieu sûr : ils ne seront plus affichés. Chacun sert une fois, si vous perdez votre téléphone : ${codes.join("  ")}`;
  });
}
export async function stopTwofa(fd: FormData): Promise<State> {
  return attempt(async () => {
    const user = await signedIn();
    if (!user.twofa) throw new UserError("La double authentification n'est pas active.");
    await checkCode(user.id, reader(fd).text("code", "Code", { max: 20, required: true }));
    await tx(async (run) => {
      await run(`update users set ${CLEAR_TOTP} where id = $1`, [user.id]);
      await audit(run, user, "Double authentification désactivée", "user", user.id);
      await notifyMember(run, user, (say) => ({ title: say("Double authentification désactivée", "Two-step verification turned off"), body: say("Si ce n'est pas vous, contactez vite notre équipe.", "If this was not you, contact our team right away.") }));
    });
    after(flushMail);
    return { ok: "Désactivée.", go: isStaff(user) ? TWOFA_SETUP : "/espace/profil?etape=0#securite" };
  });
}
/** Demande le mot de passe actuel, si le compte en a un. */
async function checkOwner(user: User, fd: FormData) {
  await limit("mot-de-passe", String(user.id), 8, 15);
  const row = await one<{ password_hash: string | null }>("select password_hash from users where id = $1", [user.id]);
  if (row?.password_hash && !(await checkPassword(String(fd.get("current") ?? "").slice(0, 200), row.password_hash))) throw new UserError("Le mot de passe actuel est incorrect.");
}

/** Réponse identique que le compte existe ou non. */
export async function forgot(fd: FormData): Promise<State> {
  return attempt(async () => {
    const email = reader(fd).email();
    await limit("oubli", await clientIp(), 5, 60);
    await limit("oubli", email, 3, 60);
    if (!mailReady()) throw new UserError("L'envoi d'e-mails n'est pas encore activé. Contactez notre équipe : elle vous donnera un lien pour choisir un nouveau mot de passe.");
    const user = await one<{ id: number; name: string }>("select id, name from users where email = $1 and active", [email]);
    if (user) {
      const token = newToken(), lang = await requestLang(), say = speak(lang);
      await tx(async (run) => {
        await run("insert into invites (token_hash, kind, email, user_id, expires_at) values ($1, 'reset', $2, $3, now() + interval '1 hour')", [sha256(token), email, user.id]);
        await mailOnly(run, email, { title: say("Choisir un nouveau mot de passe", "Choose a new password"), body: say("Ce lien est valable une heure. Si vous n'avez rien demandé, ignorez ce message.", "This link is valid for one hour. If you did not ask for it, ignore this message."), link: `/invitation/${token}` }, lang);
      });
      after(flushMail);
    }
    return "Si un compte existe avec cette adresse, un e-mail vient de lui être envoyé.";
  });
}

export type Invite = { created_by: number | null; kind: "invite" | "reset"; email: string; name: string; role: Role; can_verify: boolean; donor_id: number | null; user_id: number | null };

export async function acceptInvite(token: string, fd: FormData): Promise<State> {
  return attempt(async () => {
    await limit("invitation", await clientIp(), 20, 60);
    const f = reader(fd), password = String(fd.get("password") ?? "");
    checkNewPassword(password, String(fd.get("again") ?? ""), [String(fd.get("name") ?? "")]);
    const hash = await hashPassword(password);
    const user = await tx(async (run) => {
      const i = await one<Invite>("update invites set used_at = now() where token_hash = $1 and used_at is null and expires_at > now() returning *", [sha256(token)], run);
      if (!i) throw new UserError("Ce lien n'est plus valable. Demandez-en un nouveau à notre équipe.");
      if (i.kind === "reset") {
        const row = await one<{ id: number; role: Role; name: string }>("update users set password_hash = $2 where id = $1 and active returning id, role, name", [i.user_id, hash], run);
        if (!row) throw new UserError("Ce compte n'est plus actif.");
        await closeAllSessions(row.id, run);
        await dropResets(run, row.id);
        if (!i.created_by) await verified(run, row.id); // lien reçu à cette adresse : elle est donc confirmée
        await audit(run, row, "Mot de passe changé", "user", row.id);
        return row;
      }
      const name = f.text("name", "Nom complet", { max: 120, required: true });
      const row = await one<{ id: number; role: Role }>("insert into users (email, name, password_hash, role, can_verify, approved_at, email_verified_at) values ($1, $2, $3, $4, $5, now(), now()) on conflict (email) do nothing returning id, role", [i.email, name, hash, i.role, i.can_verify], run);
      if (!row) throw new UserError("Un compte existe déjà avec cette adresse. Connectez-vous, puis rouvrez ce lien.");
      await linkDonor(run, i.donor_id, row.id);
      await audit(run, { id: row.id, name }, "Invitation acceptée", "user", row.id, null, { role: i.role });
      return row;
    });
    return { ok: "Bienvenue.", go: await enter(user.id) };
  });
}
/** Un changement de mot de passe annule les autres liens encore valables. */
const dropResets = (run: Q, user: number) => run("update invites set used_at = now() where user_id = $1 and kind = 'reset' and used_at is null", [user]);
async function linkDonor(run: Q, donor: number | null, user: number) {
  if (!donor) return;
  await run("update donations set user_id = $2 where donor_id = $1 and user_id is null", [donor, user]);
  await run("update notifications n set user_id = $2 from donations d where n.donation_id = d.id and n.for_donor and n.user_id is null and d.donor_id = $1", [donor, user]);
}

/** Donateur invité qui possède déjà un compte. */
export async function linkInvite(token: string): Promise<State> {
  return attempt(async () => {
    const user = await getUser();
    if (!user) throw new UserError("Connectez-vous d'abord.");
    await tx(async (run) => {
      const i = await one<Invite>("update invites set used_at = now() where token_hash = $1 and used_at is null and expires_at > now() and kind = 'invite' and donor_id is not null and email = $2 returning *", [sha256(token), user.email], run);
      if (!i) throw new UserError("Ce lien n'est pas destiné à ce compte, ou n'est plus valable.");
      await linkDonor(run, i.donor_id, user.id);
      await audit(run, user, "Dons rattachés au compte", "user", user.id, null, { donor: i.donor_id });
    });
    return { ok: "Merci.", go: "/espace/dons" };
  });
}

/** Premier super administrateur : exige SETUP_TOKEN, et ne fonctionne qu'une fois. */
export async function install(fd: FormData): Promise<State> {
  return attempt(async () => {
    const f = reader(fd), email = f.email(), password = String(fd.get("password") ?? ""), name = f.text("name", "Nom complet", { max: 120, required: true });
    await limit("installation", await clientIp(), 10, 60);
    const expected = process.env.SETUP_TOKEN ?? "";
    if (expected.length < 16 || !sameText(f.raw("code"), expected)) throw new UserError("Code d'installation incorrect.");
    checkNewPassword(password, String(fd.get("again") ?? ""), [email, name]);
    const hash = await hashPassword(password);
    const user = await tx(async (run) => {
      await run("select pg_advisory_xact_lock(20260002)::text");
      if (await one("select 1 from users where role = 'super_admin'", [], run)) throw new UserError("Un super administrateur existe déjà. Connectez-vous.");
      const row = await one<{ id: number }>("insert into users (email, name, password_hash, role, approved_at, email_verified_at) values ($1, $2, $3, 'super_admin', now(), now()) on conflict (email) do nothing returning id", [email, name, hash], run);
      if (!row) throw new UserError("Cette adresse a déjà un compte. Utilisez une autre adresse.");
      await audit(run, { id: row.id, name }, "Premier super administrateur créé", "user", row.id);
      return { id: row.id, role: "super_admin" as const };
    });
    await openSession(user);
    return { ok: "Bienvenue.", go: "/gestion" };
  });
}

export async function changePassword(fd: FormData): Promise<State> {
  return attempt(async () => {
    const user = await getUser();
    if (!user) throw new UserError("Votre session a expiré. Reconnectez-vous.");
    if (!(await one("select 1 from users where id = $1 and password_hash is not null", [user.id]))) throw new UserError("Ce compte n'a pas de mot de passe. Créez-en un avec « Mot de passe oublié ».");
    await checkOwner(user, fd);
    const password = String(fd.get("password") ?? "");
    checkNewPassword(password, String(fd.get("again") ?? ""), [user.email, user.name]);
    const hash = await hashPassword(password);
    await tx(async (run) => {
      await run("update users set password_hash = $2 where id = $1", [user.id, hash]);
      await closeAllSessions(user.id, run);
      await dropResets(run, user.id);
      await audit(run, user, "Mot de passe changé", "user", user.id);
    });
    await openSession(user);
    return "Mot de passe changé. Vos autres appareils sont déconnectés.";
  });
}
export async function saveProfile(fd: FormData): Promise<State> {
  return attempt(async () => {
    const user = await getUser();
    if (!user) throw new UserError("Votre session a expiré. Reconnectez-vous.");
    const f = reader(fd);
    const next = { name: f.text("name", "Nom complet", { max: 120, required: true }), phone: f.text("phone", "Téléphone", { max: 30 }), country: f.text("country", "Pays", { max: 80 }), city: f.text("city", "Ville", { max: 80 }) };
    await tx(async (run) => {
      await run("update users set name = $2, phone = $3, country = $4, city = $5 where id = $1", [user.id, next.name, next.phone, next.country, next.city]);
      await audit(run, user, "Profil modifié", "user", user.id, { name: user.name, phone: user.phone, country: user.country, city: user.city }, next);
    });
    return "Vos informations sont enregistrées.";
  });
}
export async function markRead(): Promise<State> {
  return attempt(async () => {
    const user = await getUser();
    if (user) await tx((run) => run("update notifications set read_at = now() where user_id = $1 and read_at is null", [user.id]));
    return { ok: "Messages lus.", go: user && isStaff(user) ? "/gestion/notifications" : "/espace" };
  });
}
