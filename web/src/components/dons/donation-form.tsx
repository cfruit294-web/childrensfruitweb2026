"use client";

import { useState } from "react";
import { ActionForm } from "@/components/dons/action-form";
import { Area, Check, currencyOptions, entries, Field, Select } from "@/components/dons/fields";
import { DONOR_TYPES, FREQUENCIES } from "@/lib/donation-labels";
import { formatMoney, toInput } from "@/lib/money";
import type { Currency } from "@/lib/settings";

type Props = {
  action: React.ComponentProps<typeof ActionForm>["action"];
  currencies: Currency[];
  projects: { id: number; name: string }[];
  suggested: Record<string, number[]>;
  /** Partenaire connecté : ses coordonnées sont déjà remplies et son e-mail est celui du compte. */
  user?: { name: string; email: string; phone: string; country: string; city: string } | null;
  byStaff?: boolean;
};

export function DonationForm({ action, currencies, projects, suggested, user, byStaff }: Props) {
  const [currency, setCurrency] = useState(currencies[0]?.code ?? "");
  const [type, setType] = useState("individual");
  const [amount, setAmount] = useState("");
  return (
    <ActionForm action={action} submit={byStaff ? "Enregistrer l'intention" : "Enregistrer mon intention de don"} className="form d-form" button={byStaff ? "btn btn-green" : "btn btn-gold"}>
      <fieldset>
        <legend>{byStaff ? "Le donateur" : "Vos coordonnées"}</legend>
        <div className="two">
          <Field label="Nom complet" name="name" required maxLength={120} autoComplete="name" defaultValue={user?.name} />
          <Field label={byStaff ? "E-mail (facultatif)" : "E-mail"} name="email" type="email" required={!byStaff} maxLength={150} autoComplete="email" defaultValue={user?.email} readOnly={Boolean(user)} />
          <Field label="Téléphone" name="phone" type="tel" required={!byStaff} maxLength={30} autoComplete="tel" placeholder="+225 …" defaultValue={user?.phone} />
          <Field label="Pays" name="country" required maxLength={80} autoComplete="country-name" defaultValue={user?.country || "Côte d'Ivoire"} />
          <Field label="Ville" name="city" required={!byStaff} maxLength={80} autoComplete="address-level2" defaultValue={user?.city} />
          <Select label={byStaff ? "Donne en tant que" : "Vous donnez en tant que"} name="donor_type" options={entries(DONOR_TYPES)} value={type} onChange={(e) => setType(e.target.value)} />
        </div>
        {type !== "individual" && <Field label={type === "sponsor" ? "Organisation (facultatif)" : "Nom de l'organisation"} name="organization" required={type !== "sponsor"} maxLength={150} autoComplete="organization" />}
      </fieldset>
      <fieldset>
        <legend>{byStaff ? "Le don" : "Votre don"}</legend>
        <div className="two">
          <Field label="Montant" name="amount" required inputMode="decimal" maxLength={16} autoComplete="off" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Le montant de votre choix" />
          <Select label="Devise" name="currency" options={currencyOptions(currencies)} value={currency} onChange={(e) => setCurrency(e.target.value)} />
        </div>
        {(suggested[currency] ?? []).length > 0 && (
          <div className="d-amounts" role="group" aria-label="Montants proposés">
            {suggested[currency].map((v) => <button key={v} type="button" aria-pressed={amount === toInput(v, currency)} onClick={() => setAmount(toInput(v, currency))}>{formatMoney(v, currency)}</button>)}
          </div>
        )}
        <div className="two">
          <Select label="Projet soutenu" name="project_id" id="projet-soutenu" options={projects.map((p) => [p.id, p.name] as const)} />
          <Select label="Fréquence" name="frequency" options={entries(FREQUENCIES)} />
        </div>
        <Field label="But précis du don (facultatif)" name="purpose" placeholder="Ex. : bibles pour les enfants" />
        <Area label="Message (facultatif)" name="message" />
        <Check label="Ne jamais citer mon nom publiquement" name="anonymous" />
      </fieldset>
      <div className="d-trap" aria-hidden="true"><label>Ne pas remplir<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
    </ActionForm>
  );
}

/** Choisit le projet dans le formulaire, puis y conduit. */
export function SupportButton({ projectId, name }: { projectId: number; name: string }) {
  return (
    <button type="button" className="d-support" aria-label={`Soutenir : ${name}`} onClick={() => {
      const select = document.getElementById("projet-soutenu") as HTMLSelectElement | null;
      if (!select) return document.getElementById("formulaire")?.scrollIntoView();
      select.value = String(projectId);
      document.getElementById("formulaire")?.scrollIntoView();
      select.focus({ preventScroll: true });
    }}>Soutenir</button>
  );
}
