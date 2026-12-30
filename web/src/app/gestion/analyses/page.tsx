import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/dons/fields";
import { Donut, Ranking } from "@/components/gestion/charts";
import { Card, PeriodBar } from "@/components/gestion/kit";
import { Movement } from "@/components/gestion/panels";
import { DataTable, day, type Search } from "@/components/gestion/ui";
import { today } from "@/lib/accounting";
import { requireUser } from "@/lib/auth";
import { DONOR_TYPES, STATUSES, type DonorType } from "@/lib/donation-labels";
import { formatMoney } from "@/lib/money";
import { currentYear, listYears } from "@/lib/fiscal";
import { readPeriod } from "@/lib/period";
import { can } from "@/lib/permissions";
import { notFound } from "next/navigation";
import { expensesBy, giftsBy, giftsByStatus, topDonors, usedCurrencies } from "@/lib/stats";

export const metadata: Metadata = { title: "Analyses" };
const PATH = "/gestion/analyses";
export default async function Page({ searchParams }: { searchParams: Promise<Search> }) {
  const user = await requireUser(), gifts = can(user, "donations.view"), books = can(user, "books.view");
  if (!gifts && !books) notFound();
  const p = await searchParams, period = readPeriod(p, today(), currentYear(await listYears()).starts_on), { list, currency } = await usedCurrencies(p.devise), none = "Aucun don confirmé sur cette période.";
  const [projects, channels, kinds, statuses, donors, costs] = await Promise.all([giftsBy("project", period, currency), giftsBy("channel", period, currency), giftsBy("kind", period, currency), giftsByStatus(period), gifts ? topDonors(period, currency) : [], books ? expensesBy(period, currency) : []]);
  const label = <span className="meta">{period.label}</span>;
  return (
    <><div className="a-welcome"><div><h1>Analyses</h1><p>Uniquement des dons vérifiés et des écritures du journal.</p></div><PeriodBar path={PATH} params={p} period={period} /></div>
      <div className="a-grid"><Movement path={PATH} params={p} period={period} currency={currency} currencies={list} /></div>
      <div className="a-grid">
        <Card title="Particuliers et organisations" className="w4" aside={label}><Donut title="Particuliers et organisations" rows={kinds} currency={currency} empty={none} /></Card>
        <Card title="Dons par projet" className="w4" aside={label}><Ranking title="Montant confirmé" currency={currency} tone="in" empty={none} rows={projects} /></Card>
        <Card title="Dons par moyen de paiement" className="w4" aside={label}><Ranking title="Montant confirmé" currency={currency} tone="in" empty={none} rows={channels} /></Card>
      </div>
      <div className="a-grid">
        <Card title="Dons annoncés, par état" className={books ? "w6" : ""} aside={label}><DataTable label="Dons par état" empty="Aucun don annoncé sur cette période." head={["État", "Nombre"]} rows={statuses.map((s) => ({ key: s.status, cells: [<Badge key="b" status={s.status}>{STATUSES[s.status]}</Badge>, gifts ? <Link key="n" href={`/gestion/dons?etat=${s.status}`}>{s.n}</Link> : s.n] }))} /></Card>
        {books && <Card title="Dépenses par catégorie" className="w6" aside={label}><Ranking title="Montant payé" currency={currency} tone="out" empty="Aucune dépense payée sur cette période." rows={costs} /></Card>}
      </div>
      {gifts && <Card title="Principaux donateurs et partenaires" aside={label}><DataTable label="Principaux donateurs" empty={none} head={["Partenaire", "Type", "Total confirmé", "Dons", "Dernier don", "Espace en ligne", ""]} rows={donors.map((d) => ({ key: d.id, cells: [<>{d.name}{d.organization && <small>{d.organization}</small>}</>, DONOR_TYPES[d.type as DonorType], formatMoney(d.amount, currency), d.n, day(d.last), d.account ? "Compte rattaché" : "Pas de compte", <Link key="v" href={`/gestion/donateurs/${d.id}`}>Ouvrir la fiche</Link>] }))} /></Card>}</>
  );
}
