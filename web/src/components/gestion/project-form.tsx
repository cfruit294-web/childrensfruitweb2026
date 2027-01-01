import { saveProject } from "@/app/gestion/actions";
import { ActionForm } from "@/components/dons/action-form";
import { Area, Check, currencyOptions, entries, Field, Select } from "@/components/dons/fields";
import { PROJECT_STATES } from "@/components/gestion/project-card";
import type { Project } from "@/lib/accounting";
import { toInput } from "@/lib/money";
import type { Currency } from "@/lib/settings";

const ICONS = [["heart", "Cœur"], ["book", "Livre"], ["child", "Enfant"], ["youth", "Jeunes"], ["film", "Film"], ["calendar", "Calendrier"], ["live", "Direct"], ["gift", "Cadeau"]] as const;
export const ProjectForm = ({ p, currencies }: { p?: Project; currencies: Currency[] }) => (
  <ActionForm action={saveProject.bind(null, p?.id ?? null)} submit="Demander l'enregistrement" button="btn btn-green btn-sm" clear={!p}>
    <div className="two">
      <Field label="Nom" name="name" required maxLength={100} defaultValue={p?.name} /><Select label="État" name="status" options={entries(PROJECT_STATES)} defaultValue={p?.status ?? "active"} />
      <Field label="Budget prévu" name="budget" inputMode="decimal" defaultValue={p?.budget ? toInput(p.budget, p.budget_currency) : ""} /><Select label="Devise du budget" name="budget_currency" options={currencyOptions(currencies)} defaultValue={p?.budget_currency} />
      <Select label="Icône" name="icon" options={ICONS} defaultValue={p?.icon} /><Field label="Ordre d'affichage" name="position" type="number" defaultValue={p?.position ?? 10} />
    </div>
    <Area label="Description" name="description" maxLength={400} defaultValue={p?.description} />
    <Field label="Nom en anglais (facultatif)" name="name_en" maxLength={100} defaultValue={p?.name_en} hint="Pour le site en anglais. Vide : le nom français s'affiche." /><Area label="Description en anglais (facultatif)" name="description_en" maxLength={400} defaultValue={p?.description_en} />
    <Check name="restricted" defaultChecked={p ? p.restricted : true} label="Fonds réservé : l'argent reçu ne sert qu'à ce projet" /><Check name="public" defaultChecked={p ? p.public : true} label="Proposer ce projet sur la page de don" />
  </ActionForm>
);
