import { reply } from "@/lib/learn-text";
import { counted, speak } from "@/lib/lang";
import { getLang } from "@/lib/lang-server";
import Link from "@/components/link";
import { Badge } from "@/components/dons/fields";
import { COMMITMENT_STATUSES, delay, type CommitmentStatus } from "@/lib/mission-labels";
import { formatDate } from "@/lib/site";

type Props = { id: number; title: string; category?: string; place?: string; due: string; today: string; free?: number; mine?: { status: CommitmentStatus; promised_on: string } };
export async function MissionCard({ id, title, category, place, due, today, free, mine }: Props) {
  const lang = await getLang(), say = speak(lang);
  const date = mine ? mine.promised_on : due, late = mine?.status === "committed" && date < today;
  return (
    <li className="panel e-mission">
      <p className="meta">{[category, place].filter(Boolean).join(" · ") || "Mission"}</p>
      <h3><Link href={`/espace/missions/${id}`}>{title}</Link></h3>
      <p>{mine ? say("J'ai promis pour le", "I promised for") : say("À faire avant le", "To do before")} <strong>{formatDate(date, lang)}</strong>{(!mine || mine.status === "committed") && <span className={late ? "e-late" : "meta"}> {delay(date, today, lang)}</span>}</p>
      {mine ? <Badge status={late ? "rejected" : mine.status === "validated" ? "verified" : mine.status === "submitted" ? "submitted" : "pending"}>{late ? say("En retard", "Late") : reply(lang, COMMITMENT_STATUSES[mine.status])}</Badge> : <p className="meta">{lang === "en" ? `${counted(lang)(free!, "place", "place")} left` : `${free} place${free! > 1 ? "s" : ""} libre${free! > 1 ? "s" : ""}`}</p>}
    </li>
  );
}
