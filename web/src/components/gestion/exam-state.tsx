import { Badge } from "@/components/dons/fields";
import type { Result } from "@/lib/attempts";

export const scoreText = (n: number) => n.toLocaleString("fr-FR", { maximumFractionDigits: 2 });
export const progressText = (r: Result) => `${r.status === "completed" ? 100 : r.required ? Math.floor((r.done / r.required) * 100) : 0} %`;
export const ExamState = ({ r }: { r: Result }) => (!r.exam ? <>Pas d&apos;examen</> : r.waiting ? <Badge status="submitted">À corriger</Badge> : !r.attempts ? <>Pas encore passé</> : <><Badge status={r.passed ? "verified" : "rejected"}>{r.passed ? "Réussi" : "Non réussi"}</Badge>{r.best !== null && <small>{scoreText(r.best)} sur 100</small>}</>);
export const SeatState = ({ r }: { r: Result }) => <Badge status={r.status === "completed" ? "verified" : r.status === "active" ? "draft" : "cancelled"}>{r.status === "completed" ? "Terminée" : r.status === "active" ? "En cours" : "Désinscrit"}</Badge>;
