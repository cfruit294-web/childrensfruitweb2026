"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { accessOf } from "@/lib/access";
import { attempt, type State } from "@/lib/action";
import { getUser, limit } from "@/lib/auth";
import { tx, type Q } from "@/lib/db";
import { UserError } from "@/lib/errors";
import { reader } from "@/lib/form";
import { commit, reschedule, submitWork, withdraw } from "@/lib/missions";
import { flushMail } from "@/lib/notify";
import type { User } from "@/lib/permissions";

/** Chaque opération revérifie la session et l'accès aux missions. */
const member = (fn: (run: Q, user: User) => Promise<string>): Promise<State> => attempt(async () => {
  const user = await getUser();
  if (!user) throw new UserError("Votre session a expiré. Reconnectez-vous.");
  if (!(await accessOf(user)).missions) throw new UserError("Vous n'avez pas accès aux missions.");
  await limit("missions", String(user.id), 60, 60);
  const message = await tx((run) => fn(run, user));
  after(flushMail);
  revalidatePath("/[lang]/(site)/espace", "layout");
  return message;
});
export async function takeMission(id: number, fd: FormData) {
  return member(async (run, user) => { await commit(run, user, id, reader(fd)); return "Merci ! Votre engagement est enregistré."; });
}
export async function changeDate(id: number, fd: FormData) {
  return member(async (run, user) => { await reschedule(run, user, id, reader(fd)); return "Nouvelle date enregistrée."; });
}
export async function finishMission(id: number, fd: FormData) {
  return member(async (run, user) => { await submitWork(run, user, id, reader(fd)); return "Merci ! Notre équipe va valider votre mission."; });
}
export async function leaveMission(id: number, fd: FormData) {
  return member(async (run, user) => { await withdraw(run, user, id, reader(fd).text("reason", "Raison", { max: 500, required: true }), false); return "Votre place est libérée."; });
}
