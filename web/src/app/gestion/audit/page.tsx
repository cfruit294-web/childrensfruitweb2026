import type { Metadata } from "next";
import { Field } from "@/components/dons/fields";
import { Change, DataTable, PER_PAGE, pageOf, Pages, stamp, text, type Search } from "@/components/gestion/ui";
import { requirePermission } from "@/lib/auth";
import { one, q } from "@/lib/db";

export const metadata: Metadata = { title: "Historique des actions" };
const TYPES: Record<string, string> = { donation: "Don", mission: "Mission", comment: "Commentaire", commitment: "Engagement", member_report: "Rapport publié", donor: "Donateur", receipt: "Décharge", journal: "Écriture", expense: "Dépense", income: "Recette", project: "Projet", account: "Compte", payment_method: "Moyen de paiement", user: "Utilisateur", setting: "Réglage", currency: "Devise", period: "Mois", reconciliation: "Rapprochement", report: "Rapport", backup: "Sauvegarde" };
type Row = { id: number; actor: string; action: string; record_type: string; record_id: string; before: Record<string, unknown> | null; after: Record<string, unknown> | null; created_at: Date };
export default async function Page({ searchParams }: { searchParams: Promise<Search> }) {
  await requirePermission("audit.view");
  const p = await searchParams, page = pageOf(p), args = [text(p, "q").replace(/[\\%_]/g, "\\$&")], where = "where $1::text = '' or concat_ws(' ', actor, action, record_id) ilike '%' || $1 || '%'";
  const [rows, count] = await Promise.all([q<Row>(`select * from audit_logs ${where} order by id desc limit ${PER_PAGE} offset ${(page - 1) * PER_PAGE}`, args), one<{ n: number }>(`select count(*)::int n from audit_logs ${where}`, args)]);
  return <><h1>Historique des actions</h1><p>Cet historique ne peut être ni modifié ni effacé depuis le site.</p><form className="g-filters"><Field label="Rechercher" name="q" type="search" defaultValue={text(p, "q")} /><button className="btn btn-outline btn-sm">Rechercher</button></form>
    <DataTable label="Actions" empty="Aucune action." head={["Date", "Qui", "Action", "Élément", "Avant → après"]} rows={rows.map((r) => ({ key: r.id, cells: [stamp(r.created_at), r.actor, r.action, `${TYPES[r.record_type] ?? r.record_type} ${r.record_id}`, <Change key="c" log={r} />] }))} /><Pages path="/gestion/audit" params={p} page={page} total={count!.n} /></>;
}
