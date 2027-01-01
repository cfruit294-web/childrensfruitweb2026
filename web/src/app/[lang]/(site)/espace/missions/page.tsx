import { getSay } from "@/lib/lang-server";
import type { Metadata } from "next";
import { MissionCard } from "@/components/espace/mission-card";
import { requireAccess } from "@/lib/access";
import { today } from "@/lib/accounting";
import { q } from "@/lib/db";
import { MISSION_SQL, myCommitments, type Mission } from "@/lib/missions";

export const metadata: Metadata = { title: "Missions" };
export default async function Page() {
  const say = await getSay();
  const user = await requireAccess("missions"), now = today();
  const [mine, missions] = await Promise.all([myCommitments(user.id), q<Mission>(`${MISSION_SQL} where m.status = 'open' and m.due_on >= $1::date order by m.due_on, m.id`, [now])]);
  const free = missions.filter((m) => m.taken < m.places && !mine.some((c) => c.mission_id === m.id)), active = mine.filter((c) => c.status !== "validated"), done = mine.filter((c) => c.status === "validated");
  return (
    <><h1>Missions</h1><p>{say("Choisissez une mission, dites quand vous la ferez, puis indiquez-nous quand elle est terminée.", "Choose a mission, say when you will do it, then tell us when it is done.")}</p>
      <h2>{say("Missions à prendre", "Missions available")}</h2>
      {free.length ? <ul className="e-missions">{free.map((m) => <MissionCard key={m.id} id={m.id} title={m.title} category={m.category} place={m.place} due={m.due_on} today={now} free={m.places - m.taken} />)}</ul> : <p className="panel">{say("Aucune mission à prendre pour le moment. Vous serez prévenu dans votre espace.", "No mission available at the moment. You will be notified in your account.")}</p>}
      <h2>{say("Mes missions", "My missions")}</h2>
      {active.length ? <ul className="e-missions">{active.map((c) => <MissionCard key={c.id} id={c.mission_id} title={c.title} due={c.due_on} today={now} mine={c} />)}</ul> : <p className="panel">{say("Vous n'avez pas de mission en cours.", "You have no mission in progress.")}</p>}
      {done.length > 0 && <><h2>{say("Missions accomplies", "Missions completed")}</h2><ul className="e-missions">{done.map((c) => <MissionCard key={c.id} id={c.mission_id} title={c.title} due={c.due_on} today={now} mine={c} />)}</ul></>}</>
  );
}
