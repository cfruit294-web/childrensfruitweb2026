import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "@/components/dons/action-form";
import { Area, Badge, currencyOptions, Field, Select } from "@/components/dons/fields";
import { DataTable, day, Fold, PER_PAGE, pageOf, Pages, type Search } from "@/components/gestion/ui";
import { listAccounts, listProjects, today } from "@/lib/accounting";
import { requirePermission } from "@/lib/auth";
import { one, q } from "@/lib/db";
import { formatMoney } from "@/lib/money";
import { can } from "@/lib/permissions";
import { getCurrencies } from "@/lib/settings";
import { addIncome, reverseEntry } from "../actions";

export const metadata: Metadata = { title: "Recettes" };
type Row = { id: number; ref: string; day: string; description: string; amount: number; currency: string; category: string; money: string; project: string; tx_ref: string; file_id: string | null; entry_id: number; donation: number | null; cancelled: boolean };
export default async function Page({ searchParams }: { searchParams: Promise<Search> }) {
  const user = await requirePermission("books.view"), p = await searchParams, page = pageOf(p), write = can(user, "books.write"), gifts = can(user, "donations.view");
  const base = `(select i.id, i.ref, i.income_date as day, i.description, i.amount, i.currency, c.name category, m.name money, p.name project, i.tx_ref, i.file_id, i.entry_id, null::bigint donation, exists (select 1 from journal_entries r where r.reversal_of = i.entry_id) cancelled
      from incomes i join accounts c on c.id = i.account_id join accounts m on m.id = i.money_account_id join projects p on p.id = i.project_id
    union all select d.id, d.ref, d.received_on, 'Don vérifié', d.received_amount, d.received_currency, c.name, m.name, p.name, d.tx_ref, null::uuid, d.entry_id, d.id, d.status = 'cancelled'
      from donations d join accounts m on m.id = d.account_id join projects p on p.id = d.project_id join journal_lines l on l.entry_id = d.entry_id and l.credit > 0 join accounts c on c.id = l.account_id where d.entry_id is not null) t`;
  const [rows, count, incomes, money, projects, currencies, donors] = await Promise.all([
    q<Row>(`select * from ${base} order by day desc, entry_id desc limit ${PER_PAGE} offset ${(page - 1) * PER_PAGE}`), one<{ n: number }>(`select count(*)::int n from ${base}`),
    listAccounts("type = 'income' and active"), listAccounts("is_money and active"), listProjects("status <> 'closed'"), getCurrencies(), q<{ id: number; name: string }>("select id, name from donors order by name limit 500"),
  ]);
  return (
    <><h1>Recettes</h1><p>Les dons vérifiés arrivent ici tout seuls. Ajoutez à la main seulement l&apos;argent qui ne vient pas d&apos;un don suivi sur le site.</p>
      {write && <Fold title="Ajouter une recette"><ActionForm action={addIncome} submit="Demander l'enregistrement" clear><div className="two">
        <Field label="Date" name="date" type="date" required defaultValue={today()} max={today()} /><Field label="Description" name="description" required />
        <Field label="Montant" name="amount" required inputMode="decimal" /><Select label="Devise" name="currency" options={currencyOptions(currencies)} />
        <Select label="Catégorie" name="account_id" options={incomes.map((a) => [a.id, a.name] as const)} /><Select label="Compte qui a reçu l'argent" name="money_account_id" options={money.map((a) => [a.id, `${a.name} (${a.currency})`] as const)} />
        <Select label="Projet ou fonds" name="project_id" options={projects.map((x) => [x.id, x.name] as const)} />{gifts && <Select label="Donateur (facultatif)" name="donor_id" empty="Aucun" options={donors.map((d) => [d.id, d.name] as const)} />}
        <Field label="Référence de transaction" name="tx_ref" maxLength={80} /><label>Pièce justificative<input type="file" name="file" accept="image/jpeg,image/png,application/pdf" /></label>
      </div><Area label="Notes" name="notes" /></ActionForm></Fold>}
      <DataTable label="Recettes" empty="Aucune recette." head={["Date", "Référence", "Description", "Montant", "Catégorie", "Projet", "Compte", "Pièce", ""]} rows={rows.map((r) => ({ key: r.entry_id, cells: [day(r.day), r.donation && gifts ? <Link href={`/gestion/dons/${r.donation}`}>{r.ref}</Link> : r.ref, <>{r.description}{r.tx_ref && <small>{r.tx_ref}</small>}</>, formatMoney(r.amount, r.currency), r.category, r.project, r.money, r.file_id && <a href={`/api/fichiers/${r.file_id}?voir`} target="_blank">Voir</a>,
        r.cancelled ? <Badge status="cancelled">Annulée</Badge> : !r.donation && write && <details className="mini"><summary>Annuler</summary><ActionForm action={reverseEntry.bind(null, r.entry_id)} submit="Demander l'annulation" button="btn btn-orange btn-sm"><Field label="Motif" name="reason" required /></ActionForm></details>] }))} />
      <Pages path="/gestion/recettes" params={p} page={page} total={count!.n} /></>
  );
}
