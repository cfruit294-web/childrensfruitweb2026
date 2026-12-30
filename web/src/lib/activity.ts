import "server-only";
import { q } from "@/lib/db";
import { can, type Permission, type User } from "@/lib/permissions";

export const RECORD_TYPES: Record<string, string> = { donation: "Don", mission: "Mission", comment: "Commentaire", commitment: "Engagement", member_report: "Rapport publié", donor: "Donateur", receipt: "Décharge", journal: "Écriture", expense: "Dépense", income: "Recette", project: "Projet", account: "Compte", payment_method: "Moyen de paiement", user: "Utilisateur", setting: "Réglage", currency: "Devise", period: "Mois", reconciliation: "Rapprochement", report: "Rapport", backup: "Sauvegarde", approval: "Validation", subscriber: "Abonné newsletter", content: "Contenu du site" };
/** Ce que chaque droit permet de voir dans le fil d'activité. Un type absent d'ici n'apparaît jamais. */
const SEEN_WITH: [Permission, string[]][] = [
  ["donations.view", ["donation", "donor", "receipt"]],
  ["books.view", ["journal", "expense", "income", "project", "account", "payment_method", "period", "reconciliation", "approval"]],
  ["missions.manage", ["mission", "commitment"]],
  ["comments.manage", ["comment"]],
  ["content.write", ["content"]],
  ["reports.read", ["member_report", "report"]],
  ["users.manage", ["user", "setting", "currency", "backup"]],
  ["newsletter.manage", ["subscriber"]],
];
export const seenBy = (user: User) => SEEN_WITH.flatMap(([p, types]) => (can(user, p) ? types : []));

export type Activity = { id: number; actor: string; action: string; record_type: string; record_id: string; created_at: Date };
/** Sans les valeurs avant et après : elles restent dans l'historique complet. Un brouillon supprimé perd son numéro, donc son lien. */
export function recentActivity(user: User, { limit, offset = 0, type = "" }: { limit: number; offset?: number; type?: string }) {
  const types = seenBy(user).filter((t) => !type || t === type);
  return q<Activity & { total: number }>("select id, actor, action, record_type, case when record_type = 'content' and not exists (select 1 from contents c where c.id::text = record_id) then '' else record_id end record_id, created_at, count(*) over()::int total from audit_logs where record_type in (select jsonb_array_elements_text($1::jsonb)) order by id desc limit $2 offset $3", [JSON.stringify(types), limit, offset]);
}
export function recordLink({ record_type: t, record_id: id }: Pick<Activity, "record_type" | "record_id">): string {
  if (!/^\d+$/.test(id)) return "";
  const pages: Record<string, string> = { donation: `/gestion/dons/${id}`, donor: `/gestion/donateurs/${id}`, expense: `/gestion/depenses/${id}`, project: `/gestion/projets/${id}`, mission: `/gestion/missions/${id}`, member_report: `/espace/rapports/${id}`, approval: "/gestion/validations", journal: "/gestion/journal", income: "/gestion/recettes", receipt: "/gestion/decharges", payment_method: "", account: "/gestion/comptes", comment: "/gestion/commentaires", content: `/gestion/contenus/${id}`, user: "/gestion/utilisateurs", subscriber: "/gestion/newsletter" };
  return pages[t] ?? "";
}
