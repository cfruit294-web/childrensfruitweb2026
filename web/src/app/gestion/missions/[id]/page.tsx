import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/dons/action-form";
import { Area, Badge } from "@/components/dons/fields";
import { MissionForm } from "@/components/gestion/mission-form";
import { day, Facts, Fold, stamp } from "@/components/gestion/ui";
import { today } from "@/lib/accounting";
import { requirePermission } from "@/lib/auth";
import { one, q } from "@/lib/db";
import { COMMITMENT_STATUSES, delay, MISSION_STATUSES } from "@/lib/mission-labels";
import { COMMITMENT_SQL, MISSION_SQL, type Commitment, type Mission } from "@/lib/missions";
import { changeMissionStatus, remindMember, removeCommitment, reviewMission } from "../../member-actions";

export const metadata: Metadata = { title: "Mission" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("missions.manage");
  const { id } = await params, now = today();
  const m = /^\d{1,12}$/.test(id) ? await one<Mission>(`${MISSION_SQL} where m.id = $1`, [Number(id)]) : undefined;
  if (!m) notFound();
  const people = await q<Commitment>(`${COMMITMENT_SQL} where c.mission_id = $1 order by c.status = 'withdrawn', c.promised_on`, [m.id]);
  return (
    <><p><Link href="/gestion/missions">← Toutes les missions</Link></p>
      <div className="head"><h1>{m.title}</h1><Badge status={m.status === "open" ? "verified" : m.status}>{MISSION_STATUSES[m.status]}</Badge></div>
      <section className="panel"><p className="e-text">{m.description}</p><Facts rows={[["Date limite", `${day(m.due_on)} (${delay(m.due_on, now)})`], ["Personnes", `${m.taken} sur ${m.places}`], ["Domaine", m.category], ["Lieu", m.place], ["Lien", m.link]]} />
        {m.status !== "cancelled" && <div className="actions">
          {m.status !== "open" && <ActionForm action={changeMissionStatus.bind(null, m.id, "open")} submit={m.status === "draft" ? "Publier la mission" : "Rouvrir la mission"} className="" button="btn btn-green btn-sm" />}
          {m.status === "open" && <ActionForm action={changeMissionStatus.bind(null, m.id, "closed")} submit="Fermer aux nouvelles personnes" className="" button="btn btn-outline btn-sm" />}
          <ActionForm action={changeMissionStatus.bind(null, m.id, "cancelled")} submit="Annuler la mission" className="" button="btn btn-orange btn-sm" confirm="Annuler cette mission et prévenir les personnes engagées ?" />
        </div>}</section>
      <h2>Personnes engagées</h2>
      {!people.length && <p className="panel meta">Personne pour le moment.</p>}
      {people.map((c) => {
        const late = c.status === "committed" && c.promised_on < now, phone = c.phone.replace(/\D/g, "").replace(/^00/, "");
        return <section key={c.id} className="panel"><div className="head"><h3>{c.name}</h3><span>{!c.known && <><Badge status="pending">Compte à valider</Badge> </>}<Badge status={late ? "rejected" : c.status === "validated" ? "verified" : c.status === "submitted" ? "submitted" : c.status === "withdrawn" ? "cancelled" : "pending"}>{late ? "En retard" : COMMITMENT_STATUSES[c.status]}</Badge></span></div>
          <Facts rows={[["Promis pour le", `${day(c.promised_on)}${c.status === "committed" ? ` (${delay(c.promised_on, now)})` : ""}`], ["Son message", c.note], ["Compte rendu", c.report], ["Terminé le", c.submitted_at && stamp(c.submitted_at)], ["Retour ou motif", c.feedback], ["E-mail", c.email], ["Téléphone", phone.length >= 8 && <a href={`https://wa.me/${phone}`} target="_blank" rel="noopener noreferrer">{c.phone} (WhatsApp)</a>]]} />
          {c.status === "submitted" && <div className="g-two"><ActionForm action={reviewMission.bind(null, c.id, true)} submit="Valider le travail" button="btn btn-green btn-sm"><Area label="Mot de remerciement (facultatif)" name="feedback" maxLength={500} /></ActionForm><ActionForm action={reviewMission.bind(null, c.id, false)} submit="Demander de compléter" button="btn btn-outline btn-sm"><Area label="Ce qu'il reste à faire" name="feedback" required maxLength={500} /></ActionForm></div>}
          {c.status === "committed" && <ActionForm action={remindMember.bind(null, c.id)} submit="Envoyer un rappel" className="" button="btn btn-outline btn-sm" />}
          {(c.status === "committed" || c.status === "submitted") && <details><summary>Retirer cet engagement</summary><ActionForm action={removeCommitment.bind(null, c.id)} submit="Retirer" button="btn btn-orange btn-sm"><Area label="Raison envoyée à la personne" name="reason" required maxLength={500} /></ActionForm></details>}</section>;
      })}
      {m.status !== "cancelled" && <Fold title="Modifier la mission"><MissionForm m={m} today={now} /></Fold>}</>
  );
}
