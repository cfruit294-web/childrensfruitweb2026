import type { Metadata } from "next";
import { ActionForm } from "@/components/dons/action-form";
import { Badge, Check, currencyOptions, Field, Select } from "@/components/dons/fields";
import { DataTable, Fold } from "@/components/gestion/ui";
import { listAccounts, type Account } from "@/lib/accounting";
import { requirePermission } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { getCurrencies } from "@/lib/settings";
import { saveAccount } from "../actions";

export const metadata: Metadata = { title: "Plan comptable" };
const GROUPS: [string, (a: Account) => boolean][] = [["Comptes d'argent", (a) => a.is_money], ["Recettes", (a) => a.type === "income"], ["Dépenses", (a) => a.type === "expense"], ["Autres actifs", (a) => a.type === "asset" && !a.is_money], ["Dettes et emprunts", (a) => a.type === "liability"], ["Fonds propres et comptes techniques", (a) => a.type === "equity"]];
export default async function Page() {
  const user = await requirePermission("books.view"), write = can(user, "books.write");
  const [accounts, currencies] = await Promise.all([listAccounts(), getCurrencies()]);
  return (
    <><h1>Plan comptable</h1><p>Un compte déjà utilisé ne se supprime pas : désactivez-le. Une banque ou une autre devise s&apos;ajoute comme compte d&apos;argent.</p>
      {write && <Fold title="Ajouter un compte"><ActionForm action={saveAccount.bind(null, null)} submit="Demander l'ajout" clear><div className="two"><Field label="Code" name="code" required maxLength={12} placeholder="521" /><Field label="Nom" name="name" required maxLength={100} /><Select label="Type" name="type" options={[["money", "Compte d'argent (banque, caisse, Mobile Money)"], ["income", "Recette"], ["expense", "Dépense"], ["asset", "Autre actif"], ["liability", "Dette ou emprunt"], ["equity", "Fonds propres"]]} /><Select label="Devise (compte d'argent)" name="currency" options={currencyOptions(currencies)} /></div><input type="hidden" name="active" value="on" /></ActionForm></Fold>}
      {GROUPS.map(([title, test]) => <section key={title}><h2>{title}</h2><DataTable label={title} empty="Aucun compte." head={["Code", "Nom", "Devise", "État", ""]} rows={accounts.filter(test).map((a) => ({ key: a.id, cells: [a.code, a.name, a.currency ?? "Toutes", <Badge key="b" status={a.active ? "verified" : "draft"}>{a.active ? "Actif" : "Inactif"}</Badge>, write && <details className="mini"><summary>Modifier</summary><ActionForm action={saveAccount.bind(null, a.id)} submit="Demander la modification" button="btn btn-green btn-sm"><Field label="Code" name="code" required defaultValue={a.code} maxLength={12} /><Field label="Nom" name="name" required defaultValue={a.name} maxLength={100} /><Check name="active" label="Compte actif" defaultChecked={a.active} /></ActionForm></details>] }))} /></section>)}</>
  );
}
