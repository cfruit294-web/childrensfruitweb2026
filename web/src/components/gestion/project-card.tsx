import Link from "next/link";
import { Badge } from "@/components/dons/fields";
import { Meter } from "@/components/gestion/kit";
import { Icon, type IconName } from "@/components/video/icon";
import { formatMoney } from "@/lib/money";
import type { Budget } from "@/lib/stats";

export const PROJECT_STATES = { active: "Actif", paused: "En pause", closed: "Terminé" } as const;
export const ProjectCard = ({ b, icon, description }: { b: Budget; icon: string; description: string }) => (
  <article className="panel a-project"><div className="head"><span className="d-icon"><Icon name={icon as IconName} /></span><div><h3><Link href={`/gestion/projets/${b.id}`}>{b.name}</Link></h3><Badge status={b.status === "active" ? "verified" : "draft"}>{PROJECT_STATES[b.status]}</Badge></div></div>
    {description && <p className="meta">{description}</p>}
    <dl><div><dt>Objectif</dt><dd>{b.budget ? formatMoney(b.budget, b.currency) : "Non fixé"}</dd></div><div><dt>Reçu</dt><dd>{formatMoney(b.received, b.currency)}</dd></div><div><dt>Dépensé</dt><dd>{formatMoney(b.spent, b.currency)}</dd></div><div><dt>Reste à trouver</dt><dd>{b.budget ? formatMoney(Math.max(0, b.budget - b.received), b.currency) : "—"}</dd></div></dl>
    {b.budget > 0 && <Meter value={b.received} max={b.budget} label={`Financement de ${b.name}`} />}
  </article>
);
