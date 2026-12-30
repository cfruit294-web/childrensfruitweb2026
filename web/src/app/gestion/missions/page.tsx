import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/dons/fields";
import { MissionForm } from "@/components/gestion/mission-form";
import { DataTable, day, Fold } from "@/components/gestion/ui";
import { today } from "@/lib/accounting";
import { requirePermission } from "@/lib/auth";
import { q } from "@/lib/db";
import { delay, MISSION_STATUSES } from "@/lib/mission-labels";
import { COMMITMENT_SQL, MISSION_SQL, type Commitment, type Mission } from "@/lib/missions";

export const metadata: Metadata = { title: "Missions" };
export default async function Page() {
  await requirePermission("missions.manage");
  const now = today();
  const [missions, watch] = await Promise.all([q<Mission>(`${MISSION_SQL} order by m.status in ('draft','open') desc, m.due_on desc, m.id desc limit 200`), q<Commitment>(`${COMMITMENT_SQL} where c.status = 'submitted' or (c.status = 'committed' and c.promised_on < $1::date) order by c.status desc, c.promised_on limit 100`, [now])]);
  return (
    <><h1>Missions</h1>
      <Fold title="Créer une mission"><MissionForm today={now} /></Fold>
      <h2>À suivre</h2><DataTable label="À suivre" empty="Rien à valider et aucun retard." head={["Personne", "Mission", "Promis pour", "État"]} rows={watch.map((c) => ({ key: c.id, cells: [c.name, <Link key="m" href={`/gestion/missions/${c.mission_id}`}>{c.title}</Link>, day(c.promised_on), c.status === "submitted" ? <Badge status="submitted">À valider</Badge> : <Badge status="rejected">{delay(c.promised_on, now)}</Badge>] }))} />
      <h2>Toutes les missions</h2><DataTable label="Missions" empty="Aucune mission." head={["Mission", "Domaine", "Date limite", "Personnes", "État"]} rows={missions.map((m) => ({ key: m.id, cells: [<Link key="m" href={`/gestion/missions/${m.id}`}>{m.title}</Link>, m.category, day(m.due_on), `${m.taken} / ${m.places}`, <Badge key="b" status={m.status === "open" ? "verified" : m.status}>{MISSION_STATUSES[m.status]}</Badge>] }))} /></>
  );
}
