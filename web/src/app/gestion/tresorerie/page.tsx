import type { Metadata } from "next";
import { ActionForm } from "@/components/dons/action-form";
import { Area, Check, Field, Select } from "@/components/dons/fields";
import { DataTable, day, Fold } from "@/components/gestion/ui";
import { listAccounts, listProjects, today } from "@/lib/accounting";
import { requirePermission } from "@/lib/auth";
import { q } from "@/lib/db";
import { formatMoney } from "@/lib/money";
import { can } from "@/lib/permissions";
import { addOpening, addTransfer, reconcile } from "../actions";

export const metadata: Metadata = { title: "Trésorerie" };
export default async function Page() {
  const user = await requirePermission("books.view"), write = can(user, "books.write");
  const [accounts, projects, balances, checks] = await Promise.all([
    listAccounts("is_money and active"), listProjects("status <> 'closed'"), q<{ account_id: number; b: number }>("select l.account_id, sum(l.debit - l.credit)::bigint b from journal_lines l join accounts a on a.id = l.account_id where a.is_money group by 1"),
    q<{ id: number; name: string; currency: string; as_of: string; book_balance: number; actual_balance: number; explanation: string; entry_id: number | null; author: string }>("select r.*, a.name, a.currency, u.name author from reconciliations r join accounts a on a.id = r.account_id join users u on u.id = r.created_by order by r.id desc limit 30"),
  ]);
  const options = accounts.map((a) => [a.id, `${a.name} (${a.currency})`] as const), funds = projects.map((p) => [p.id, p.name] as const);
  return (
    <><h1>Trésorerie</h1>
      <dl className="tiles">{accounts.map((a) => <div key={a.id}><dt>{a.name}</dt><dd>{formatMoney(balances.find((b) => b.account_id === a.id)?.b ?? 0, a.currency!)}</dd></div>)}</dl>
      {write && <>
        <Fold title="Enregistrer un solde d'ouverture"><p>L&apos;argent déjà présent le jour où vous commencez à utiliser cet outil. À faire une fois par compte, et par fonds si besoin.</p><ActionForm action={addOpening} submit="Enregistrer le solde" confirm="Enregistrer ce solde d'ouverture ?" clear><div className="two"><Select label="Compte" name="account_id" options={options} /><Field label="Montant" name="amount" required inputMode="decimal" /><Field label="Date" name="date" type="date" required max={today()} defaultValue={today()} /><Select label="Fonds" name="project_id" options={funds} /></div></ActionForm></Fold>
        <Fold title="Transférer entre deux comptes"><p>Un transfert n&apos;est ni une recette ni une dépense. Si les devises sont différentes, indiquez aussi le montant réellement reçu après le change.</p><ActionForm action={addTransfer} submit="Transférer" confirm="Enregistrer ce transfert ?" clear><div className="two"><Select label="Depuis" name="from_id" options={options} /><Select label="Vers" name="to_id" options={options} /><Field label="Montant envoyé" name="amount" required inputMode="decimal" /><Field label="Montant reçu (si autre devise)" name="received" inputMode="decimal" /><Field label="Date" name="date" type="date" required max={today()} defaultValue={today()} /><Select label="Fonds concerné (si autre devise)" name="project_id" options={funds} /></div><Field label="Motif" name="reason" required /></ActionForm></Fold>
        <Fold title="Rapprocher avec le solde réel"><p>Comparez les livres avec le téléphone, le relevé de banque ou la caisse comptée.</p><ActionForm action={reconcile} submit="Comparer et enregistrer" clear><div className="two"><Select label="Compte" name="account_id" options={options} /><Field label="Solde réel" name="actual" required inputMode="decimal" /><Field label="Date du relevé" name="date" type="date" required max={today()} defaultValue={today()} /><Select label="Fonds pour l'ajustement" name="project_id" options={funds} /></div><Area label="Explication de l'écart" name="explanation" maxLength={500} /><Check name="adjust" label="S'il y a un écart, l'ajuster par une écriture documentée" /></ActionForm></Fold>
      </>}
      <h2>Derniers rapprochements</h2>
      <DataTable label="Rapprochements" empty="Aucun rapprochement." head={["Date", "Compte", "Livres", "Réel", "Écart", "Explication", "Ajusté", "Par"]} rows={checks.map((c) => ({ key: c.id, cells: [day(c.as_of), c.name, formatMoney(c.book_balance, c.currency), formatMoney(c.actual_balance, c.currency), formatMoney(c.actual_balance - c.book_balance, c.currency), c.explanation, c.entry_id ? "Oui" : "Non", c.author] }))} /></>
  );
}
