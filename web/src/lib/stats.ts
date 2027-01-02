import "server-only";
import { today } from "@/lib/accounting";
import { one, q } from "@/lib/db";
import type { DonationStatus } from "@/lib/donation-labels";
import { addMonths, buckets, type Period } from "@/lib/period";

// Chiffres du tableau de bord. Tous viennent de la base ; une devise n'est jamais additionnée à une autre.
export type Sum = { currency: string; amount: number };
/** Le franc CFA d'abord. */
const first = (column: string) => `order by ${column} = 'XOF' desc, ${column}`;
const OPEN = "('pending','info_requested','proof_submitted','proof_rejected')";
const LINES = "from journal_lines l join journal_entries e on e.id = l.entry_id join accounts a on a.id = l.account_id left join projects p on p.id = l.project_id";

export async function giftStats({ from, to, before }: Period) {
  const sums = (a: string, b: string) => q<Sum & { n: number }>(`select received_currency currency, sum(received_amount)::bigint amount, count(*)::int n from donations where status = 'verified' and received_on between $1::date and $2::date group by 1 ${first("received_currency")}`, [a, b]);
  const [received, previous, promised, counts] = await Promise.all([
    sums(from, to), sums(before.from, before.to),
    q<Sum & { n: number }>(`select currency, sum(amount)::bigint amount, count(*)::int n from donations where status in ${OPEN} group by 1 ${first("currency")}`),
    one<Record<"proofs" | "signing" | "pdf", number>>(`select (select count(*) from donations where status = 'proof_submitted')::int proofs, (select count(*) from approvals where op = 'donation' and status in ('prepared','submitted','confirmed'))::int signing, (select count(*) from receipts where file_id is null and revoked_at is null)::int pdf`),
  ]);
  return { received, previous, promised, ...counts! };
}
export const donorStats = async ({ from, to }: Period) => (await one<Record<"total" | "active" | "fresh" | "accounts" | "waiting", number>>(`select (select count(*) from donors)::int total,
  (select count(distinct donor_id) from donations where status = 'verified' and received_on > $3::date - interval '12 months')::int active,
  (select count(*) from donors where created_at >= $1::date and created_at < $2::date + 1)::int fresh,
  (select count(*) from users where role = 'partner' and active)::int accounts, (select count(*) from users where role in ('partner','volunteer') and active and approved_at is null)::int waiting`, [from, to, today()]))!;
export const projectStats = async () => (await one<Record<"total" | "active" | "paused" | "closed", number>>("select count(*)::int total, count(*) filter (where status = 'active')::int active, count(*) filter (where status = 'paused')::int paused, count(*) filter (where status = 'closed')::int closed from projects"))!;

export async function bookStats({ from, to, before }: Period) {
  const flow = (a: string, b: string) => q<{ currency: string; income: number; expense: number }>(`select e.currency, sum(case when a.type = 'income' then l.credit - l.debit else 0 end)::bigint income, sum(case when a.type = 'expense' then l.debit - l.credit else 0 end)::bigint expense ${LINES} where a.type in ('income','expense') and e.entry_date between $1::date and $2::date group by 1 ${first("e.currency")}`, [a, b]);
  const [now, previous, cash, expenses, approvals] = await Promise.all([
    flow(from, to), flow(before.from, before.to),
    q<Sum>(`select a.currency, sum(l.debit - l.credit)::bigint amount from journal_lines l join accounts a on a.id = l.account_id where a.is_money group by 1 ${first("a.currency")}`),
    q<Sum & { status: string; n: number }>("select currency, status, count(*)::int n, sum(amount)::bigint amount from expenses where status in ('submitted','approved','rejected') group by 1, 2 order by 1"),
    one<{ n: number }>("select count(*)::int n from approvals where status in ('prepared','submitted','confirmed')"),
  ]);
  return { now, previous, cash, expenses, approvals: approvals!.n };
}
export const cashAccounts = () => q<{ id: number; code: string; name: string; currency: string; amount: number }>("select a.id, a.code, a.name, a.currency, coalesce(sum(l.debit - l.credit), 0)::bigint amount from accounts a left join journal_lines l on l.account_id = a.id where a.is_money and (a.active or l.id is not null) group by a.id order by a.code");

export type Point = { key: string; gifts: number; running: number; projects: number; net: number };
/** Le fonds général paie le fonctionnement ; les autres fonds paient les projets. */
export async function movement(from: string, to: string, currency: string): Promise<Point[]> {
  const { unit, keys } = buckets(from, to), format = unit === "day" ? "YYYY-MM-DD" : "YYYY-MM";
  const [gifts, books] = await Promise.all([
    q<{ key: string; amount: number }>(`select to_char(received_on, '${format}') as key, sum(received_amount)::bigint amount from donations where status = 'verified' and received_currency = $3 and received_on between $1::date and $2::date group by 1`, [from, to, currency]),
    q<{ key: string; running: number; projects: number; net: number }>(`select to_char(e.entry_date, '${format}') as key, sum(case when a.type = 'expense' and coalesce(p.is_general, true) then l.debit - l.credit else 0 end)::bigint running, sum(case when a.type = 'expense' and not coalesce(p.is_general, true) then l.debit - l.credit else 0 end)::bigint projects, sum(l.credit - l.debit)::bigint net ${LINES} where a.type in ('income','expense') and e.currency = $3 and e.entry_date between $1::date and $2::date group by 1`, [from, to, currency]),
  ]);
  return keys.map((key) => { const b = books.find((x) => x.key === key); return { key, gifts: gifts.find((x) => x.key === key)?.amount ?? 0, running: b?.running ?? 0, projects: b?.projects ?? 0, net: b?.net ?? 0 }; });
}
export const WINDOWS = { "1": "1 mois", "3": "3 mois", "6": "6 mois", "12": "12 mois", periode: "Période choisie" } as const;
export function chartWindow(value: unknown, period: Period) {
  const key = (typeof value === "string" && Object.hasOwn(WINDOWS, value) ? value : "12") as keyof typeof WINDOWS;
  return key === "periode" ? { key, from: period.from, to: period.to } : { key, from: addMonths(today(), 1 - Number(key)), to: today() };
}

export type Part = { name: string; amount: number; n: number };
const GROUPS = { project: "p.name", channel: "coalesce(nullif(d.channel, ''), 'Non précisé')", kind: "case when o.type = 'individual' then 'Particuliers' else 'Organisations, églises et parrains' end" };
export const giftsBy = (group: keyof typeof GROUPS, { from, to }: Pick<Period, "from" | "to">, currency: string) =>
  q<Part>(`select ${GROUPS[group]} as name, sum(d.received_amount)::bigint amount, count(*)::int n from donations d join projects p on p.id = d.project_id join donors o on o.id = d.donor_id where d.status = 'verified' and d.received_currency = $3 and d.received_on between $1::date and $2::date group by 1 order by 2 desc`, [from, to, currency]);
export const giftsByStatus = ({ from, to }: Pick<Period, "from" | "to">) => q<{ status: DonationStatus; n: number }>("select status, count(*)::int n from donations where created_at >= $1::date and created_at < $2::date + 1 group by 1 order by 2 desc", [from, to]);
export type TopDonor = { id: number; name: string; organization: string; type: string; amount: number; n: number; last: string; account: boolean };
export const topDonors = ({ from, to }: Pick<Period, "from" | "to">, currency: string, max = 10) =>
  q<TopDonor>(`select o.id, o.name, o.organization, o.type, sum(d.received_amount)::bigint amount, count(*)::int n, max(d.received_on)::text as last, bool_or(d.user_id is not null) account from donations d join donors o on o.id = d.donor_id where d.status = 'verified' and d.received_currency = $3 and d.received_on between $1::date and $2::date group by o.id order by 5 desc limit ${max}`, [from, to, currency]);
export const expensesBy = ({ from, to }: Pick<Period, "from" | "to">, currency: string) =>
  q<Part>(`select a.name, sum(l.debit - l.credit)::bigint amount, count(*)::int n ${LINES} where a.type = 'expense' and e.currency = $3 and e.entry_date between $1::date and $2::date group by 1 having sum(l.debit - l.credit) <> 0 order by 2 desc`, [from, to, currency]);

export type Budget = { id: number; name: string; status: "active" | "paused" | "closed"; budget: number; currency: string; received: number; spent: number; planned: number };
/** Reçu et dépensé dans la devise du budget. « planned » : dépenses en validation ou à payer. */
export const budgets = () => q<Budget>(`select p.id, p.name, p.status, p.budget, p.budget_currency currency,
    coalesce((select sum(l.credit - l.debit) from journal_lines l join journal_entries e on e.id = l.entry_id join accounts a on a.id = l.account_id where l.project_id = p.id and a.type = 'income' and e.currency = p.budget_currency), 0)::bigint received,
    coalesce((select sum(l.debit - l.credit) from journal_lines l join journal_entries e on e.id = l.entry_id join accounts a on a.id = l.account_id where l.project_id = p.id and a.type = 'expense' and e.currency = p.budget_currency), 0)::bigint spent,
    coalesce((select sum(x.amount) from expenses x where x.project_id = p.id and x.currency = p.budget_currency and x.status in ('submitted','approved')), 0)::bigint planned
  from projects p order by p.position, p.id`);
/** Les devises qui ont vraiment servi, le franc CFA d'abord. */
export async function usedCurrencies(asked: unknown): Promise<{ list: string[]; currency: string }> {
  const rows = await q<{ currency: string }>(`select currency from (select currency from journal_entries union select received_currency from donations where status = 'verified') t ${first("currency")}`);
  const list = rows.length ? rows.map((r) => r.currency) : ["XOF"];
  return { list, currency: typeof asked === "string" && list.includes(asked) ? asked : list[0] };
}

/** Comptes ouverts depuis le site : étudiants, bénévoles et partenaires, sans les comptes fermés. */
export const memberCounts = async () => (await one<{ total: number; students: number; members: number; unconfirmed: number; waiting: number; fresh: number }>(
  `select count(*)::int total, count(*) filter (where role = 'student')::int students, count(*) filter (where role <> 'student')::int members,
     count(*) filter (where email_verified_at is null)::int unconfirmed, count(*) filter (where role <> 'student' and approved_at is null)::int waiting,
     count(*) filter (where created_at > now() - interval '7 days')::int fresh
   from users where active and role in ('partner','volunteer','student')`))!;
