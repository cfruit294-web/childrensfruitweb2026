import { reply } from "@/lib/learn-text";
import { speak } from "@/lib/lang";
import { getLang } from "@/lib/lang-server";
import type { Metadata } from "next";
import Link from "@/components/link";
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
  const lang = await getLang(), say = speak(lang);
  const user = await requireAccess("missions"), { id } = await params, now = today();
  if (!/^\d{1,12}$/.test(id)) notFound();
  const [m, c] = await Promise.all([one<Mission>(`${MISSION_SQL} where m.id = $1`, [Number(id)]), one<Commitment>(`${COMMITMENT_SQL} where c.mission_id = $1 and c.user_id = $2 and c.status <> 'withdrawn'`, [Number(id), user.id])]);
  if (!m || (m.status !== "open" && !c)) notFound();
  const over = m.due_on < now, free = m.places - m.taken, late = c?.status === "committed" && c.promised_on < now;
  return (
    <><p><Link href="/espace/missions">{say("← Toutes les missions", "← All missions")}</Link></p>
      <h1>{m.title}</h1>
      <div className="g-two">
        <section className="panel"><h2>{say("La mission", "The mission")}</h2><p className="e-text">{m.description}</p>
          <Facts rows={[[say("Domaine", "Area"), m.category], [say("Lieu", "Place"), m.place], [say("Date limite", "Deadline"), `${formatDate(m.due_on, lang)} (${delay(m.due_on, now, lang)})`], ["Places", say(`${m.taken} prise${m.taken > 1 ? "s" : ""} sur ${m.places}`, `${m.taken} of ${m.places} taken`)], [say("En savoir plus", "Find out more"), m.link && <a href={m.link} {...(m.link.startsWith("http") && { target: "_blank", rel: "noopener noreferrer" })}>{say("Ouvrir le lien", "Open the link")}</a>]]} /></section>
        <section className="panel"><h2>{say("Mon engagement", "My commitment")}</h2>
          {!c ? (over ? <p>{say("La date limite est passée.", "The deadline has passed.")}</p> : free < 1 ? <p>{say("Toutes les places sont prises. Merci !", "All places are taken. Thank you!")}</p> : (
            <ActionForm action={takeMission.bind(null, m.id)} submit={say("Je m'engage à la faire", "I commit to doing it")} button="btn btn-gold">
              <Field label={say("Je la terminerai au plus tard le", "I will finish it by")} name="promised_on" type="date" required min={now} max={m.due_on} defaultValue={m.due_on} hint={say(`Au plus tard le ${formatDate(m.due_on)}.`, `No later than ${formatDate(m.due_on, "en")}.`)} />
              <Area label={say("Un message pour l'équipe (facultatif)", "A message for the team (optional)")} name="note" maxLength={500} />
            </ActionForm>)) : <>
            <p><Badge status={late ? "rejected" : c.status === "validated" ? "verified" : c.status === "submitted" ? "submitted" : "pending"}>{late ? say("En retard", "Late") : reply(lang, COMMITMENT_STATUSES[c.status])}</Badge></p>
            <Facts rows={[[say("J'ai promis pour le", "I promised for"), `${formatDate(c.promised_on, lang)}${c.status === "committed" ? ` (${delay(c.promised_on, now, lang)})` : ""}`], [say("Mon compte rendu", "My report"), c.report], [say("Message de l'équipe", "Message from the team"), c.feedback]]} />
            {c.status === "submitted" && <p>{say("Notre équipe va valider votre travail.", "Our team will approve your work.")}</p>}{c.status === "validated" && <p className="note note-ok">{say("Merci pour votre service !", "Thank you for your service!")}</p>}
            {c.status === "committed" && <>
              <ActionForm action={finishMission.bind(null, c.id)} submit={say("J'ai terminé", "I have finished")} button="btn btn-green"><Area label={say("Ce que j'ai fait", "What I did")} name="report" required maxLength={1500} defaultValue={c.report} /></ActionForm>
              {!over && <Fold title={say("Changer ma date", "Change my date")}><ActionForm action={changeDate.bind(null, c.id)} submit={say("Changer la date", "Change the date")} button="btn btn-outline btn-sm"><Field label={say("Nouvelle date", "New date")} name="promised_on" type="date" required min={now} max={m.due_on} defaultValue={c.promised_on < now ? now : c.promised_on} /></ActionForm></Fold>}
              <Fold title={say("Je ne peux plus la faire", "I can no longer do it")}><ActionForm action={leaveMission.bind(null, c.id)} submit={say("Libérer ma place", "Release my place")} button="btn btn-orange btn-sm" confirm={say("Libérer votre place pour quelqu'un d'autre ?", "Release your place for someone else?")}><Area label={say("Raison", "Reason")} name="reason" required maxLength={500} /></ActionForm></Fold>
            </>}
          </>}
        </section>
      </div></>
  );
}
