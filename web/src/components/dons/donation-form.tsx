"use client";

import { speak } from "@/lib/lang";
import { useLang, useSay } from "@/components/lang";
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
  const lang = useLang(), say = speak(lang);
  const [currency, setCurrency] = useState(currencies[0]?.code ?? "");
  const [type, setType] = useState("individual");
  const [amount, setAmount] = useState("");
  return (
    <ActionForm action={action} submit={byStaff ? "Enregistrer l'intention" : say("Enregistrer mon intention de don", "Record my pledge")} className="form d-form" button={byStaff ? "btn btn-green" : "btn btn-gold"}>
      <fieldset>
        <legend>{byStaff ? "Le donateur" : say("Vos coordonnées", "Your details")}</legend>
        <div className="two">
          <Field label={say("Nom complet", "Full name")} name="name" required maxLength={120} autoComplete="name" defaultValue={user?.name} />
          <Field label={byStaff ? "E-mail (facultatif)" : say("E-mail", "E-mail")} name="email" type="email" required={!byStaff} maxLength={150} autoComplete="email" defaultValue={user?.email} readOnly={Boolean(user)} />
          <Field label={say("Téléphone", "Phone")} name="phone" type="tel" required={!byStaff} maxLength={30} autoComplete="tel" placeholder="+225 …" defaultValue={user?.phone} />
          <Field label={say("Pays", "Country")} name="country" required maxLength={80} autoComplete="country-name" defaultValue={user?.country || "Côte d'Ivoire"} />
          <Field label={say("Ville", "City")} name="city" required={!byStaff} maxLength={80} autoComplete="address-level2" defaultValue={user?.city} />
          <Select label={byStaff ? "Donne en tant que" : say("Vous donnez en tant que", "You are giving as")} name="donor_type" options={entries(DONOR_TYPES, lang)} value={type} onChange={(e) => setType(e.target.value)} />
        </div>
        {type !== "individual" && <Field label={type === "sponsor" ? say("Organisation (facultatif)", "Organisation (optional)") : say("Nom de l'organisation", "Name of the organisation")} name="organization" required={type !== "sponsor"} maxLength={150} autoComplete="organization" />}
      </fieldset>
      <fieldset>
        <legend>{byStaff ? "Le don" : say("Votre don", "Your donation")}</legend>
        <div className="two">
          <Field label={say("Montant", "Amount")} name="amount" required inputMode="decimal" maxLength={16} autoComplete="off" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder={say("Le montant de votre choix", "Any amount you choose")} />
          <Select label={say("Devise", "Currency")} name="currency" options={currencyOptions(currencies, lang)} value={currency} onChange={(e) => setCurrency(e.target.value)} />
        </div>
        {(suggested[currency] ?? []).length > 0 && (
          <div className="d-amounts" role="group" aria-label={say("Montants proposés", "Suggested amounts")}>
            {suggested[currency].map((v) => <button key={v} type="button" aria-pressed={amount === toInput(v, currency)} onClick={() => setAmount(toInput(v, currency))}>{formatMoney(v, currency, lang)}</button>)}
          </div>
        )}
        <div className="two">
          <Select label={say("Projet soutenu", "Project supported")} name="project_id" id="projet-soutenu" options={projects.map((p) => [p.id, p.name] as const)} />
          <Select label={say("Fréquence", "Frequency")} name="frequency" options={entries(FREQUENCIES, lang)} />
        </div>
        <Field label={say("But précis du don (facultatif)", "Specific purpose of the donation (optional)")} name="purpose" placeholder={say("Ex. : bibles pour les enfants", "E.g. Bibles for children")} />
        <Area label={say("Message (facultatif)", "Message (optional)")} name="message" />
        <Check label={say("Ne jamais citer mon nom publiquement", "Never mention my name publicly")} name="anonymous" />
      </fieldset>
      <div className="d-trap" aria-hidden="true"><label>{say("Ne pas remplir", "Do not fill in")}<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
    </ActionForm>
  );
}

/** Choisit le projet dans le formulaire, puis y conduit. */
export function SupportButton({ projectId, name }: { projectId: number; name: string }) {
  const say = useSay();
  return (
    <button type="button" className="d-support" aria-label={say(`Soutenir : ${name}`, `Support: ${name}`)} onClick={() => {
      const select = document.getElementById("projet-soutenu") as HTMLSelectElement | null;
      if (!select) return document.getElementById("formulaire")?.scrollIntoView();
      select.value = String(projectId);
      document.getElementById("formulaire")?.scrollIntoView();
      select.focus({ preventScroll: true });
    }}>{say("Soutenir", "Support")}</button>
  );
}
