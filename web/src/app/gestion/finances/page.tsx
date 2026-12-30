import type { Metadata } from "next";
import Link from "next/link";
import { Ranking } from "@/components/gestion/charts";
import { Card, Change, Kpi, PeriodBar, Sums } from "@/components/gestion/kit";
import { Movement } from "@/components/gestion/panels";
import { DataTable, type Search } from "@/components/gestion/ui";
import { Icon, type IconName } from "@/components/video/icon";
import { today } from "@/lib/accounting";
import { requirePermission } from "@/lib/auth";
import { formatMoney } from "@/lib/money";
import { currentYear, listYears } from "@/lib/fiscal";
import { readPeriod } from "@/lib/period";
import { bookStats, cashAccounts, expensesBy, giftsBy, usedCurrencies } from "@/lib/stats";

export const metadata: Metadata = { title: "Vue financière" };
const PATH = "/gestion/finances";
const MODULES: [string, string, IconName][] = [["/gestion/exercices", "Exercices et bilan", "calendar"], ["/gestion/recettes", "Recettes", "plus"], ["/gestion/depenses", "Dépenses", "receipt"], ["/gestion/journal", "Journal général", "book"], ["/gestion/rapports?type=grand-livre", "Grand livre", "file"], ["/gestion/comptes", "Plan comptable", "grid"], ["/gestion/rapports?type=tresorerie", "Flux de trésorerie", "wallet"], ["/gestion/budgets", "Budgets", "scale"], ["/gestion/rapports", "Rapports financiers", "chart"], ["/gestion/validations", "Validations", "check"]];
export default async function Page({ searchParams }: { searchParams: Promise<Search> }) {
  await requirePermission("books.view");
  const p = await searchParams, period = readPeriod(p, today(), currentYear(await listYears()).starts_on), { list, currency } = await usedCurrencies(p.devise);
  const [b, cash, gifts, costs] = await Promise.all([bookStats(period), cashAccounts(), giftsBy("project", period, currency), expensesBy(period, currency)]);
  const now = b.now.find((x) => x.currency === currency), old = b.previous.find((x) => x.currency === currency), sums = (f: (x: { income: number; expense: number }) => number) => b.now.map((x) => ({ currency: x.currency, amount: f(x) }));
  return (
    <><div className="a-welcome"><div><h1>Vue financière</h1><p>Calculée à partir du journal. Une intention de don n&apos;y figure jamais.</p></div><PeriodBar path={PATH} params={p} period={period} /></div>
      <div className="a-kpis">
        <Kpi title="Total des recettes" icon="plus" value={<Sums list={sums((x) => x.income)} />} change={<Change now={now?.income ?? 0} before={old?.income ?? 0} />} link={["/gestion/recettes", "Voir les recettes"]} />
        <Kpi title="Total des dépenses" icon="receipt" tone="red" value={<Sums list={sums((x) => x.expense)} />} link={["/gestion/depenses?etat=paid", "Voir les dépenses"]} />
        <Kpi title="Résultat" icon="scale" tone="navy" value={<Sums list={sums((x) => x.income - x.expense)} />} lines={["Recettes moins dépenses"]} link={["/gestion/rapports?type=resultat", "Compte de résultat"]} />
        <Kpi title="Argent disponible aujourd'hui" icon="wallet" value={<Sums list={b.cash} />} lines={["Solde de tous les comptes d'argent"]} link={["/gestion/tresorerie", "Trésorerie"]} />
        <Kpi title="Opérations en attente" icon="clock" tone="orange" value={b.approvals} lines={b.expenses.filter((x) => x.status !== "rejected").map((x) => `${x.n} dépense(s) ${x.status === "submitted" ? "en validation" : "à payer"} : ${formatMoney(x.amount, x.currency)}`)} link={["/gestion/validations", "Voir les validations"]} />
      </div>
      {!b.cash.length && <p className="panel meta">Aucune opération enregistrée. Commencez par les soldes d&apos;ouverture dans la <Link href="/gestion/tresorerie">trésorerie</Link>.</p>}
      <div className="a-grid"><Movement path={PATH} params={p} period={period} currency={currency} currencies={list} className="w8" />
        <Card title="Comptes d'argent" className="w4"><DataTable label="Comptes d'argent" empty="Aucun compte." head={["Compte", "Solde"]} rows={cash.map((a) => ({ key: a.id, cells: [<>{a.name}<small>{a.code}</small></>, <span key="m" className="money">{formatMoney(a.amount, a.currency)}</span>] }))} /></Card></div>
      <div className="a-grid"><Card title={`Dons par projet (${currency})`} className="w6"><Ranking title="Montant confirmé" currency={currency} tone="in" empty="Aucun don confirmé sur cette période." rows={gifts} /></Card>
        <Card title={`Dépenses par catégorie (${currency})`} className="w6"><Ranking title="Montant payé" currency={currency} tone="out" empty="Aucune dépense payée sur cette période." rows={costs} /></Card></div>
      <Card title="Modules comptables"><ul className="a-links">{MODULES.map(([href, label, icon]) => <li key={href}><Link href={href}><span className="a-ico a-green"><Icon name={icon} /></span>{label}</Link></li>)}</ul></Card></>
  );
}
