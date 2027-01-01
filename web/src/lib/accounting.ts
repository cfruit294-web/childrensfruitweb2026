import "server-only";
import { audit } from "@/lib/audit";
import { one, q, type Q } from "@/lib/db";
import { UserError } from "@/lib/errors";
import { formatMoney } from "@/lib/money";
import type { User } from "@/lib/permissions";
import { nextNumber } from "@/lib/settings";

export type Account = { id: number; code: string; name: string; type: "asset" | "liability" | "equity" | "income" | "expense"; is_money: boolean; currency: string | null; system_key: string | null; active: boolean };
type Kind = "donation" | "income" | "expense" | "opening" | "transfer" | "fund_transfer" | "adjustment" | "manual" | "reversal";
type Line = { account: number; project?: number | null; debit?: number; credit?: number };
type Entry = { date: string; description: string; kind: Kind; currency: string; key: string; lines: Line[]; fileId?: string | null; reversalOf?: number; /** Accepte un solde négatif (correction d'une réalité constatée). */ force?: boolean };

export const today = () => new Date().toISOString().slice(0, 10); // Abidjan = UTC

/** Une seule écriture à la fois : les contrôles de solde ne peuvent pas se croiser. */
export const lockBooks = (run: Q) => run("select pg_advisory_xact_lock(20260001)::text");

/** Relie les écritures de cette transaction à la demande signée. La base le contrôle à la fin. */
export const linkApproval = (run: Q, id: number) => run("select set_config('cf.approval', $1, true)", [String(id)]);

export async function getAccount(run: Q, id: number, check: "money" | "income" | "expense" | "any", currency?: string): Promise<Account> {
  const a = await one<Account>("select * from accounts where id = $1", [id], run);
  if (!a || !a.active) throw new UserError("Ce compte n'existe pas ou n'est plus actif.");
  if (check === "money" ? !a.is_money : check !== "any" && a.type !== check) throw new UserError(`Le compte « ${a.name} » ne convient pas à cette opération.`);
  if (currency && a.is_money && a.currency !== currency) throw new UserError(`Le compte « ${a.name} » est en ${a.currency}, et l'opération en ${currency}. Créez d'abord un compte d'argent dans cette devise.`);
  return a;
}
export async function systemAccount(run: Q, key: string): Promise<number> {
  return (await one<{ id: number }>("select id from accounts where system_key = $1", [key], run))!.id;
}
export const generalFund = async (run: Q = q) => (await one<{ id: number }>("select id from projects where is_general", [], run))!.id;

export const accountBalance = async (run: Q, account: number, asOf = "9999-12-31") =>
  (await one<{ b: number }>("select coalesce(sum(l.debit - l.credit), 0)::bigint b from journal_lines l join journal_entries e on e.id = l.entry_id where l.account_id = $1 and e.entry_date <= $2::date", [account, asOf], run))!.b;
export const fundBalance = async (run: Q, project: number, currency: string) =>
  (await one<{ b: number }>("select coalesce(sum(l.credit - l.debit), 0)::bigint b from journal_lines l join journal_entries e on e.id = l.entry_id join accounts a on a.id = l.account_id where l.project_id = $1 and e.currency = $2 and not a.is_money", [project, currency], run))!.b;

/** Écrit au journal. La base refuse une écriture déséquilibrée, un doublon et un mois clos. */
export async function post(run: Q, user: User, e: Entry): Promise<number> {
  await lockBooks(run);
  if (e.date > today()) throw new UserError("La date ne peut pas être dans le futur.");
  if (e.date < "2000-01-01") throw new UserError("Vérifiez la date.");
  const n = await nextNumber(run, `journal-${e.date.slice(0, 4)}`);
  const number = `J-${e.date.slice(0, 4)}-${String(n).padStart(6, "0")}`;
  const row = await one<{ id: number }>(
    "insert into journal_entries (number, entry_date, description, kind, currency, source_key, reversal_of, file_id, created_by, approval_id) values ($1, $2::date, $3, $4, $5, $6, $7, $8::uuid, $9, nullif(current_setting('cf.approval', true), '')::bigint) returning id",
    [number, e.date, e.description, e.kind, e.currency, e.key, e.reversalOf ?? null, e.fileId ?? null, user.id], run,
  );
  for (const l of e.lines) {
    await run("insert into journal_lines (entry_id, account_id, project_id, debit, credit) values ($1, $2, $3, $4, $5)", [row!.id, l.account, l.project ?? null, l.debit ?? 0, l.credit ?? 0]);
  }
  if (!e.force) await checkFunds(run, e);
  await audit(run, user, "Écriture enregistrée", "journal", row!.id, null, { number, date: e.date, kind: e.kind, currency: e.currency, amount: e.lines.reduce((s, l) => s + (l.debit ?? 0), 0) });
  return row!.id;
}

/** L'argent réservé à un projet ne finance jamais autre chose sans décision explicite. */
async function checkFunds(run: Q, e: Entry) {
  for (const l of e.lines.filter((l) => l.credit)) {
    const a = await one<Account>("select * from accounts where id = $1", [l.account], run);
    if (!a?.is_money) continue;
    const left = await accountBalance(run, a.id);
    if (left < 0) throw new UserError(`Solde insuffisant sur « ${a.name} » : il manque ${formatMoney(-left, e.currency)}.`);
  }
  for (const id of new Set(e.lines.filter((l) => l.debit && l.project).map((l) => l.project!))) {
    const left = await fundBalance(run, id, e.currency);
    if (left >= 0) continue;
    const p = await one<{ name: string }>("select name from projects where id = $1", [id], run);
    throw new UserError(`Le fonds « ${p?.name} » n'a pas assez d'argent : il manque ${formatMoney(-left, e.currency)}. Choisissez un autre fonds, ou faites d'abord un transfert entre fonds.`);
  }
}

/** Corrige sans effacer : une écriture inverse, liée à la première. */
export async function reverse(run: Q, user: User, entryId: number, reason: string, date = today()): Promise<number> {
  await lockBooks(run);
  const e = await one<{ id: number; number: string; kind: Kind; currency: string; description: string }>("select id, number, kind, currency, description from journal_entries where id = $1", [entryId], run);
  if (!e) throw new UserError("Écriture introuvable.");
  if (e.kind === "reversal") throw new UserError("Une contre-écriture ne s'annule pas.");
  if (await one("select 1 from journal_entries where reversal_of = $1", [entryId], run)) throw new UserError("Cette écriture est déjà annulée.");
  const lines = await run<{ account_id: number; project_id: number | null; debit: number; credit: number }>("select * from journal_lines where entry_id = $1 order by id", [entryId]);
  return post(run, user, {
    date, kind: "reversal", currency: e.currency, key: `reversal:${entryId}`, reversalOf: entryId, force: true,
    description: `Annulation de ${e.number} : ${reason}`,
    lines: lines.map((l) => ({ account: l.account_id, project: l.project_id, debit: l.credit, credit: l.debit })),
  });
}

export const listAccounts = (where = "true") => q<Account>(`select * from accounts where ${where} order by code`);
export type Project = { id: number; slug: string; name: string; description: string; /** Vide : le français s'affiche. */ name_en: string; description_en: string; icon: string; restricted: boolean; is_general: boolean; public: boolean; status: "active" | "paused" | "closed"; budget: number; budget_currency: string; position: number };
export const listProjects = (where = "true") => q<Project>(`select * from projects where ${where} order by position, id`);

export type FundRow = { project_id: number; currency: string; received: number; spent: number; balance: number; donors: number };
/** Reçu, dépensé et disponible, par fonds et par devise. */
export const fundSummary = () => q<FundRow>(`
  select l.project_id, e.currency,
    sum(case when a.type = 'income' then l.credit - l.debit else 0 end)::bigint received,
    sum(case when a.type = 'expense' then l.debit - l.credit else 0 end)::bigint spent,
    sum(l.credit - l.debit)::bigint balance,
    (select count(distinct d.donor_id) from donations d where d.project_id = l.project_id and d.status = 'verified' and d.received_currency = e.currency)::int donors
  from journal_lines l join journal_entries e on e.id = l.entry_id join accounts a on a.id = l.account_id
  where not a.is_money group by l.project_id, e.currency order by e.currency = 'XOF' desc, e.currency`);
