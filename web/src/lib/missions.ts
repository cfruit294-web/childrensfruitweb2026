import "server-only";
import { today } from "@/lib/accounting";
import { membersWith } from "@/lib/access";
import { audit } from "@/lib/audit";
import { one, q, type Q } from "@/lib/db";
import { UserError } from "@/lib/errors";
import type { reader } from "@/lib/form";
import { notifyMember, notifyStaff } from "@/lib/notify";
import type { User } from "@/lib/permissions";
import { formatDate } from "@/lib/site";
import type { CommitmentStatus, MissionStatus } from "@/lib/mission-labels";

type Form = ReturnType<typeof reader>;
export type Mission = { id: number; title: string; description: string; category: string; place: string; link: string; places: number; due_on: string; status: MissionStatus; taken: number };
export const MISSION_SQL = "select m.*, (select count(*)::int from commitments c where c.mission_id = m.id and c.status <> 'withdrawn') taken from missions m";
export type Commitment = { id: number; mission_id: number; user_id: number; promised_on: string; note: string; status: CommitmentStatus; report: string; feedback: string; submitted_at: Date | null; validated_at: Date | null; title: string; due_on: string; name: string; email: string; phone: string; known: boolean };
export const COMMITMENT_SQL = "select c.*, m.title, m.due_on, u.name, u.email, u.phone, u.approved_at is not null known from commitments c join missions m on m.id = c.mission_id join users u on u.id = c.user_id";
export const myCommitments = (user: number) => q<Commitment>(`${COMMITMENT_SQL} where c.user_id = $1 and c.status <> 'withdrawn' order by c.status = 'committed' desc, c.promised_on, c.id desc`, [user]);

const lockMission = async (run: Q, id: number) => {
  const m = await one<Omit<Mission, "taken">>("select * from missions where id = $1 for update", [id], run);
  if (!m) throw new UserError("Mission introuvable.");
  return m;
};
/** Toujours la mission d'abord, puis l'engagement : pas de blocage croisé, pas de place donnée deux fois. */
async function lockCommitment(run: Q, id: number, owner: number | null) {
  const found = await one<{ mission_id: number }>("select mission_id from commitments where id = $1 and ($2::bigint is null or user_id = $2)", [id, owner], run);
  if (!found) throw new UserError("Engagement introuvable.");
  const mission = await lockMission(run, found.mission_id);
  const c = (await one<Commitment>(`${COMMITMENT_SQL} where c.id = $1`, [id], run))!;
  return { mission, c };
}
function checkPromise(date: string, due: string) {
  if (date < today()) throw new UserError("Choisissez une date à partir d'aujourd'hui.");
  if (date > due) throw new UserError(`Cette mission doit être terminée avant le ${formatDate(due)}. Choisissez une date plus proche.`);
}

export async function commit(run: Q, user: User, missionId: number, f: Form) {
  const m = await lockMission(run, missionId);
  if (m.status !== "open" || m.due_on < today()) throw new UserError("Cette mission n'est plus ouverte.");
  const promised = f.date("promised_on", "Date promise", true);
  checkPromise(promised, m.due_on);
  if (await one("select 1 from commitments where mission_id = $1 and user_id = $2 and status <> 'withdrawn'", [missionId, user.id], run)) throw new UserError("Vous avez déjà pris cette mission.");
  const { n } = (await one<{ n: number }>("select count(*)::int n from commitments where mission_id = $1 and status <> 'withdrawn'", [missionId], run))!;
  if (n >= m.places) throw new UserError("Toutes les places de cette mission sont prises.");
  const row = await one<{ id: number }>("insert into commitments (mission_id, user_id, promised_on, note) values ($1, $2, $3::date, $4) returning id", [missionId, user.id, promised, f.text("note", "Message", { max: 500 })], run);
  await audit(run, user, "Mission acceptée", "commitment", row!.id, null, { mission: m.title, promised_on: promised });
  await notifyStaff(run, "missions.manage", { title: "Mission acceptée", body: `${user.name} s'engage : ${m.title}, avant le ${formatDate(promised)}.`, link: `/gestion/missions/${missionId}` });
}
export async function reschedule(run: Q, user: User, id: number, f: Form) {
  const { mission, c } = await lockCommitment(run, id, user.id);
  if (c.status !== "committed") throw new UserError("Cette mission n'est plus en cours.");
  const promised = f.date("promised_on", "Nouvelle date", true);
  checkPromise(promised, mission.due_on);
  await run("update commitments set promised_on = $2::date where id = $1", [id, promised]);
  await audit(run, user, "Date promise changée", "commitment", id, { promised_on: c.promised_on }, { promised_on: promised });
  await notifyStaff(run, "missions.manage", { title: "Date de mission changée", body: `${user.name}, ${mission.title} : nouvelle date, le ${formatDate(promised)}.`, link: `/gestion/missions/${mission.id}` });
}
export async function submitWork(run: Q, user: User, id: number, f: Form) {
  const { mission, c } = await lockCommitment(run, id, user.id);
  if (c.status !== "committed") throw new UserError("Vous avez déjà indiqué que cette mission est terminée.");
  await run("update commitments set status = 'submitted', submitted_at = now(), report = $2 where id = $1", [id, f.text("report", "Compte rendu", { max: 1500, required: true })]);
  await audit(run, user, "Mission déclarée terminée", "commitment", id, { status: c.status }, { status: "submitted" });
  await notifyStaff(run, "missions.manage", { title: "Mission à valider", body: `${user.name} a terminé : ${mission.title}.`, link: `/gestion/missions/${mission.id}` });
}
export async function withdraw(run: Q, user: User, id: number, reason: string, byStaff: boolean) {
  const { mission, c } = await lockCommitment(run, id, byStaff ? null : user.id);
  if (c.status === "validated" || c.status === "withdrawn" || (!byStaff && c.status !== "committed")) throw new UserError("Cet engagement ne peut plus être retiré.");
  await run("update commitments set status = 'withdrawn', feedback = $2 where id = $1", [id, reason]);
  await audit(run, user, byStaff ? "Engagement retiré par l'équipe" : "Engagement abandonné", "commitment", id, { status: c.status }, { status: "withdrawn", reason });
  if (byStaff) await notifyMember(run, { id: c.user_id, email: c.email }, (say) => ({ title: say("Votre engagement a été retiré", "Your commitment has been removed"), body: `${mission.title}${say(" : ", ": ")}${reason}`, link: "/espace/missions" }));
  else await notifyStaff(run, "missions.manage", { title: "Une personne ne peut plus faire sa mission", body: `${user.name}, ${mission.title} : ${reason}`, link: `/gestion/missions/${mission.id}` });
}
export async function review(run: Q, user: User, id: number, accepted: boolean, f: Form) {
  const { mission, c } = await lockCommitment(run, id, null);
  if (c.status !== "submitted") throw new UserError("Cette mission n'attend pas de validation.");
  const feedback = f.text("feedback", accepted ? "Message" : "Ce qu'il reste à faire", { max: 500, required: !accepted });
  if (accepted) await run("update commitments set status = 'validated', feedback = $2, validated_by = $3, validated_at = now() where id = $1", [id, feedback, user.id]);
  else await run("update commitments set status = 'committed', feedback = $2, submitted_at = null where id = $1", [id, feedback]);
  await audit(run, user, accepted ? "Mission validée" : "Mission à compléter", "commitment", id, { status: c.status }, { status: accepted ? "validated" : "committed", feedback });
  await notifyMember(run, { id: c.user_id, email: c.email }, (say) => ({ title: accepted ? say("Merci ! Votre mission est validée", "Thank you! Your mission is approved") : say("Votre mission est à compléter", "Your mission needs more work"), body: [mission.title, feedback].filter(Boolean).join(say(" : ", ": ")), link: `/espace/missions/${mission.id}` }));
}
export async function remind(run: Q, user: User, id: number) {
  const { mission, c } = await lockCommitment(run, id, null);
  if (c.status !== "committed") throw new UserError("Cette mission n'est plus en cours.");
  if (await one("select 1 from audit_logs where record_type = 'commitment' and record_id = $1 and action = 'Rappel envoyé' and created_at > now() - interval '12 hours'", [String(id)], run)) throw new UserError("Un rappel est déjà parti dans les 12 dernières heures.");
  await notifyMember(run, { id: c.user_id, email: c.email }, (say, l) => ({ title: say("Rappel de votre mission", "Reminder of your mission"), body: `${mission.title}, ${say("à terminer avant le", "to be finished by")} ${formatDate(c.promised_on, l)}.`, link: `/espace/missions/${mission.id}` }));
  await audit(run, user, "Rappel envoyé", "commitment", id);
}

export async function saveMission(run: Q, user: User, id: number | null, f: Form): Promise<number> {
  const due = f.date("due_on", "Date limite", true), places = Number(f.raw("places")), link = f.text("link", "Lien", { max: 300 });
  const m = { title: f.text("title", "Titre", { max: 120, required: true }), description: f.text("description", "Description", { max: 3000, required: true }), category: f.text("category", "Domaine", { max: 60 }), place: f.text("place", "Lieu", { max: 120 }) };
  if (!Number.isInteger(places) || places < 1 || places > 1000) throw new UserError("Nombre de personnes : écrivez un nombre entre 1 et 1000.");
  if (link && !/^(https:\/\/|\/(?!\/))\S+$/.test(link)) throw new UserError("Le lien doit commencer par https:// ou par / pour une page du site.");
  const before = id ? await lockMission(run, id) : null;
  if (due < today() && due !== before?.due_on) throw new UserError("La date limite est déjà passée.");
  if (!before) {
    const row = await one<{ id: number }>("insert into missions (title, description, category, place, link, places, due_on, created_by) values ($1,$2,$3,$4,$5,$6,$7::date,$8) returning id", [m.title, m.description, m.category, m.place, link, places, due, user.id], run);
    await audit(run, user, "Mission créée", "mission", row!.id, null, { ...m, places, due });
    return row!.id;
  }
  const now = (await one<{ n: number; last: string | null }>("select count(*)::int n, max(promised_on) filter (where status = 'committed') as last from commitments where mission_id = $1 and status <> 'withdrawn'", [id], run))!;
  if (places < now.n) throw new UserError(`${now.n} personne(s) ont déjà pris cette mission : gardez au moins ce nombre de places.`);
  if (now.last && due < now.last && due < before.due_on) throw new UserError(`Une personne a promis pour le ${formatDate(now.last)}. Gardez au moins cette date limite.`);
  await run("update missions set title=$2, description=$3, category=$4, place=$5, link=$6, places=$7, due_on=$8::date where id=$1", [id, m.title, m.description, m.category, m.place, link, places, due]);
  await audit(run, user, "Mission modifiée", "mission", id!, before, { ...m, link, places, due_on: due });
  return id!;
}
export async function setMissionStatus(run: Q, user: User, id: number, status: MissionStatus) {
  const m = await lockMission(run, id);
  if (m.status === status) throw new UserError("La mission est déjà dans cet état.");
  if (m.status === "cancelled") throw new UserError("Une mission annulée ne se rouvre pas : créez-en une nouvelle.");
  if (status === "open" && m.due_on < today()) throw new UserError("La date limite est passée : changez-la d'abord.");
  await run("update missions set status = $2::text, published_at = case when $2::text = 'open' then coalesce(published_at, now()) else published_at end where id = $1", [id, status]);
  await audit(run, user, { draft: "Mission remise en brouillon", open: "Mission publiée", closed: "Mission fermée", cancelled: "Mission annulée" }[status], "mission", id, { status: m.status }, { status });
  if (status === "open" && m.status === "draft") for (const u of await membersWith(run, "missions")) await notifyMember(run, u, (say, l) => ({ title: say("Nouvelle mission", "New mission"), body: `${m.title}, ${say("à faire avant le", "to be done by")} ${formatDate(m.due_on, l)}.`, link: `/espace/missions/${id}` }));
  if (status === "cancelled") {
    const people = await run<{ id: number; email: string }>("select u.id, u.email from commitments c join users u on u.id = c.user_id where c.mission_id = $1 and c.status in ('committed','submitted')", [id]);
    await run("update commitments set status = 'withdrawn', feedback = 'Mission annulée par l''équipe' where mission_id = $1 and status in ('committed','submitted')", [id]);
    for (const u of people) await notifyMember(run, u, (say) => ({ title: say("Mission annulée", "Mission cancelled"), body: `${m.title}. ${say("Merci de vous être proposé.", "Thank you for offering to help.")}`, link: "/espace/missions" }));
  }
}
