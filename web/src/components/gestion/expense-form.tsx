import { ActionForm } from "@/components/dons/action-form";
import { Area, currencyOptions, Field, Select } from "@/components/dons/fields";
import { saveExpense } from "@/app/gestion/actions";
import { listAccounts, listProjects, today } from "@/lib/accounting";
import { toInput } from "@/lib/money";
import { getCurrencies } from "@/lib/settings";

export type ExpenseRow = { id: number; ref: string; expense_date: string; description: string; amount: number; currency: string; account_id: number; project_id: number; supplier: string; responsible: string; notes: string; file_id: string | null };
export async function ExpenseForm({ x }: { x?: ExpenseRow }) {
  const [accounts, projects, currencies] = await Promise.all([listAccounts("type = 'expense' and active"), listProjects("status <> 'closed'"), getCurrencies()]);
  return (
    <ActionForm action={saveExpense.bind(null, x?.id ?? null)} submit={x ? "Enregistrer les changements" : "Enregistrer le brouillon"}><div className="two">
      <Field label="Date" name="date" type="date" required defaultValue={x?.expense_date ?? today()} /><Field label="Description" name="description" required defaultValue={x?.description} />
      <Field label="Montant" name="amount" required inputMode="decimal" defaultValue={x && toInput(x.amount, x.currency)} /><Select label="Devise" name="currency" options={currencyOptions(currencies)} defaultValue={x?.currency} />
      <Select label="Catégorie" name="account_id" options={accounts.map((a) => [a.id, a.name] as const)} defaultValue={x?.account_id} /><Select label="Projet ou fonds qui paie" name="project_id" options={projects.map((p) => [p.id, p.name] as const)} defaultValue={x?.project_id} />
      <Field label="Fournisseur ou bénéficiaire" name="supplier" required defaultValue={x?.supplier} /><Field label="Responsable de la dépense" name="responsible" required defaultValue={x?.responsible} />
      <label>Facture ou reçu<input type="file" name="file" accept="image/jpeg,image/png,application/pdf" />{x?.file_id && <small>Une pièce est déjà jointe. Un nouveau fichier la remplacera.</small>}</label>
    </div><Area label="Notes" name="notes" defaultValue={x?.notes} /></ActionForm>
  );
}
