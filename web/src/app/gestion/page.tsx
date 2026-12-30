import Link from "next/link";
import { ActionForm } from "@/components/dons/action-form";
import { Badge, Money } from "@/components/dons/fields";
import { MonthlyChart, Ranking } from "@/components/gestion/charts";
import { DataTable, day } from "@/components/gestion/ui";
import { today } from "@/lib/accounting";
import { requireUser } from "@/lib/auth";
import { one, q } from "@/lib/db";
import { STATUSES } from "@/lib/donation-labels";
import { DONATION_SQL, type Donation } from "@/lib/donations";
import { formatMoney } from "@/lib/money";
import { can } from "@/lib/permissions";
import { retryReceipts } from "./actions";

type Sum = { currency: string; amount: number };
const Totals = ({ list }: { list: Sum[] }) => <>{list.length ? list.map((s) => <span key={s.currency} className="money">{formatMoney(s.amount, s.currency)}</span>) : "0"}</>;

export default async function Page() {
  const user = await requireUser();
  return <><h1>Tableau de bord</h1>{can(user, "donations.view") && <Gifts verify={can(user, "donations.verify")} />}{can(user, "books.view") && <Books />}{can(user, "newsletter.manage") && <News />}</>;
}

async function News() {
  const s = await one<{ n: number; fresh: number }>("select count(*)::int n, count(*) filter (where subscribed_at >= date_trunc('month', now()))::int fresh from subscribers where unsubscribed_at is null");
  return (
    <section>
      <div className="head"><h2>Newsletter</h2><Link className="btn btn-outline btn-sm" href="/gestion/newsletter">Voir les adresses</Link></div>
      <dl className="tiles"><div><dt>Abonnés</dt><dd><Link href="/gestion/newsletter">{s!.n}</Link></dd></div><div><dt>Nouveaux ce mois-ci</dt><dd>{s!.fresh}</dd></div></dl>
    </section>
  );
}

async function Gifts({ verify }: { verify: boolean }) {
  const [c, totals, month, waiting] = await Promise.all([
    one<Record<"intentions" | "proofs" | "verified" | "rejected" | "receipts" | "todo" | "donors", number>>(`select
      count(*) filter (where status in ('pending','info_requested'))::int intentions, count(*) filter (where status = 'proof_submitted')::int proofs,
      count(*) filter (where status = 'verified')::int verified, count(*) filter (where status = 'proof_rejected')::int rejected,
      (select count(*)::int from receipts where revoked_at is null) receipts, (select count(*)::int from receipts where file_id is null and revoked_at is null) todo,
      count(distinct donor_id) filter (where status = 'verified')::int donors from donations`),
    q<Sum>("select received_currency currency, sum(received_amount)::bigint amount from donations where status = 'verified' group by 1 order by received_currency = 'XOF' desc, 1"),
    q<Sum>("select received_currency currency, sum(received_amount)::bigint amount from donations where status = 'verified' and received_on >= date_trunc('month', $1::date) group by 1 order by received_currency = 'XOF' desc, 1", [today()]),
    q<Donation>(`${DONATION_SQL} where d.status in ('pending','info_requested','proof_submitted','proof_rejected') order by d.status = 'proof_submitted' desc, d.id desc limit 6`),
  ]);
  return (
    <section>
      <div className="head"><h2>Dons</h2><Link className="btn btn-gold btn-sm" href="/gestion/dons/nouveau">Ajouter une intention</Link></div>
      <dl className="tiles">
        <div><dt>Dons vérifiés, total</dt><dd><Totals list={totals} /></dd></div>
        <div><dt>Dons vérifiés ce mois-ci</dt><dd><Totals list={month} /></dd></div>
        <div><dt>Preuves à vérifier</dt><dd><Link href="/gestion/dons?etat=proof_submitted">{c!.proofs}</Link></dd></div>
        <div><dt>Intentions en attente</dt><dd><Link href="/gestion/dons?etat=pending">{c!.intentions}</Link></dd></div>
        <div><dt>Preuves refusées</dt><dd><Link href="/gestion/dons?etat=proof_rejected">{c!.rejected}</Link></dd></div>
        <div><dt>Donateurs vérifiés</dt><dd>{c!.donors}</dd></div>
        <div><dt>Décharges émises</dt><dd>{c!.receipts}</dd></div>
      </dl>
      <p className="meta">Une intention n&apos;est jamais comptée comme de l&apos;argent reçu.</p>
      {c!.todo > 0 && <div className="note note-warn"><p>{c!.todo} décharge(s) attendent leur PDF. Le nom du signataire, la signature et le cachet doivent être ajoutés dans les paramètres.</p>{verify && <ActionForm action={retryReceipts} submit="Créer les PDF en attente" className="" button="btn btn-outline btn-sm" />}</div>}
      <h3>À traiter</h3>
      <DataTable label="Dons à traiter" empty="Rien à traiter." head={["Référence", "Donateur", "Montant annoncé", "État", "Date"]} rows={waiting.map((d) => ({ key: d.id, cells: [<Link key="a" href={`/gestion/dons/${d.id}`}>{d.ref}</Link>, d.name, <Money key="m" value={d.amount} currency={d.currency} />, <Badge key="b" status={d.status}>{STATUSES[d.status]}</Badge>, day(d.created_at)] }))} />
    </section>
  );
}

async function Books() {
  const from = "date_trunc('month', $1::date) - interval '11 months'";
  const [totals, cash, months, projects, categories, pending] = await Promise.all([
    q<{ currency: string; income: number; expense: number }>("select e.currency, sum(case when a.type = 'income' then l.credit - l.debit else 0 end)::bigint income, sum(case when a.type = 'expense' then l.debit - l.credit else 0 end)::bigint expense from journal_lines l join journal_entries e on e.id = l.entry_id join accounts a on a.id = l.account_id group by 1 order by e.currency = 'XOF' desc, 1"),
    q<Sum>("select a.currency, sum(l.debit - l.credit)::bigint amount from journal_lines l join accounts a on a.id = l.account_id where a.is_money group by 1"),
    q<{ currency: string; month: string; income: number; expense: number }>(`select e.currency, to_char(e.entry_date, 'YYYY-MM') as month, sum(case when a.type = 'income' then l.credit - l.debit else 0 end)::bigint income, sum(case when a.type = 'expense' then l.debit - l.credit else 0 end)::bigint expense from journal_lines l join journal_entries e on e.id = l.entry_id join accounts a on a.id = l.account_id where e.entry_date >= ${from} group by 1, 2`, [today()]),
    q<{ currency: string; name: string; amount: number }>("select e.currency, p.name, sum(l.credit - l.debit)::bigint amount from journal_lines l join journal_entries e on e.id = l.entry_id join accounts a on a.id = l.account_id join projects p on p.id = l.project_id where a.type = 'income' group by 1, 2 having sum(l.credit - l.debit) <> 0 order by 3 desc"),
    q<{ currency: string; name: string; amount: number }>("select e.currency, a.name, sum(l.debit - l.credit)::bigint amount from journal_lines l join journal_entries e on e.id = l.entry_id join accounts a on a.id = l.account_id where a.type = 'expense' group by 1, 2 having sum(l.debit - l.credit) <> 0 order by 3 desc"),
    q<Sum & { status: string; n: number }>("select currency, status, count(*)::int n, sum(amount)::bigint amount from expenses where status in ('submitted','approved') group by 1, 2"),
  ]);
  const [year, m] = today().split("-").map(Number);
  const range = Array.from({ length: 12 }, (_, i) => new Date(Date.UTC(year, m - 12 + i, 1)).toISOString().slice(0, 7));
  const waiting = (s: string) => pending.filter((p) => p.status === s);
  return (
    <section>
      <div className="head"><h2>Comptabilité</h2><Link className="btn btn-outline btn-sm" href="/gestion/rapports">Rapports</Link></div>
      <dl className="tiles">
        <div><dt>Dépenses à valider</dt><dd><Link href="/gestion/depenses?etat=submitted">{waiting("submitted").reduce((s, x) => s + x.n, 0)}</Link></dd></div>
        <div><dt>Dépenses à payer</dt><dd><Link href="/gestion/depenses?etat=approved">{waiting("approved").reduce((s, x) => s + x.n, 0)}</Link></dd></div>
      </dl>
      {!totals.length && <p className="panel meta">Aucune opération enregistrée. Commencez par les soldes d&apos;ouverture dans la <Link href="/gestion/tresorerie">trésorerie</Link>.</p>}
      {totals.map((t) => (
        <div key={t.currency}>
          <h3>{t.currency}</h3>
          <dl className="tiles">
            <div><dt>Total des recettes</dt><dd>{formatMoney(t.income, t.currency)}</dd></div>
            <div><dt>Total des dépenses payées</dt><dd>{formatMoney(t.expense, t.currency)}</dd></div>
            <div><dt>Résultat</dt><dd>{formatMoney(t.income - t.expense, t.currency)}</dd></div>
            <div><dt>Argent disponible</dt><dd>{formatMoney(cash.find((c) => c.currency === t.currency)?.amount ?? 0, t.currency)}</dd></div>
          </dl>
          <div className="panel"><MonthlyChart currency={t.currency} data={range.map((month) => ({ month, income: 0, expense: 0, ...months.find((x) => x.month === month && x.currency === t.currency) }))} /></div>
          <div className="g-two">
            <div className="panel"><Ranking title="Recettes par projet" currency={t.currency} tone="in" empty="Aucune recette." rows={projects.filter((x) => x.currency === t.currency)} /></div>
            <div className="panel"><Ranking title="Dépenses par catégorie" currency={t.currency} tone="out" empty="Aucune dépense payée." rows={categories.filter((x) => x.currency === t.currency)} /></div>
          </div>
        </div>
      ))}
    </section>
  );
}
