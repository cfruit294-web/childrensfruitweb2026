import type { Metadata } from "next";
import { ActionForm } from "@/components/dons/action-form";
import { Area, Badge, Check, currencyOptions, Field, Select } from "@/components/dons/fields";
import { DataTable, Fold } from "@/components/gestion/ui";
import { fundSummary, listProjects, type Project } from "@/lib/accounting";
import { requirePermission } from "@/lib/auth";
import { q } from "@/lib/db";
import { formatMoney, toInput } from "@/lib/money";
import { can } from "@/lib/permissions";
import { getCurrencies, type Currency } from "@/lib/settings";
import { moveFund, saveProject } from "../actions";

export const metadata: Metadata = { title: "Projets et fonds" };
const STATES = { active: "Actif", paused: "En pause", closed: "Fermé" } as const;
const ICONS = [["heart", "Cœur"], ["book", "Livre"], ["child", "Enfant"], ["youth", "Jeunes"], ["film", "Film"], ["calendar", "Calendrier"], ["live", "Direct"], ["gift", "Cadeau"]] as const;
const Form = ({ p, currencies }: { p?: Project; currencies: Currency[] }) => (
  <ActionForm action={saveProject.bind(null, p?.id ?? null)} submit="Enregistrer" button="btn btn-green btn-sm" clear={!p}>
    <div className="two">
      <Field label="Nom" name="name" required maxLength={100} defaultValue={p?.name} /><Select label="État" name="status" options={Object.entries(STATES)} defaultValue={p?.status ?? "active"} />
      <Field label="Budget prévu" name="budget" inputMode="decimal" defaultValue={p?.budget ? toInput(p.budget, p.budget_currency) : ""} /><Select label="Devise du budget" name="budget_currency" options={currencyOptions(currencies)} defaultValue={p?.budget_currency} />
      <Select label="Icône" name="icon" options={ICONS} defaultValue={p?.icon} /><Field label="Ordre d'affichage" name="position" type="number" defaultValue={p?.position ?? 10} />
    </div>
    <Area label="Description" name="description" maxLength={400} defaultValue={p?.description} />
    <Check name="restricted" defaultChecked={p ? p.restricted : true} label="Fonds réservé : l'argent reçu ne sert qu'à ce projet" /><Check name="public" defaultChecked={p ? p.public : true} label="Proposer ce projet sur la page de don" />
  </ActionForm>
);
export default async function Page() {
  const user = await requirePermission("books.view"), manage = can(user, "projects.manage");
  const [projects, funds, currencies, committed] = await Promise.all([listProjects(), fundSummary(), getCurrencies(), q<{ project_id: number; currency: string; amount: number }>("select project_id, currency, sum(amount)::bigint amount from expenses where status = 'approved' group by 1, 2")]);
  const options = projects.filter((p) => p.status !== "closed").map((p) => [p.id, p.name] as const);
  return (
    <><h1>Projets et fonds</h1><p>Chaque projet a son propre fonds. L&apos;argent réservé à un projet ne peut pas payer autre chose sans un transfert justifié.</p>
      {manage && <div className="g-two"><Fold title="Créer un projet"><Form currencies={currencies} /></Fold>
        <Fold title="Transférer entre deux fonds"><ActionForm action={moveFund} submit="Transférer" button="btn btn-orange btn-sm" confirm="Confirmer ce transfert entre fonds ?" clear><div className="two"><Select label="Fonds de départ" name="from_id" options={options} /><Select label="Fonds d'arrivée" name="to_id" options={options} /><Field label="Montant" name="amount" required inputMode="decimal" /><Select label="Devise" name="currency" options={currencyOptions(currencies)} /></div><Area label="Justification" name="reason" required maxLength={500} /><Check name="agree" label="Si le fonds de départ est réservé : l'accord nécessaire a été obtenu" /></ActionForm></Fold></div>}
      {projects.map((p) => {
        const mine = funds.filter((f) => f.project_id === p.id), spent = mine.find((f) => f.currency === p.budget_currency)?.spent ?? 0;
        return (
          <section key={p.id} className="panel"><div className="head"><h2>{p.name}</h2><span><Badge status={p.status === "active" ? "verified" : "draft"}>{STATES[p.status]}</Badge> <Badge status={p.restricted ? "submitted" : "draft"}>{p.restricted ? "Fonds réservé" : "Fonds libre"}</Badge></span></div>
            <p>{p.description}</p>
            <DataTable label={`Fonds ${p.name}`} empty="Aucun mouvement." head={["Devise", "Reçu", "Dépensé", "Solde du fonds", "Approuvé, à payer", "Donateurs"]} rows={mine.map((f) => ({ key: f.currency, cells: [f.currency, formatMoney(f.received, f.currency), formatMoney(f.spent, f.currency), formatMoney(f.balance, f.currency), formatMoney(committed.find((c) => c.project_id === p.id && c.currency === f.currency)?.amount ?? 0, f.currency), f.donors] }))} />
            {p.budget > 0 && <p>Budget : {formatMoney(spent, p.budget_currency)} dépensés sur {formatMoney(p.budget, p.budget_currency)} ({Math.round((spent / p.budget) * 100)} %){spent > p.budget && <strong> : budget dépassé</strong>}<progress max={p.budget} value={Math.min(Math.max(0, spent), p.budget)} aria-label={`Budget utilisé, ${p.name}`} /></p>}
            {manage && <details><summary>Modifier</summary><Form p={p} currencies={currencies} /></details>}
          </section>
        );
      })}</>
  );
}
