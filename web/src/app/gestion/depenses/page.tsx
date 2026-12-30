import type { Metadata } from "next";
import Link from "next/link";
import { Badge, entries, Field, Select } from "@/components/dons/fields";
import { ExpenseForm } from "@/components/gestion/expense-form";
import { DataTable, day, Fold, PER_PAGE, pageOf, Pages, text, type Search } from "@/components/gestion/ui";
import { requirePermission } from "@/lib/auth";
import { one, q } from "@/lib/db";
import { EXPENSE_STATUSES, type ExpenseStatus } from "@/lib/donation-labels";
import { formatMoney } from "@/lib/money";
import { can } from "@/lib/permissions";

export const metadata: Metadata = { title: "Dépenses" };
type Row = { id: number; ref: string; expense_date: string; description: string; amount: number; currency: string; category: string; project: string; supplier: string; status: ExpenseStatus; file_id: string | null };
export default async function Page({ searchParams }: { searchParams: Promise<Search> }) {
  const user = await requirePermission("books.view"), p = await searchParams, page = pageOf(p), status = text(p, "etat");
  const args = [text(p, "q").replace(/[\\%_]/g, "\\$&"), Object.hasOwn(EXPENSE_STATUSES, status) ? status : ""];
  const base = "from expenses x join accounts a on a.id = x.account_id join projects p on p.id = x.project_id where ($1::text = '' or concat_ws(' ', x.ref, x.description, x.supplier, x.responsible) ilike '%' || $1 || '%') and ($2::text = '' or x.status = $2)";
  const [rows, count] = await Promise.all([q<Row>(`select x.*, a.name category, p.name project ${base} order by x.id desc limit ${PER_PAGE} offset ${(page - 1) * PER_PAGE}`, args), one<{ n: number }>(`select count(*)::int n ${base}`, args)]);
  return (
    <><h1>Dépenses</h1><p>Brouillon, soumission, approbation, paiement. Seule une dépense payée change les soldes.</p>
      {can(user, "expenses.write") && <Fold title="Ajouter une dépense"><ExpenseForm /></Fold>}
      <form className="g-filters"><Field label="Rechercher" name="q" type="search" defaultValue={text(p, "q")} /><Select label="État" name="etat" empty="Tous" options={entries(EXPENSE_STATUSES)} defaultValue={status} /><button className="btn btn-outline btn-sm">Filtrer</button></form>
      <DataTable label="Dépenses" empty="Aucune dépense." head={["Référence", "Date", "Description", "Montant", "Catégorie", "Projet", "Pièce", "État"]} rows={rows.map((x) => ({ key: x.id, cells: [<Link key="r" href={`/gestion/depenses/${x.id}`}>{x.ref}</Link>, day(x.expense_date), <>{x.description}<small>{x.supplier}</small></>, formatMoney(x.amount, x.currency), x.category, x.project, x.file_id ? <a href={`/api/fichiers/${x.file_id}?voir`} target="_blank">Voir</a> : "Aucune", <Badge key="b" status={x.status}>{EXPENSE_STATUSES[x.status]}</Badge>] }))} />
      <Pages path="/gestion/depenses" params={p} page={page} total={count!.n} /></>
  );
}
