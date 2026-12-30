import "server-only";
import { today } from "@/lib/accounting";
import { q } from "@/lib/db";
import { DONOR_TYPES, ENTRY_KINDS } from "@/lib/donation-labels";

export const REPORTS = {
  resultat: "Compte de résultat",
  tresorerie: "Flux de trésorerie",
  dons: "Rapport des dons",
  depenses: "Rapport des dépenses",
  partenaires: "Contributions des partenaires",
  journal: "Journal général",
  "grand-livre": "Grand livre",
  balance: "Balance des comptes",
} as const;
export type ReportKind = keyof typeof REPORTS;
export const isReport = (s: string): s is ReportKind => Object.hasOwn(REPORTS, s);

export type Filters = { from: string; to: string; project: number | null; account: number | null; currency: string };
type Cell = string | number | null;
export type Column = { label: string; kind?: "money" | "date" | "int" };
/** Un tableau = une seule devise. Des devises différentes ne sont jamais additionnées. */
export type Table = { title: string; currency: string; columns: Column[]; rows: Cell[][]; total?: Cell[] };

const isDate = (s?: string) => Boolean(s && /^\d{4}-\d\d-\d\d$/.test(s) && !Number.isNaN(Date.parse(s)));
export function readFilters(p: Record<string, string | string[] | undefined>): Filters {
  const get = (k: string) => (typeof p[k] === "string" ? (p[k] as string) : "");
  const id = (k: string) => (/^\d{1,15}$/.test(get(k)) ? Number(get(k)) : null);
  return { from: isDate(get("du")) ? get("du") : `${today().slice(0, 4)}-01-01`, to: isDate(get("au")) ? get("au") : today(), project: id("projet"), account: id("compte"), currency: /^[A-Z]{3}$/.test(get("devise")) ? get("devise") : "" };
}

const money = (label: string): Column => ({ label, kind: "money" });
const LINES = "from journal_lines l join journal_entries e on e.id = l.entry_id join accounts a on a.id = l.account_id left join projects p on p.id = l.project_id";
/** $1 du, $2 au, $3 projet, $4 compte, $5 devise. */
const where = (f: Filters) => [f.from, f.to, f.project, f.account, f.currency];
const RANGE = "e.entry_date between $1::date and $2::date";
const SCOPE = "($3::bigint is null or l.project_id = $3) and ($4::bigint is null or l.account_id = $4) and ($5::text = '' or e.currency = $5)";

/** Regroupe les lignes par devise, avec un total par colonne d'argent. */
function split<T extends { currency: string }>(rows: T[], title: string, columns: Column[], toRow: (r: T) => Cell[], withTotal = true): Table[] {
  return [...new Set(rows.map((r) => r.currency))].sort((a, b) => Number(b === "XOF") - Number(a === "XOF") || a.localeCompare(b)).map((currency) => {
    const list = rows.filter((r) => r.currency === currency).map(toRow);
    return {
      title, currency, columns, rows: list,
      total: withTotal ? columns.map((c, i) => (i === 0 ? "Total" : c.kind === "money" || c.kind === "int" ? list.reduce((s, r) => s + Number(r[i] ?? 0), 0) : null)) : undefined,
    };
  });
}

type Named = { currency: string; name: string; n: number; amount: number };
const NAMED = [{ label: "" }, { label: "Nombre", kind: "int" as const }, money("Montant")];
const named = (title: string, first: string, rows: Named[]) => split(rows, title, [{ label: first }, ...NAMED.slice(1)], (r) => [r.name, r.n, r.amount]);

export async function buildReport(kind: ReportKind, f: Filters): Promise<Table[]> {
  if (kind === "resultat") {
    const rows = await q<{ currency: string; type: string; name: string; amount: number }>(
      `select e.currency, a.type, a.code || ' ' || a.name as name, sum(case when a.type = 'income' then l.credit - l.debit else l.debit - l.credit end)::bigint amount ${LINES} where a.type in ('income','expense') and ${RANGE} and ${SCOPE} group by 1, 2, 3 order by 3`, where(f));
    const currencies = [...new Set(rows.map((r) => r.currency))];
    return currencies.flatMap((currency) => {
      const of = (type: string) => rows.filter((r) => r.currency === currency && r.type === type);
      const sum = (type: string) => of(type).reduce((s, r) => s + r.amount, 0);
      const part = (title: string, type: string): Table => ({ title, currency, columns: [{ label: "Compte" }, money("Montant")], rows: of(type).map((r) => [r.name, r.amount]), total: ["Total", sum(type)] });
      const net = sum("income") - sum("expense");
      return [part("Recettes", "income"), part("Dépenses", "expense"), { title: "Résultat net", currency, columns: [{ label: "" }, money("Montant")], rows: [[net < 0 ? "Déficit" : "Excédent", net]] }];
    });
  }
  if (kind === "tresorerie") {
    const rows = await q<{ currency: string; name: string; opening: number; received: number; paid: number; moved: number; closing: number }>(
      `select e.currency, a.code || ' ' || a.name as name,
        sum(case when e.entry_date < $1::date or 'opening' in (e.kind, o.kind) then l.debit - l.credit else 0 end)::bigint opening,
        sum(case when e.entry_date >= $1::date and e.kind not in ('opening','transfer') and coalesce(o.kind, '') not in ('opening','transfer') then case when e.reversal_of is null then l.debit else -l.credit end else 0 end)::bigint received,
        sum(case when e.entry_date >= $1::date and e.kind not in ('opening','transfer') and coalesce(o.kind, '') not in ('opening','transfer') then case when e.reversal_of is null then l.credit else -l.debit end else 0 end)::bigint paid,
        sum(case when e.entry_date >= $1::date and (e.kind = 'transfer' or o.kind = 'transfer') then l.debit - l.credit else 0 end)::bigint moved,
        sum(l.debit - l.credit)::bigint closing
       ${LINES} left join journal_entries o on o.id = e.reversal_of
       where a.is_money and e.entry_date <= $2::date and ($3::bigint is null or exists (select 1 from journal_lines x where x.entry_id = e.id and x.project_id = $3)) and ($4::bigint is null or l.account_id = $4) and ($5::text = '' or e.currency = $5) group by 1, 2 order by 2`, where(f));
    return split(rows, "Mouvements d'argent", [{ label: "Compte" }, money("Solde de départ"), money("Reçu"), money("Payé"), money("Transferts"), money("Solde final")], (r) => [r.name, r.opening, r.received, r.paid, r.moved, r.closing]);
  }
  if (kind === "dons" || kind === "partenaires") {
    const base = `from donations d join projects p on p.id = d.project_id join accounts a on a.id = d.account_id join donors o on o.id = d.donor_id left join receipts r on r.donation_id = d.id
      where d.status = 'verified' and d.received_on between $1::date and $2::date and ($3::bigint is null or d.project_id = $3) and ($4::bigint is null or d.account_id = $4) and ($5::text = '' or d.received_currency = $5)`;
    const group = (expr: string, order = "4 desc") => q<Named>(`select d.received_currency currency, ${expr} as name, count(*)::int n, sum(d.received_amount)::bigint amount ${base} group by 1, 2 order by ${order}`, where(f));
    if (kind === "partenaires") {
      const [totals, rows] = await Promise.all([
        group("o.name || case when o.organization <> '' then ' (' || o.organization || ')' else '' end || ' n° ' || o.id"),
        q<{ currency: string; donor: string; type: keyof typeof DONOR_TYPES; received_on: string; ref: string; project: string; number: string; amount: number }>(`select d.received_currency currency, o.name donor, o.type, d.received_on, d.ref, p.name project, coalesce(r.number,'') number, d.received_amount amount ${base} order by o.name, o.id, d.received_on`, where(f)),
      ]);
      return [...named("Total par partenaire", "Partenaire", totals), ...split(rows, "Historique vérifié", [{ label: "Partenaire" }, { label: "Type" }, { label: "Date", kind: "date" }, { label: "Référence" }, { label: "Projet" }, { label: "Décharge" }, money("Montant")], (r) => [r.donor, DONOR_TYPES[r.type], r.received_on, r.ref, r.project, r.number, r.amount])];
    }
    const [projects, donors, months, channels] = await Promise.all([group("p.name"), group("o.name || ' n° ' || o.id"), group("to_char(d.received_on, 'YYYY-MM')", "2"), group("d.channel")]);
    return [...named("Par projet", "Projet", projects), ...named("Par donateur", "Donateur", donors), ...named("Par mois", "Mois", months), ...named("Par moyen de paiement", "Moyen", channels)];
  }
  if (kind === "depenses") {
    const base = `from expenses x join accounts a on a.id = x.account_id join projects p on p.id = x.project_id
      where x.status = 'paid' and x.paid_on between $1::date and $2::date and ($3::bigint is null or x.project_id = $3) and ($4::bigint is null or x.account_id = $4 or x.money_account_id = $4) and ($5::text = '' or x.currency = $5)`;
    const group = (expr: string, order = "4 desc") => q<Named>(`select x.currency, ${expr} as name, count(*)::int n, sum(x.amount)::bigint amount ${base} group by 1, 2 order by ${order}`, where(f));
    const [categories, projects, months, suppliers] = await Promise.all([group("a.name"), group("p.name"), group("to_char(x.paid_on, 'YYYY-MM')", "2"), group("case when x.supplier = '' then 'Non précisé' else x.supplier end")]);
    return [...named("Par catégorie", "Catégorie", categories), ...named("Par projet", "Projet", projects), ...named("Par mois", "Mois", months), ...named("Par fournisseur", "Fournisseur", suppliers)];
  }
  if (kind === "balance") {
    const rows = await q<{ currency: string; name: string; debit: number; credit: number; balance: number }>(`select e.currency, a.code || ' ' || a.name as name, sum(l.debit)::bigint debit, sum(l.credit)::bigint credit, sum(l.debit - l.credit)::bigint balance ${LINES} where ${RANGE} and ${SCOPE} group by 1, 2 order by 2`, where(f));
    return split(rows, "Balance", [{ label: "Compte" }, money("Débit"), money("Crédit"), money("Solde (débit − crédit)")], (r) => [r.name, r.debit, r.credit, r.balance]);
  }
  type L = { currency: string; entry_date: string; number: string; kind: keyof typeof ENTRY_KINDS; description: string; account: string; account_id: number; project: string | null; debit: number; credit: number; opening: number };
  const cols = "e.currency, e.entry_date, e.number, e.kind, e.description, a.code || ' ' || a.name as account, l.account_id, p.name project, l.debit, l.credit";
  if (kind === "journal") {
    const rows = await q<L>(`select ${cols}, 0::bigint opening ${LINES} where ${RANGE} and ${SCOPE} order by e.entry_date, e.id, l.id`, where(f));
    return split(rows, "Écritures", [{ label: "Numéro" }, { label: "Date", kind: "date" }, { label: "Type" }, { label: "Description" }, { label: "Compte" }, { label: "Fonds" }, money("Débit"), money("Crédit")], (r) => [r.number, r.entry_date, ENTRY_KINDS[r.kind], r.description, r.account, r.project, r.debit || null, r.credit || null]);
  }
  const rows = await q<L>(`select ${cols}, (select coalesce(sum(l2.debit - l2.credit), 0)::bigint from journal_lines l2 join journal_entries e2 on e2.id = l2.entry_id where l2.account_id = l.account_id and e2.currency = e.currency and e2.entry_date < $1::date and ($3::bigint is null or l2.project_id = $3)) opening ${LINES} where ${RANGE} and ${SCOPE} order by a.code, e.currency, e.entry_date, e.id, l.id`, where(f));
  return [...new Set(rows.map((r) => `${r.account_id}|${r.currency}`))].map((key) => {
    const list = rows.filter((r) => `${r.account_id}|${r.currency}` === key);
    let balance = list[0].opening;
    return {
      title: list[0].account, currency: list[0].currency,
      columns: [{ label: "Date", kind: "date" }, { label: "Numéro" }, { label: "Description" }, { label: "Fonds" }, money("Débit"), money("Crédit"), money("Solde")],
      rows: [[null, "", "Solde de départ", null, null, null, balance], ...list.map((r) => [r.entry_date, r.number, r.description, r.project, r.debit || null, r.credit || null, (balance += r.debit - r.credit)])],
      total: ["Total", null, null, null, list.reduce((s, r) => s + r.debit, 0), list.reduce((s, r) => s + r.credit, 0), balance],
    } satisfies Table;
  });
}
