import type { Metadata } from "next";
import { ActionForm } from "@/components/dons/action-form";
import { Area, Badge, Check, currencyOptions, Field, Select } from "@/components/dons/fields";
import { Fold, stamp } from "@/components/gestion/ui";
import { listAccounts, type Account } from "@/lib/accounting";
import { requirePermission } from "@/lib/auth";
import { q } from "@/lib/db";
import { getCurrencies, type Currency } from "@/lib/settings";
import { saveMethod } from "../actions";

export const metadata: Metadata = { title: "Moyens de paiement" };
type Method = Record<"name" | "description" | "country" | "currency" | "recipient" | "identifier" | "instructions", string> & { id: number; active: boolean; account_id: number | null; approver: string | null; approved_at: Date | null };
const Form = ({ m, accounts, currencies }: { m?: Method; accounts: Account[]; currencies: Currency[] }) => (
  <ActionForm action={saveMethod.bind(null, m?.id ?? null)} submit="Enregistrer" button="btn btn-green btn-sm" clear={!m}>
    <div className="two">
      <Field label="Nom" name="name" required maxLength={80} defaultValue={m?.name} placeholder="Wave, virement, PayPal…" /><Field label="Pays" name="country" maxLength={80} defaultValue={m?.country} />
      <Select label="Devise" name="currency" options={currencyOptions(currencies)} defaultValue={m?.currency} /><Select label="Compte qui reçoit l'argent" name="account_id" empty="Choisir" options={accounts.map((a) => [a.id, `${a.name} (${a.currency})`] as const)} defaultValue={m?.account_id ?? ""} />
      <Field label="Nom du bénéficiaire" name="recipient" maxLength={120} defaultValue={m?.recipient} hint="Le nom que le donateur verra au moment d'envoyer." /><Field label="Numéro ou identifiant du compte" name="identifier" maxLength={80} defaultValue={m?.identifier} />
    </div>
    <Field label="Description" name="description" defaultValue={m?.description} /><Area label="Instructions" name="instructions" defaultValue={m?.instructions} />
    <Check name="active" defaultChecked={m?.active} label="J'ai contrôlé ces informations. Les afficher aux donateurs." />
  </ActionForm>
);
export default async function Page() {
  await requirePermission("methods.manage");
  const [methods, accounts, currencies] = await Promise.all([q<Method>("select m.*, u.name approver from payment_methods m left join users u on u.id = m.approved_by order by active desc, m.id"), listAccounts("is_money and active"), getCurrencies()]);
  return (
    <><h1>Moyens de paiement</h1><p>Retirer un moyen de paiement est immédiat. L&apos;afficher, ou changer un moyen affiché, demande les trois signatures.</p>
      {!methods.some((m) => m.active) && <p className="note note-warn">Aucun moyen de paiement n&apos;est actif. Les donateurs peuvent annoncer un don ; le site leur dit que l&apos;équipe les contactera.</p>}
      <Fold title="Ajouter un moyen de paiement"><Form accounts={accounts} currencies={currencies} /></Fold>
      {methods.map((m) => <section key={m.id} className="panel"><div className="head"><h2>{m.name}</h2><Badge status={m.active ? "verified" : "draft"}>{m.active ? "Affiché" : "Inactif"}</Badge></div><p className="meta">{m.identifier}{m.approver && `. Validé par ${m.approver}, ${stamp(m.approved_at!)}`}</p><details><summary>Modifier</summary><Form m={m} accounts={accounts} currencies={currencies} /></details></section>)}</>
  );
}
