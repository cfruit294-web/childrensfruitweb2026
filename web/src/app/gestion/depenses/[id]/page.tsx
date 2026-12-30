import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/dons/action-form";
import { Area, Badge, Field, Select } from "@/components/dons/fields";
import { ExpenseForm, type ExpenseRow } from "@/components/gestion/expense-form";
import { day, Facts, Fold, History, stamp } from "@/components/gestion/ui";
import { listAccounts, today } from "@/lib/accounting";
import { requirePermission } from "@/lib/auth";
import { one, q } from "@/lib/db";
import { EXPENSE_STATUSES, type ExpenseStatus } from "@/lib/donation-labels";
import { formatMoney } from "@/lib/money";
import { can } from "@/lib/permissions";
import { cancelExpense, decideExpense, payExpense, submitExpense } from "../../actions";

export const metadata: Metadata = { title: "Dépense" };
type Row = ExpenseRow & { status: ExpenseStatus; status_note: string; category: string; project: string; approver: string | null; approved_at: Date | null; paid_on: string | null; payer: string | null; money: string | null; author: string };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("books.view"), { id } = await params;
  const x = /^\d{1,12}$/.test(id) ? await one<Row>("select x.*, a.name category, p.name project, m.name money, u1.name approver, u2.name payer, u3.name author from expenses x join accounts a on a.id = x.account_id join projects p on p.id = x.project_id left join accounts m on m.id = x.money_account_id left join users u1 on u1.id = x.approved_by left join users u2 on u2.id = x.paid_by join users u3 on u3.id = x.created_by where x.id = $1", [Number(id)]) : undefined;
  if (!x) notFound();
  const [money, logs] = await Promise.all([listAccounts("is_money and active"), q<Parameters<typeof History>[0]["logs"][number]>("select id, actor, action, created_at, before, after from audit_logs where record_type = 'expense' and record_id = $1 order by id desc", [String(x.id)])]);
  const write = can(user, "expenses.write"), approve = can(user, "expenses.approve"), accounts = money.filter((a) => a.currency === x.currency);
  return (
    <><p><Link href="/gestion/depenses">← Toutes les dépenses</Link></p>
      <div className="head"><h1>Dépense {x.ref}</h1><Badge status={x.status}>{EXPENSE_STATUSES[x.status]}</Badge></div>
      <section className="panel"><Facts rows={[["Description", x.description], ["Montant", formatMoney(x.amount, x.currency)], ["Date", day(x.expense_date)], ["Catégorie", x.category], ["Projet", x.project], ["Fournisseur", x.supplier], ["Responsable", x.responsible], ["Notes", x.notes], ["Pièce", x.file_id ? <a key="f" href={`/api/fichiers/${x.file_id}?voir`} target="_blank">Ouvrir la pièce</a> : "Aucune"], ["Créée par", x.author], ["Approuvée par", x.approver && `${x.approver}, ${stamp(x.approved_at!)}`], ["Payée", x.paid_on && `le ${day(x.paid_on)} par ${x.payer}, depuis ${x.money}`], ["Motif", x.status_note]]} /></section>
      {x.status === "draft" && write && <ActionForm action={submitExpense.bind(null, x.id)} submit="Soumettre la dépense" className="" button="btn btn-green" />}
      {x.status === "submitted" && approve && <div className="g-two"><section className="panel"><h2>Approuver</h2><ActionForm action={decideExpense.bind(null, x.id, true)} submit="Approuver la dépense" className="" /></section><section className="panel"><h2>Refuser</h2><ActionForm action={decideExpense.bind(null, x.id, false)} submit="Refuser" button="btn btn-orange btn-sm"><Area label="Motif" name="reason" required maxLength={500} /></ActionForm></section></div>}
      {x.status === "approved" && can(user, "expenses.pay") && <section className="panel"><h2>Enregistrer le paiement</h2><p>Le site n&apos;envoie pas d&apos;argent. Payez d&apos;abord le fournisseur, puis enregistrez le paiement.</p>{accounts.length ? <ActionForm action={payExpense.bind(null, x.id)} submit="La dépense est payée" confirm="Enregistrer ce paiement dans les comptes ?"><div className="two"><Select label="Compte utilisé" name="money_account_id" options={accounts.map((a) => [a.id, a.name] as const)} /><Field label="Date du paiement" name="date" type="date" required max={today()} defaultValue={today()} /></div></ActionForm> : <p>Créez d&apos;abord un compte d&apos;argent en {x.currency}.</p>}</section>}
      {(x.status === "draft" || x.status === "rejected") && write && <Fold title="Modifier" open={x.status === "rejected"}><ExpenseForm x={x} /></Fold>}
      {x.status !== "cancelled" && approve && <Fold title="Annuler cette dépense"><ActionForm action={cancelExpense.bind(null, x.id)} submit="Annuler la dépense" button="btn btn-orange btn-sm" confirm="Annuler cette dépense ?"><Area label="Motif" name="reason" required maxLength={500} /></ActionForm></Fold>}
      <Fold title="Historique des actions" open><History logs={logs} /></Fold></>
  );
}
