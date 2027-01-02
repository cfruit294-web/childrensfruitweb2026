"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { attempt, type State } from "@/lib/action";
import { clientIp, getUser, limit, newToken, sha256 } from "@/lib/auth";
import { q, tx } from "@/lib/db";
import { UserError } from "@/lib/errors";
import { reader } from "@/lib/form";
import { speak, to } from "@/lib/lang";
import { requestLang } from "@/lib/lang-server";
import * as attempts from "@/lib/attempts";
import * as learning from "@/lib/learning";
import { flushMail, mailReady, sendNow } from "@/lib/notify";
import type { User } from "@/lib/permissions";
import { SITE_URL } from "@/lib/site";

/** Chaque opération revérifie la session. Les droits sur la leçon sont revus dans learning.ts, puis par la base. */
const learner = (fn: (user: User) => Promise<State | string>): Promise<State> => attempt(async () => {
  const user = await getUser();
  if (!user) throw new UserError("Votre session a expiré. Reconnectez-vous.");
  const r = await fn(user);
  after(flushMail);
  revalidatePath("/[lang]/(site)/formations", "layout");
  revalidatePath("/[lang]/formations", "layout");
  revalidatePath("/[lang]/(site)/espace", "layout");
  return r;
});

export async function join(slug: string) {
  return learner(async (user) => {
    await limit("inscription-cours", String(user.id), 30, 60);
    await tx((run) => learning.enroll(run, user, String(slug)));
    const c = await learning.findCourse(String(slug), user.id), next = c?.enrollment && learning.nextStep(await learning.getOutline(c.version_id, c.enrollment));
    return { ok: "Inscription enregistrée.", go: next ? `/formations/${c!.slug}${next.path}` : "/espace/formations" };
  });
}
export async function readText(resource: number) {
  return learner(async (user) => { const r = await tx((run) => learning.finishText(run, user, Number(resource))); return r.course ? "Bravo, vous avez terminé la formation !" : r.lesson ? "Leçon terminée." : "C'est noté."; });
}
export async function endLesson(lesson: number) {
  return learner(async (user) => { const r = await tx((run) => learning.finishLesson(run, user, Number(lesson))); return r.course ? "Bravo, vous avez terminé la formation !" : "Leçon terminée."; });
}
export async function saveBirth(fd: FormData) {
  return learner(async (user) => { await tx((run) => learning.setBirth(run, user, learning.readBirth(reader(fd)))); return "Date enregistrée."; });
}
export async function requestConsent(fd: FormData) {
  return learner(async (user) => {
    if (!mailReady()) throw new UserError("L'envoi d'e-mails n'est pas encore activé. Contactez notre équipe.");
    await limit("accord-parental", String(user.id), 3, 24 * 60);
    const lang = await requestLang(), say = speak(lang), token = newToken(), c = await tx((run) => learning.askConsent(run, user, sha256(token), reader(fd), lang)), link = SITE_URL + to(lang, `/accord-parental/${token}`);
    const sent = await sendNow(c.email, say(`${user.name} demande votre accord`, `${user.name} asks for your consent`), say(`Bonjour,\n\n${user.name} souhaite suivre les formations en ligne de Children's Fruit. Avant 18 ans, l'accord d'un parent ou tuteur est obligatoire.\n\nLisez la demande et répondez ici : ${link}\n\nVous avez ${learning.CONSENT_DAYS} jours pour répondre. Gardez ce message : le même lien permet de retirer votre accord.\n\nSi vous ne connaissez pas cette personne, ignorez ce message.`, `Hello,\n\n${user.name} would like to take the online courses of Children's Fruit. Under 18, the consent of a parent or guardian is required.\n\nRead the request and answer here: ${link}\n\nYou have ${learning.CONSENT_DAYS} days to answer. Keep this message: the same link lets you withdraw your consent.\n\nIf you do not know this person, ignore this message.`), lang);
    if (!sent) {
      await q("update guardian_consents set withdrawn_at = now() where id = $1", [c.id]);
      throw new UserError("L'e-mail n'est pas parti. Vérifiez l'adresse, puis réessayez.");
    }
    return `Demande envoyée à ${c.email}.`;
  });
}
// ─── Questionnaires ───
export async function beginQuiz(quiz: number) {
  return learner(async (user) => { await limit("questionnaire", String(user.id), 60, 60); await tx((run) => attempts.startQuiz(run, user, Number(quiz))); return {}; });
}
/** Enregistre une réponse au passage, sans recharger la page. */
export async function keepAnswer(attemptId: number, position: number, value: unknown): Promise<State> {
  return attempt(async () => {
    const user = await getUser();
    if (!user) throw new UserError("Votre session a expiré. Reconnectez-vous.");
    await limit("reponse", String(user.id), 900, 10);
    await tx((run) => attempts.saveAnswer(run, user, Number(attemptId), Number(position), value));
    return {};
  });
}
export async function handIn(attemptId: number, fd: FormData) {
  return learner(async (user) => {
    const given = new Map<number, unknown>();
    // « p » liste les questions affichées : une question sans aucune case cochée est bien vide.
    for (const p of fd.getAll("p").map(Number)) { const all = fd.getAll(`q${p}`); given.set(p, fd.has(`m${p}`) ? all : all[0] ?? null); }
    await tx((run) => attempts.submitQuiz(run, user, Number(attemptId), given));
    return {};
  });
}
/** Pour le parent : pas de compte, seulement le lien reçu. */
export async function replyConsent(token: string, yes: boolean) {
  return attempt(async () => {
    await limit("accord-lien", await clientIp(), 20, 60);
    await tx((run) => learning.answerConsent(run, sha256(String(token)), yes === true));
    after(flushMail);
    return { ok: "Merci, votre réponse est enregistrée.", go: `/accord-parental/${encodeURIComponent(String(token))}` };
  });
}
