import "server-only";
import { accountBalance, fundBalance, generalFund, getAccount, lockBooks, post, reverse, systemAccount, today, type Account, type Project } from "@/lib/accounting";
import { membersWith } from "@/lib/access";
import { audit } from "@/lib/audit";
import { newToken, trackingPath } from "@/lib/auth";
import { one, type Q } from "@/lib/db";
import type { ExpenseStatus } from "@/lib/donation-labels";
import { cancelDonation, lockDonation, verify } from "@/lib/donations";
import { UserError } from "@/lib/errors";
import type { reader } from "@/lib/form";
import { REPORT_KINDS, type MemberReportKind } from "@/lib/member-reports";
import { getYear, monthsOf, type Year } from "@/lib/fiscal";
import { formatMoney } from "@/lib/money";
import { notifyDonor, notifyMember, notifyStaff } from "@/lib/notify";
import type { User } from "@/lib/permissions";
import { getSetting, nextNumber } from "@/lib/settings";
import { formatDate } from "@/lib/site";
import { applyImport, plannedImport } from "@/lib/workbook";

// Toutes les opérations qui changent les comptes ou ce que le public et les membres voient de l'argent.
// Elles ne s'exécutent que par une demande signée trois fois : voir lib/approvals.ts.
export type Args = (string | number | boolean | null)[];
/** user : l'auteur de la demande. by : la dernière signature. */
type Operation = { title: string; run: (run: Q, user: User, args: Args, f: ReturnType<typeof reader>, file: string | null, by: User) => Promise<string>; facts?: (run: Q, args: Args) => Promise<[string, string][]> };

export async function activeProject(run: Q, id: number) {
  const p = await one<Project>("select * from projects where id = $1 and status <> 'closed'", [id], run);
  if (!p) throw new UserError("Ce fonds n'existe pas ou est fermé.");
  return p;
}
const ICONS = ["heart", "book", "child", "youth", "film", "calendar", "live", "gift"] as const;
export type Expense = { id: number; ref: string; description: string; amount: number; currency: string; account_id: number; project_id: number; status: ExpenseStatus; file_id: string | null; entry_id: number | null };
export async function lockExpense(run: Q, id: number, from: ExpenseStatus[]) {
  const x = await one<Expense>("select * from expenses where id = $1 for update", [id], run);
  if (!x) throw new UserError("Dépense introuvable.");
  if (!from.includes(x.status)) throw new UserError("Cette dépense a déjà changé d'état. Rechargez la page.");
  return x;
}
export async function needDocument(run: Q, x: { amount: number; currency: string; file_id: string | null }) {
  const { documentFrom } = await getSetting("expenses", run);
  // Le seuil est fixé en FCFA ; dans une autre devise, la pièce est toujours demandée.
  if (documentFrom !== null && !x.file_id && (x.currency !== "XOF" || x.amount >= documentFrom)) throw new UserError("Ajoutez la facture ou le reçu : il est obligatoire pour cette dépense.");
}
export async function writeMethod(run: Q, user: User, by: User, id: number | null, f: ReturnType<typeof reader>): Promise<string> {
  const active = f.checked("active"), currency = f.raw("currency");
  const m = { name: f.text("name", "Nom", { max: 80, required: true }), description: f.text("description", "Description"), country: f.text("country", "Pays", { max: 80 }), recipient: f.text("recipient", "Bénéficiaire", { max: 120 }), identifier: f.text("identifier", "Numéro", { max: 80 }), instructions: f.text("instructions", "Instructions", { max: 1000 }), account: f.optionalId("account_id") };
  if (active && !m.recipient) throw new UserError("Avant d'activer ce moyen de paiement, indiquez le nom du bénéficiaire.");
  if (active && !m.account) throw new UserError("Avant d'activer ce moyen de paiement, choisissez le compte qui reçoit l'argent.");
  if (m.account) await getAccount(run, m.account, "money", currency);
  const before = id ? await one<object>("select * from payment_methods where id = $1 for update", [id], run) : null;
  if (id && !before) throw new UserError("Moyen de paiement introuvable.");
  const values = [m.name, m.description, m.country, currency, m.recipient, m.identifier, m.instructions, m.account, active, active ? by.id : null];
  const row = id
    ? await one<{ id: number }>("update payment_methods set name=$1, description=$2, country=$3, currency=$4, recipient=$5, identifier=$6, instructions=$7, account_id=$8, active=$9, approved_by=$10::bigint, approved_at=case when $9 then now() end where id=$11 returning id", [...values, id], run)
    : await one<{ id: number }>("insert into payment_methods (name, description, country, currency, recipient, identifier, instructions, account_id, active, approved_by, approved_at) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::bigint, case when $9 then now() end) returning id", values, run);
  await audit(run, user, id ? "Moyen de paiement modifié" : "Moyen de paiement créé", "payment_method", row!.id, before, { ...m, currency, active });
  // Un numéro détourné serait grave : les super administrateurs sont prévenus de chaque changement.
  if (active) await notifyStaff(run, "settings.manage", { title: "Moyen de paiement affiché ou modifié", body: `${m.name}, ${m.identifier || "sans numéro"}, au nom de ${m.recipient}. Par ${user.name}. Contrôlez ces informations.`, link: "/gestion/moyens-paiement" });
  if (active && !(before as { active?: boolean } | null)?.active) {
    // Les donateurs en attente apprennent que les instructions sont disponibles.
    const waiting = await run<{ id: number; ref: string; user_id: number | null; email: string }>("select id, ref, user_id, email from donations where status in ('pending','info_requested') and currency = $1 and not exists (select 1 from notifications n where n.donation_id = donations.id and n.title = 'Les moyens de paiement sont disponibles')", [currency]);
    for (const d of waiting) await notifyDonor(run, d, (say) => ({ title: say("Les moyens de paiement sont disponibles", "The payment methods are available"), body: say(`Référence : ${d.ref}. Ouvrez votre page de suivi pour les voir.`, `Reference: ${d.ref}. Open your tracking page to see them.`), link: trackingPath(d.ref) }));
  }
  return active ? "Moyen de paiement affiché." : "Moyen de paiement enregistré, non affiché.";
}
const nameOf = async (run: Q, table: "accounts" | "projects", id: unknown): Promise<[string, string][]> => (id === null ? [["Opération", "Création"]] : [["Élément modifié", (await one<{ name: string }>(`select name from ${table} where id = $1`, [Number(id)], run))?.name ?? "Introuvable"]]);
const entryFacts = async (run: Q, id: unknown): Promise<[string, string][]> => {
  const e = await one<{ number: string; entry_date: string; description: string; currency: string; amount: number }>("select e.number, e.entry_date, e.description, e.currency, (select sum(debit)::bigint from journal_lines where entry_id = e.id) amount from journal_entries e where e.id = $1", [Number(id)], run);
  return e ? [["Écriture", e.number], ["Date de l'écriture", e.entry_date], ["Description", e.description], ["Montant", formatMoney(e.amount, e.currency)]] : [];
};
const expenseFacts = async (run: Q, id: unknown): Promise<[string, string][]> => {
  const x = await one<{ ref: string; description: string; amount: number; currency: string; supplier: string; responsible: string; category: string; project: string; expense_date: string; notes: string }>("select x.*, a.name category, p.name project from expenses x join accounts a on a.id = x.account_id join projects p on p.id = x.project_id where x.id = $1", [Number(id)], run);
  return x ? [["Dépense", x.ref], ["Date", x.expense_date], ["Description", x.description], ["Montant", formatMoney(x.amount, x.currency)], ["Fournisseur", x.supplier], ["Responsable", x.responsible], ["Catégorie", x.category], ["Fonds", x.project], ...(x.notes ? [["Notes", x.notes] as [string, string]] : [])] : [];
};

// Le don reste verrouillé jusqu'à la fin de la demande : une preuve envoyée au même moment attend, puis est refusée.
const donationFacts = async (run: Q, id: unknown): Promise<[string, string][]> => {
  const d = await lockDonation(run, Number(id));
  return [["Don", d.ref], ["Donateur", d.organization ? `${d.name}, ${d.organization}` : d.name], ["Montant annoncé", formatMoney(d.amount, d.currency)], ["Projet", d.project], ...(d.receipt_number ? [["Montant reçu", formatMoney(d.received_amount!, d.received_currency!)], ["Décharge", d.receipt_number]] as [string, string][] : [])];
};

const LIST = {
  donation: { title: "Réception d'un don", facts: (run, args) => donationFacts(run, args[0]), run: async (run, user, args, f, _file, by) => {
    if (!f.checked("received")) throw new UserError("Confirmez d'abord que l'argent est réellement arrivé.");
    const currency = f.raw("currency");
    await verify(run, user, Number(args[0]), {
      amount: f.amount("amount", currency, "Montant reçu"), currency, date: f.date("date", "Date de réception"), accountId: f.id("account_id", "Compte qui a reçu l'argent"),
      channel: f.text("channel", "Moyen de paiement", { max: 80, required: true }), txRef: f.text("tx_ref", "Référence de la transaction", { max: 80 }),
    }, by);
    return "Don vérifié, écriture enregistrée et décharge numérotée.";
  } },
  donation_cancel: { title: "Annulation d'un don vérifié", facts: (run, args) => donationFacts(run, args[0]), run: async (run, user, args, f) => {
    if ((await lockDonation(run, Number(args[0]))).status !== "verified") throw new UserError("Ce don a déjà changé d'état. Rechargez la page.");
    await cancelDonation(run, user, Number(args[0]), f.text("reason", "Motif", { max: 500, required: true }));
    return "Don annulé par une contre-écriture. La décharge n'est plus valable.";
  } },
  income: { title: "Recette", run: async (run, user, _a, f, file) => {
    const currency = f.raw("currency"), amount = f.amount("amount", currency), date = f.date("date", "Date"), description = f.text("description", "Description", { max: 200, required: true }), txRef = f.text("tx_ref", "Référence", { max: 80 });
    const category = await getAccount(run, f.id("account_id", "Catégorie"), "income"), money = await getAccount(run, f.id("money_account_id", "Compte"), "money", currency), project = await activeProject(run, f.id("project_id", "Fonds"));
    await lockBooks(run);
    if (txRef && (await one("select 1 from donations where status = 'verified' and account_id = $1 and lower(tx_ref) = lower($2) union all select 1 from incomes i where i.money_account_id = $1 and lower(i.tx_ref) = lower($2) and not exists (select 1 from journal_entries r where r.reversal_of = i.entry_id)", [money.id, txRef], run))) throw new UserError("Cette transaction est déjà enregistrée. L'ajouter la compterait deux fois.");
    const entry = await post(run, user, { date, kind: "income", currency, key: `income:${f.key()}`, description, fileId: file, lines: [{ account: money.id, debit: amount }, { account: category.id, project: project.id, credit: amount }] });
    const ref = `REC-${date.slice(0, 4)}-${String(await nextNumber(run, `income-${date.slice(0, 4)}`)).padStart(5, "0")}`;
    const row = await one<{ id: number }>("insert into incomes (ref, income_date, description, amount, currency, account_id, money_account_id, project_id, donor_id, tx_ref, notes, file_id, entry_id, created_by) values ($1,$2::date,$3,$4,$5,$6,$7,$8,$9::bigint,$10,$11,$12::uuid,$13,$14) returning id", [ref, date, description, amount, currency, category.id, money.id, project.id, f.optionalId("donor_id"), txRef, f.text("notes", "Notes", { max: 1000 }), file, entry, user.id], run);
    await audit(run, user, "Recette enregistrée", "income", row!.id, null, { ref, amount, currency, fund: project.name });
    return "Recette enregistrée.";
  } },
  opening: { title: "Solde d'ouverture", run: async (run, user, _a, f) => {
    const account = await getAccount(run, f.id("account_id", "Compte"), "money"), project = await activeProject(run, f.id("project_id", "Fonds")), amount = f.amount("amount", account.currency!);
    const id = await post(run, user, { date: f.date("date", "Date"), kind: "opening", currency: account.currency!, key: `opening:${f.key()}`, description: `Solde d'ouverture, ${account.name}`, lines: [{ account: account.id, debit: amount }, { account: await systemAccount(run, "opening"), project: project.id, credit: amount }] });
    await audit(run, user, "Solde d'ouverture enregistré", "journal", id);
    return "Solde d'ouverture enregistré.";
  } },
  transfer: { title: "Transfert entre comptes", run: async (run, user, _a, f) => {
    const date = f.date("date", "Date"), from = await getAccount(run, f.id("from_id", "Compte de départ"), "money"), to = await getAccount(run, f.id("to_id", "Compte d'arrivée"), "money");
    if (from.id === to.id) throw new UserError("Choisissez deux comptes différents.");
    const amount = f.amount("amount", from.currency!, "Montant envoyé"), note = f.text("reason", "Motif", { max: 200, required: true }), description = `${from.name} → ${to.name} : ${note}`, key = f.key();
    if (from.currency === to.currency) {
      await post(run, user, { date, kind: "transfer", currency: from.currency!, key: `transfer:${key}`, description, lines: [{ account: to.id, debit: amount }, { account: from.id, credit: amount }] });
      return "Transfert enregistré.";
    }
    // Deux devises : une écriture par devise, reliées par le compte de change. Le taux est écrit dans le journal.
    const received = f.amount("received", to.currency!, "Montant reçu après change"), project = (await activeProject(run, f.optionalId("project_id") ?? (await generalFund(run)))).id, exchange = await systemAccount(run, "exchange");
    const text = `${description} (change : ${formatMoney(amount, from.currency!)} = ${formatMoney(received, to.currency!)})`;
    await post(run, user, { date, kind: "transfer", currency: from.currency!, key: `transfer:${key}:1`, description: text, lines: [{ account: exchange, project, debit: amount }, { account: from.id, credit: amount }] });
    await post(run, user, { date, kind: "transfer", currency: to.currency!, key: `transfer:${key}:2`, description: text, lines: [{ account: to.id, debit: received }, { account: exchange, project, credit: received }] });
    return "Change enregistré, avec son taux.";
  } },
  fund_transfer: { title: "Transfert entre fonds", run: async (run, user, _a, f) => {
    const currency = f.raw("currency"), amount = f.amount("amount", currency), from = await activeProject(run, f.id("from_id", "Fonds de départ")), to = await activeProject(run, f.id("to_id", "Fonds d'arrivée")), reason = f.text("reason", "Justification", { max: 500, required: true });
    if (from.id === to.id) throw new UserError("Choisissez deux fonds différents.");
    if (from.restricted && !f.checked("agree")) throw new UserError(`L'argent du fonds « ${from.name} » est réservé. Confirmez que les donateurs ou la direction ont donné leur accord.`);
    if ((await fundBalance(run, from.id, currency)) < amount) throw new UserError(`Le fonds « ${from.name} » n'a pas assez d'argent.`);
    const account = await systemAccount(run, "fund_transfer");
    const id = await post(run, user, { date: today(), kind: "fund_transfer", currency, key: `fund:${f.key()}`, description: `${from.name} → ${to.name} : ${reason}`, lines: [{ account, project: from.id, debit: amount }, { account, project: to.id, credit: amount }] });
    await audit(run, user, "Transfert entre fonds", "journal", id, null, { from: from.name, to: to.name, amount, currency, reason, restricted: from.restricted });
    return "Transfert entre fonds enregistré.";
  } },
  reconcile: { title: "Rapprochement", run: async (run, user, _a, f) => {
    const account = await getAccount(run, f.id("account_id", "Compte"), "money"), date = f.date("date", "Date du relevé"), actual = f.amount("actual", account.currency!, "Solde réel", 0);
    await lockBooks(run);
    const book = await accountBalance(run, account.id, date), diff = actual - book, explanation = f.text("explanation", "Explication", { max: 500, required: diff !== 0 });
    let entry: number | null = null;
    if (diff && f.checked("adjust")) {
      const project = (await activeProject(run, f.optionalId("project_id") ?? (await generalFund(run)))).id, gap = await systemAccount(run, "difference"), size = Math.abs(diff);
      entry = await post(run, user, { date, kind: "adjustment", currency: account.currency!, key: `reconcile:${f.key()}`, force: true, description: `Écart constaté sur ${account.name} : ${explanation}`, lines: diff > 0 ? [{ account: account.id, debit: size }, { account: gap, project, credit: size }] : [{ account: gap, project, debit: size }, { account: account.id, credit: size }] });
    }
    const row = await one<{ id: number }>("insert into reconciliations (account_id, as_of, book_balance, actual_balance, explanation, entry_id, created_by) values ($1, $2::date, $3, $4, $5, $6::bigint, $7) returning id", [account.id, date, book, actual, explanation, entry, user.id], run);
    await audit(run, user, "Rapprochement enregistré", "reconciliation", row!.id, null, { account: account.name, date, book, actual, adjusted: Boolean(entry) });
    return diff === 0 ? "Les comptes sont justes : aucun écart." : `Écart de ${diff > 0 ? "+" : "−"}${formatMoney(Math.abs(diff), account.currency!)} enregistré${entry ? " et ajusté" : ", sans ajustement"}.`;
  } },
  manual: { title: "Écriture manuelle", run: async (run, user, _a, f, file) => {
    const currency = f.raw("currency"), debit = await getAccount(run, f.id("debit_id", "Compte débité"), "any", currency), credit = await getAccount(run, f.id("credit_id", "Compte crédité"), "any", currency), project = await activeProject(run, f.id("project_id", "Fonds")), amount = f.amount("amount", currency);
    if (debit.id === credit.id) throw new UserError("Choisissez deux comptes différents.");
    await post(run, user, { date: f.date("date", "Date"), kind: "manual", currency, key: `manual:${f.key()}`, description: f.text("description", "Description", { max: 200, required: true }), fileId: file, lines: [{ account: debit.id, project: debit.is_money ? null : project.id, debit: amount }, { account: credit.id, project: credit.is_money ? null : project.id, credit: amount }] });
    return "Écriture enregistrée.";
  } },
  reversal: { title: "Annulation d'une écriture", facts: (run, args) => entryFacts(run, args[0]), run: async (run, user, args, f) => {
    const id = Number(args[0]);
    const e = await one<{ kind: string }>("select kind from journal_entries where id = $1", [id], run);
    if (e?.kind === "donation") throw new UserError("Annulez ce don depuis sa fiche : la décharge doit être annulée en même temps.");
    if (e?.kind === "expense") throw new UserError("Annulez cette dépense depuis sa fiche.");
    const pair = await one<{ key: string }>("select left(source_key, -2) key from journal_entries where id = $1 and kind = 'transfer' and source_key ~ ':[12]$'", [id], run);
    const ids = pair ? await run<{ id: number }>("select id from journal_entries where source_key in ($1::text || ':1', $1::text || ':2') order by id", [pair.key]) : [{ id }];
    for (const x of ids) await reverse(run, user, x.id, f.text("reason", "Motif", { max: 500, required: true }));
    return "Écriture annulée par une contre-écriture.";
  } },
  period: { title: "Clôture ou réouverture d'un mois", facts: async (_, args) => [["Mois", String(args[0]).slice(0, 7)], ["Action", args[1] === true ? "Clôturer" : "Rouvrir"]], run: async (run, user, args, f) => {
    const month = String(args[0]), close = args[1] === true;
    if (!/^\d{4}-(0[1-9]|1[0-2])-01$/.test(month) || month > today()) throw new UserError("Mois incorrect.");
    if (close && month.slice(0, 7) === today().slice(0, 7)) throw new UserError("Le mois en cours ne peut pas encore être clôturé.");
    await lockBooks(run);
    if (!close && (await one("select 1 from fiscal_years where status = 'closed' and $1::date between starts_on and ends_on", [month], run))) throw new UserError("Ce mois est dans un exercice clôturé. Rouvrez d'abord l'exercice.");
    if (close) await run("insert into closed_periods (month, closed_by) values ($1::date, $2) on conflict do nothing", [month, user.id]);
    else await run("delete from closed_periods where month = $1::date", [month]);
    await audit(run, user, close ? "Mois clôturé" : "Mois rouvert", "period", month.slice(0, 7), null, close ? null : { reason: f.text("reason", "Motif", { max: 500, required: true }) });
    return close ? "Mois clôturé." : "Mois rouvert.";
  } },
  year_close: { title: "Clôture ou réouverture d'un exercice", facts: async (run, args) => { const y = await getYear(Number(args[0]), run); return [["Exercice", y.name], ["Période", `du ${formatDate(y.starts_on)} au ${formatDate(y.ends_on)}`], ["Action", args[1] === true ? "Clôturer" : "Rouvrir"]]; }, run: async (run, user, args, f) => {
    await lockBooks(run);
    const y = await getYear(Number(args[0]), run), close = args[1] === true, month = JSON.stringify(monthsOf(y));
    if ((y.status === "closed") === close) throw new UserError("Cet exercice a déjà changé d'état. Rechargez la page.");
    if (close && y.ends_on >= today()) throw new UserError(`Cet exercice n'est pas terminé : il peut être clôturé après le ${formatDate(y.ends_on)}.`);
    const other = await one<Year>(close ? "select name from fiscal_years where status = 'open' and ends_on < $1::date order by starts_on limit 1" : "select name from fiscal_years where status = 'closed' and starts_on > $1::date order by starts_on desc limit 1", [y.starts_on], run);
    if (other) throw new UserError(close ? `Clôturez d'abord l'exercice « ${other.name} ».` : `Rouvrez d'abord l'exercice « ${other.name} », qui est plus récent.`);
    if (close) await run("insert into closed_periods (month, closed_by) select m::date, $2 from jsonb_array_elements_text($1::jsonb) m on conflict do nothing", [month, user.id]);
    await run("update fiscal_years set status = $2, closed_by = $3::bigint, closed_at = case when $3::bigint is not null then now() end where id = $1", [y.id, close ? "closed" : "open", close ? user.id : null]);
    if (!close) await run("delete from closed_periods where month in (select m::date from jsonb_array_elements_text($1::jsonb) m)", [month]);
    await audit(run, user, close ? "Exercice clôturé" : "Exercice rouvert", "period", y.name, null, close ? null : { reason: f.text("reason", "Motif", { max: 500, required: true }) });
    return close ? "Exercice clôturé. Plus aucune écriture ne peut y entrer." : "Exercice rouvert.";
  } },
  import: { title: "Import du fichier Excel", facts: async (run, args) => {
    const p = await plannedImport(run, args), sum = [...new Set(p.entries.map((e) => e.currency))].map((c) => formatMoney(p.entries.filter((e) => e.currency === c && !e.reverses).reduce((s, e) => s + e.lines.reduce((n, l) => n + l.debit, 0), 0), c));
    return [["Exercice", p.year.name], ["Écritures à ajouter", String(p.added)], ["Écritures à corriger", String(p.corrected)], ["Total des écritures ajoutées et corrigées", sum.join(" et ")]];
  }, run: (run, user, args) => applyImport(run, user, args) },
  account: { title: "Plan comptable", facts: (run, args) => nameOf(run, "accounts", args[0]), run: async (run, user, args, f) => {
    const id = args[0] === null ? null : Number(args[0]);
    const a = { code: f.text("code", "Code", { max: 12, required: true }), name: f.text("name", "Nom", { max: 100, required: true }), active: f.checked("active") };
    if (id) {
      const before = await one<Account>("select * from accounts where id = $1 for update", [id], run);
      if (!before) throw new UserError("Compte introuvable.");
      if (!a.active && before.system_key && !before.is_money) throw new UserError("Ce compte est utilisé par le système : il reste actif.");
      if (!a.active && before.is_money && (await accountBalance(run, id)) !== 0) throw new UserError("Ce compte contient encore de l'argent. Transférez-le avant de désactiver le compte.");
      await run("update accounts set code = $2, name = $3, active = $4 where id = $1", [id, a.code, a.name, a.active]);
      await audit(run, user, "Compte modifié", "account", id, before, a);
      return "Compte enregistré.";
    }
    const type = f.pick("type", "Type", ["money", "asset", "liability", "income", "expense", "equity"] as const), isMoney = type === "money", currency = isMoney ? f.raw("currency") : null;
    const row = await one<{ id: number }>("insert into accounts (code, name, type, is_money, currency) values ($1, $2, $3, $4, $5) returning id", [a.code, a.name, isMoney ? "asset" : type, isMoney, currency], run);
    await audit(run, user, "Compte créé", "account", row!.id, null, { ...a, type, currency });
    return "Compte enregistré.";
  } },
  project: { title: "Projet ou fonds", facts: (run, args) => nameOf(run, "projects", args[0]), run: async (run, user, args, f) => {
    const id = args[0] === null ? null : Number(args[0]);
    const currency = f.raw("budget_currency") || "XOF";
    const p = { name: f.text("name", "Nom", { max: 100, required: true }), description: f.text("description", "Description", { max: 400 }), name_en: f.text("name_en", "Nom en anglais", { max: 100 }), description_en: f.text("description_en", "Description en anglais", { max: 400 }), icon: f.pick("icon", "Icône", ICONS), restricted: f.checked("restricted"), public: f.checked("public"), status: f.pick("status", "État", ["active", "paused", "closed"] as const), budget: f.raw("budget") ? f.amount("budget", currency, "Budget", 0) : 0, position: Number(f.raw("position")) || 0 };
    const before = id ? await one<Project>("select * from projects where id = $1 for update", [id], run) : null;
    if (id && !before) throw new UserError("Projet introuvable.");
    if (before?.is_general && (p.status !== "active" || p.restricted)) throw new UserError("Le fonds général reste actif et non réservé.");
    if (before?.restricted && !p.restricted && (await one("select 1 from journal_lines where project_id = $1", [id], run))) throw new UserError("Ce fonds a déjà reçu de l'argent réservé : il doit le rester.");
    const slug = `${p.name.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 50)}-${newToken().slice(0, 4).toLowerCase()}`;
    const values = [p.name, p.description, p.icon, p.restricted, p.public, p.status, p.budget, currency, Math.trunc(p.position), p.name_en, p.description_en];
    const row = id
      ? await one<{ id: number }>("update projects set name=$1, description=$2, icon=$3, restricted=$4, public=$5, status=$6, budget=$7, budget_currency=$8, position=$9, name_en=$10, description_en=$11 where id=$12 returning id", [...values, id], run)
      : await one<{ id: number }>("insert into projects (name, description, icon, restricted, public, status, budget, budget_currency, position, name_en, description_en, slug) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) returning id", [...values, slug], run);
    await audit(run, user, id ? "Projet modifié" : "Projet créé", "project", row!.id, before ?? null, p);
    return "Projet enregistré.";
  } },
  method: { title: "Moyen de paiement affiché aux donateurs", run: (run, user, args, f, _file, by) => writeMethod(run, user, by, args[0] === null ? null : Number(args[0]), f), facts: async (run, args) => {
    const m = args[0] === null ? undefined : await one<{ name: string; identifier: string; recipient: string }>("select name, identifier, recipient from payment_methods where id = $1", [Number(args[0])], run);
    return m ? [["Actuellement", `${m.name}, ${m.identifier || "sans numéro"}, ${m.recipient || "sans bénéficiaire"}`]] : [["Opération", "Création"]];
  } },
  expense: { title: "Dépense", facts: (run, args) => expenseFacts(run, args[0]), run: async (run, user, args, _f, _file, by) => {
    const id = Number(args[0]), x = await lockExpense(run, id, ["submitted"]);
    await run("update expenses set status = 'approved', status_note = '', approved_by = $2, approved_at = now() where id = $1", [id, by.id]);
    await audit(run, by, "Dépense approuvée", "expense", id, { status: x.status }, { status: "approved" });
    await notifyStaff(run, "expenses.pay", { title: "Dépense à payer", body: `${x.ref}, ${formatMoney(x.amount, x.currency)}`, link: `/gestion/depenses/${id}` });
    return "Dépense approuvée : elle peut être payée.";
  } },
  expense_cancel: { title: "Annulation d'une dépense payée", facts: (run, args) => expenseFacts(run, args[0]), run: async (run, user, args, f) => {
    const id = Number(args[0]), x = await lockExpense(run, id, ["paid"]), reason = f.text("reason", "Motif", { max: 500, required: true });
    await reverse(run, user, x.entry_id!, reason);
    await run("update expenses set status = 'cancelled', status_note = $2 where id = $1", [id, reason]);
    await audit(run, user, "Dépense annulée", "expense", id, { status: x.status }, { status: "cancelled", reason });
    return "Dépense annulée par une contre-écriture.";
  } },
  report: { title: "Publication d'un rapport", facts: async (run, args) => {
    const r = await one<{ title: string; kind: MemberReportKind; date_from: string; date_to: string }>("select title, kind, date_from, date_to from published_reports where id = $1", [Number(args[0])], run);
    return r ? [["Rapport", r.title], ["Type", REPORT_KINDS[r.kind]], ["Période", `du ${r.date_from} au ${r.date_to}`]] : [];
  }, run: async (run, user, args, _f, _file, by) => {
    const id = Number(args[0]), r = await one<{ kind: MemberReportKind; title: string; status: string }>("select kind, title, status from published_reports where id = $1 for update", [id], run);
    if (r?.status !== "draft") throw new UserError("Ce rapport a déjà changé d'état. Rechargez la page.");
    await run("update published_reports set status = 'published', published_at = now(), published_by = $2 where id = $1", [id, by.id]);
    await audit(run, by, "Rapport publié", "member_report", id, { status: r.status }, { status: "published" });
    for (const u of await membersWith(run, r.kind)) await notifyMember(run, u, (say) => ({ title: say(`Nouveau ${REPORT_KINDS[r.kind].toLowerCase()}`, r.kind === "finance" ? "New financial report" : "New activity report"), body: r.title, link: `/espace/rapports/${id}` }));
    return "Rapport publié pour les membres autorisés.";
  } },
} satisfies Record<string, Operation>;
export type OpId = keyof typeof LIST;
export const OPERATIONS: Record<OpId, Operation> = LIST;
