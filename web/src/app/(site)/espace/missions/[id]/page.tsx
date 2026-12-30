import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/dons/action-form";
import { Area, Badge, Field } from "@/components/dons/fields";
import { Facts, Fold } from "@/components/gestion/ui";
import { requireAccess } from "@/lib/access";
import { today } from "@/lib/accounting";
import { one } from "@/lib/db";
import { COMMITMENT_STATUSES, delay } from "@/lib/mission-labels";
import { COMMITMENT_SQL, MISSION_SQL, type Commitment, type Mission } from "@/lib/missions";
import { formatDate } from "@/lib/site";
import { changeDate, finishMission, leaveMission, takeMission } from "../../actions";

export const metadata: Metadata = { title: "Mission" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireAccess("missions"), { id } = await params, now = today();
  if (!/^\d{1,12}$/.test(id)) notFound();
  const [m, c] = await Promise.all([one<Mission>(`${MISSION_SQL} where m.id = $1`, [Number(id)]), one<Commitment>(`${COMMITMENT_SQL} where c.mission_id = $1 and c.user_id = $2 and c.status <> 'withdrawn'`, [Number(id), user.id])]);
  if (!m || (m.status !== "open" && !c)) notFound();
  const over = m.due_on < now, free = m.places - m.taken, late = c?.status === "committed" && c.promised_on < now;
  return (
    <><p><Link href="/espace/missions">← Toutes les missions</Link></p>
      <h1>{m.title}</h1>
      <div className="g-two">
        <section className="panel"><h2>La mission</h2><p className="e-text">{m.description}</p>
          <Facts rows={[["Domaine", m.category], ["Lieu", m.place], ["Date limite", `${formatDate(m.due_on)} (${delay(m.due_on, now)})`], ["Places", `${m.taken} prise${m.taken > 1 ? "s" : ""} sur ${m.places}`], ["En savoir plus", m.link && <a href={m.link} {...(m.link.startsWith("http") && { target: "_blank", rel: "noopener noreferrer" })}>Ouvrir le lien</a>]]} /></section>
        <section className="panel"><h2>Mon engagement</h2>
          {!c ? (over ? <p>La date limite est passée.</p> : free < 1 ? <p>Toutes les places sont prises. Merci !</p> : (
            <ActionForm action={takeMission.bind(null, m.id)} submit="Je m'engage à la faire" button="btn btn-gold">
              <Field label="Je la terminerai au plus tard le" name="promised_on" type="date" required min={now} max={m.due_on} defaultValue={m.due_on} hint={`Au plus tard le ${formatDate(m.due_on)}.`} />
              <Area label="Un message pour l'équipe (facultatif)" name="note" maxLength={500} />
            </ActionForm>)) : <>
            <p><Badge status={late ? "rejected" : c.status === "validated" ? "verified" : c.status === "submitted" ? "submitted" : "pending"}>{late ? "En retard" : COMMITMENT_STATUSES[c.status]}</Badge></p>
            <Facts rows={[["J'ai promis pour le", `${formatDate(c.promised_on)}${c.status === "committed" ? ` (${delay(c.promised_on, now)})` : ""}`], ["Mon compte rendu", c.report], ["Message de l'équipe", c.feedback]]} />
            {c.status === "submitted" && <p>Notre équipe va valider votre travail.</p>}{c.status === "validated" && <p className="note note-ok">Merci pour votre service !</p>}
            {c.status === "committed" && <>
              <ActionForm action={finishMission.bind(null, c.id)} submit="J'ai terminé" button="btn btn-green"><Area label="Ce que j'ai fait" name="report" required maxLength={1500} defaultValue={c.report} /></ActionForm>
              {!over && <Fold title="Changer ma date"><ActionForm action={changeDate.bind(null, c.id)} submit="Changer la date" button="btn btn-outline btn-sm"><Field label="Nouvelle date" name="promised_on" type="date" required min={now} max={m.due_on} defaultValue={c.promised_on < now ? now : c.promised_on} /></ActionForm></Fold>}
              <Fold title="Je ne peux plus la faire"><ActionForm action={leaveMission.bind(null, c.id)} submit="Libérer ma place" button="btn btn-orange btn-sm" confirm="Libérer votre place pour quelqu'un d'autre ?"><Area label="Raison" name="reason" required maxLength={500} /></ActionForm></Fold>
            </>}
          </>}
        </section>
      </div></>
  );
}
