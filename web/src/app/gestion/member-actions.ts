"use server";

import { after } from "next/server";
import { ACCESS_KEYS, MEMBER_ROLES, type AccessMap, type AccessSetting, type MemberRole } from "@/lib/access-rules";
import { staff } from "@/lib/action";
import { propose } from "@/lib/approvals";
import { audit } from "@/lib/audit";
import { closeAllSessions } from "@/lib/auth";
import { one, tx } from "@/lib/db";
import { UserError } from "@/lib/errors";
import { readUpload, saveFile } from "@/lib/files";
import { reader } from "@/lib/form";
import { REPORT_KINDS, snapshot, type MemberReportKind } from "@/lib/member-reports";
import { MISSION_STATUSES, type MissionStatus } from "@/lib/mission-labels";
import { remind, review, saveMission, setMissionStatus, withdraw } from "@/lib/missions";
import { flushMail, notifyMember } from "@/lib/notify";
import { getSetting, saveSetting } from "@/lib/settings";

const ROLES = Object.keys(MEMBER_ROLES) as MemberRole[];

export async function saveAccess(fd: FormData) {
  return staff("users.manage", (user) => tx(async (run) => {
    const f = reader(fd), before = await getSetting("access", run);
    const next = Object.fromEntries(([...ROLES, "pending"] as const).map((r) => [r, Object.fromEntries(ACCESS_KEYS.map((k) => [k, f.checked(`${r}_${k}`)])) as AccessMap])) as AccessSetting;
    await saveSetting(run, "access", next);
    await audit(run, user, "Accès des groupes modifiés", "setting", "access", before, next);
    return "Accès enregistrés. Ils s'appliquent tout de suite.";
  }));
}
export async function saveMember(id: number, fd: FormData) {
  return staff("users.manage", async (user) => {
    const f = reader(fd), role = f.pick("role", "Groupe", ROLES), approved = f.checked("approved"), active = f.checked("active"), confirmed = f.checked("verified");
    const access = Object.fromEntries(ACCESS_KEYS.flatMap((k) => { const v = f.pick(k, "Accès", ["group", "yes", "no"] as const); return v === "group" ? [] : [[k, v === "yes"]]; }));
    await tx(async (run) => {
      const before = await one<{ role: string; email: string; approved: boolean; active: boolean; access: object }>("select role, email, approved_at is not null approved, active, access from users where id = $1 and role in ('partner','volunteer') for update", [id], run);
      if (!before) throw new UserError("Ce membre est introuvable, ou fait partie de l'équipe.");
      await run("update users set role = $2, active = $3, access = $4::jsonb, approved_at = case when $5::boolean then coalesce(approved_at, now()) end, approved_by = case when $5::boolean then coalesce(approved_by, $6::bigint) end where id = $1", [id, role, active, JSON.stringify(access), approved, user.id]);
      if (confirmed) await run("update users set email_verified_at = coalesce(email_verified_at, now()) where id = $1", [id]);
      if (!active) await closeAllSessions(id, run);
      await audit(run, user, "Accès d'un membre modifiés", "user", id, { role: before.role, approved: before.approved, active: before.active, access: before.access }, { role, approved, active, access, ...(confirmed && { email: "confirmé par l'équipe" }) });
      if (approved && active && !before.approved) await notifyMember(run, { id, email: before.email }, (say) => ({ title: say("Votre compte est validé", "Your account is approved"), body: say("Bienvenue ! Ouvrez votre espace.", "Welcome! Open your account."), link: "/espace" }));
    });
    after(flushMail);
    return "Membre enregistré.";
  });
}

/** Un étudiant n'est pas validé par l'équipe : elle confirme son adresse si l'envoi d'e-mails est en panne, ou ferme le compte. */
export async function saveStudent(id: number, fd: FormData) {
  return staff("users.manage", (user) => tx(async (run) => {
    const f = reader(fd), active = f.checked("active"), confirmed = f.checked("verified");
    const before = await one<{ active: boolean; verified: boolean }>("select active, email_verified_at is not null verified from users where id = $1 and role = 'student' for update", [id], run);
    if (!before) throw new UserError("Cet étudiant est introuvable.");
    await run("update users set active = $2, email_verified_at = case when $3::boolean then coalesce(email_verified_at, now()) else email_verified_at end where id = $1", [id, active, confirmed]);
    if (!active) await closeAllSessions(id, run);
    await audit(run, user, "Compte étudiant modifié", "user", id, { ...before }, { active, verified: before.verified || confirmed });
    return "Étudiant enregistré.";
  }));
}

export async function editMission(id: number | null, fd: FormData) {
  return staff("missions.manage", async (user) => {
    const saved = await tx((run) => saveMission(run, user, id, reader(fd)));
    return id ? "Mission enregistrée." : { ok: "Brouillon créé.", go: `/gestion/missions/${saved}` };
  });
}
export async function changeMissionStatus(id: number, status: MissionStatus) {
  return staff("missions.manage", async (user) => {
    if (!Object.hasOwn(MISSION_STATUSES, status)) throw new UserError("État inconnu.");
    await tx((run) => setMissionStatus(run, user, id, status));
    after(flushMail);
    return status === "open" ? "Mission publiée. Les membres sont prévenus dans leur espace." : "Mission mise à jour.";
  });
}
export async function reviewMission(id: number, accepted: boolean, fd: FormData) {
  return staff("missions.manage", async (user) => { await tx((run) => review(run, user, id, accepted === true, reader(fd))); after(flushMail); return accepted ? "Mission validée." : "Retour envoyé."; });
}
export async function remindMember(id: number) {
  return staff("missions.manage", async (user) => { await tx((run) => remind(run, user, id)); after(flushMail); return "Rappel envoyé dans son espace."; });
}
export async function removeCommitment(id: number, fd: FormData) {
  return staff("missions.manage", async (user) => { await tx((run) => withdraw(run, user, id, reader(fd).text("reason", "Raison", { max: 500, required: true }), true)); after(flushMail); return "Engagement retiré."; });
}

export async function prepareReport(fd: FormData) {
  return staff("reports.publish", async (user) => {
    const f = reader(fd), kind = f.pick("kind", "Type", Object.keys(REPORT_KINDS) as MemberReportKind[]), from = f.date("date_from", "Début"), to = f.date("date_to", "Fin");
    if (to < from) throw new UserError("La date de fin doit suivre la date de début.");
    const title = f.text("title", "Titre", { max: 150, required: true }), message = f.text("message", "Message", { max: 5000 });
    const file = await readUpload(fd.get("file")), data = await snapshot(kind, from, to);
    const id = await tx(async (run) => {
      const fileId = file ? await saveFile(run, "report", file) : null;
      const row = await one<{ id: number }>("insert into published_reports (kind, title, date_from, date_to, message, data, file_id, created_by) values ($1,$2,$3::date,$4::date,$5,$6::jsonb,$7::uuid,$8) returning id", [kind, title, from, to, message, JSON.stringify(data), fileId, user.id], run);
      await audit(run, user, "Rapport préparé", "member_report", row!.id, null, { kind, title, from, to });
      return row!.id;
    });
    return { ok: "Rapport préparé.", go: `/espace/rapports/${id}` };
  });
}
/** Publier demande trois signatures. Retirer est immédiat. */
export async function setReport(id: number, publish: boolean) {
  return staff("reports.publish", async (user) => {
    const r = await tx(async (run) => {
      if (publish) return propose(run, user, "report", [id]);
      if (user.role === "accountant") throw new UserError("Le retrait revient au responsable comptable ou au super administrateur.");
      if (!(await one("update published_reports set status = 'withdrawn', published_by = $2 where id = $1 and status = 'published' returning id", [id, user.id], run))) throw new UserError("Ce rapport a déjà changé d'état. Rechargez la page.");
      await audit(run, user, "Rapport retiré", "member_report", id, { status: "published" }, { status: "withdrawn" });
      return "Rapport retiré.";
    });
    after(flushMail);
    return r;
  });
}

/** hide : masquer ; show : remettre ; keep : garder et classer les signalements. */
export async function setComment(id: number, what: "hide" | "show" | "keep") {
  return staff("comments.manage", (user) => tx(async (run) => {
    if (!["hide", "show", "keep"].includes(what)) throw new UserError("Action inconnue.");
    const c = await one<{ hidden_at: Date | null; body: string }>("select hidden_at, body from comments where id = $1 for update", [id], run);
    if (!c) throw new UserError("Ce commentaire a été supprimé par son auteur.");
    await run("update comments set hidden_at = case when $2 then now() end, hidden_by = case when $2 then $3::bigint end where id = $1", [id, what === "hide", user.id]);
    if (what !== "hide") await run("delete from comment_reports where comment_id = $1", [id]);
    await audit(run, user, { hide: "Commentaire masqué", show: "Commentaire remis", keep: "Commentaire gardé" }[what], "comment", id, { visible: !c.hidden_at }, { visible: what !== "hide" });
    return { hide: "Commentaire masqué.", show: "Commentaire remis.", keep: "Signalements classés." }[what];
  }));
}
