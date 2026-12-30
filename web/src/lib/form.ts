import "server-only";
import { UserError } from "@/lib/errors";
import { parseMoney } from "@/lib/money";
import { today } from "@/lib/accounting";

/** Lecture contrôlée d'un formulaire, côté serveur. */
export function reader(fd: FormData) {
  const raw = (k: string) => { const v = fd.get(k); return typeof v === "string" ? v.replace(/\u0000/g, "").trim() : ""; };
  const text = (k: string, label: string, { max = 200, required = false } = {}) => {
    const v = raw(k);
    if (required && !v) throw new UserError(`${label} : ce champ est obligatoire.`);
    if (v.length > max) throw new UserError(`${label} : ${max} caractères au maximum.`);
    return v;
  };
  return {
    raw, text,
    email(k = "email", required = true) {
      const v = text(k, "Adresse e-mail", { max: 150, required }).toLowerCase();
      if (v && !/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]{2,}$/.test(v)) throw new UserError("Vérifiez l'adresse e-mail, par exemple nom@exemple.com.");
      return v;
    },
    pick<T extends string>(k: string, label: string, values: readonly T[]): T {
      const v = raw(k) as T;
      if (!values.includes(v)) throw new UserError(`${label} : choisissez une option de la liste.`);
      return v;
    },
    id(k: string, label: string) {
      const v = raw(k);
      if (!/^\d{1,15}$/.test(v)) throw new UserError(`${label} : choisissez une option de la liste.`);
      return Number(v);
    },
    optionalId: (k: string) => (/^\d{1,15}$/.test(raw(k)) ? Number(raw(k)) : null),
    amount(k: string, currency: string, label = "Montant", min = 1) {
      const v = parseMoney(raw(k), currency);
      if (v === null || v < min) throw new UserError(`${label} : écrivez un montant valide, par exemple ${currency === "XOF" ? "5000" : "25,50"}.`);
      return v;
    },
    date(k: string, label: string, future = false) {
      const v = raw(k);
      if (!/^\d{4}-\d\d-\d\d$/.test(v) || Number.isNaN(Date.parse(v)) || new Date(v).toISOString().slice(0, 10) !== v || v < "2000-01-01") throw new UserError(`${label} : indiquez une date valide.`);
      if (!future && v > today()) throw new UserError(`${label} : la date ne peut pas être dans le futur.`);
      return v;
    },
    checked: (k: string) => fd.get(k) === "on",
    /** Identifiant du formulaire affiché : un double envoi n'enregistre rien deux fois. */
    key() {
      const v = raw("form_key");
      if (!/^[0-9a-f-]{36}$/.test(v)) throw new UserError("Rechargez la page, puis recommencez.");
      return v;
    },
    file: (k: string) => fd.get(k),
  };
}
