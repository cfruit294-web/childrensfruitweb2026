import type { Metadata } from "next";
import Link from "next/link";
import { currencyOptions, entries, Field, Select } from "@/components/dons/fields";
import { ReportTables } from "@/components/gestion/report-tables";
import { Filters } from "@/components/gestion/kit";
import { text, type Search } from "@/components/gestion/ui";
import { listAccounts, listProjects } from "@/lib/accounting";
import { requirePermission } from "@/lib/auth";
import { currentYear, listYears } from "@/lib/fiscal";
import { buildReport, isReport, readFilters, REPORTS } from "@/lib/reports";
import { getCurrencies } from "@/lib/settings";
import { formatDate } from "@/lib/site";

export const metadata: Metadata = { title: "Rapports" };
export default async function Page({ searchParams }: { searchParams: Promise<Search> }) {
  await requirePermission("books.view");
  const p = await searchParams, type = text(p, "type"), kind = isReport(type) ? type : "resultat", years = await listYears(), f = readFilters(p, years), now = currentYear(years);
  const [tables, projects, accounts, currencies] = await Promise.all([buildReport(kind, f), listProjects(), listAccounts(), getCurrencies(false)]);
  const query = (format: string) => new URLSearchParams({ type: kind, exercice: f.year ? String(f.year.id) : "libre", du: f.from, au: f.to, projet: String(f.project ?? ""), compte: String(f.account ?? ""), devise: f.currency, format }).toString();
  return (
    <><div className="head"><h1>Rapports financiers</h1><Link className="btn btn-outline btn-sm" href="/gestion/exercices">Exercices et bilan</Link></div>
      <Filters action="/gestion/rapports">
        <Select label="Rapport" name="type" options={entries(REPORTS)} defaultValue={kind} /><Select label="Exercice" name="exercice" options={[...(now.id ? [] : [[0, `${now.name}, en cours`] as const]), ...years.map((y) => [y.id, y.name] as const), ["libre", "Dates choisies"]]} defaultValue={f.year ? f.year.id : "libre"} /><Field label="Du (dates choisies)" name="du" type="date" defaultValue={f.from} /><Field label="Au (dates choisies)" name="au" type="date" defaultValue={f.to} />
        <Select label="Projet" name="projet" empty="Tous" options={projects.map((x) => [x.id, x.name] as const)} defaultValue={f.project ?? ""} /><Select label="Compte" name="compte" empty="Tous" options={accounts.map((a) => [a.id, `${a.code} ${a.name}`] as const)} defaultValue={f.account ?? ""} />
        <Select label="Devise" name="devise" empty="Toutes, séparées" options={currencyOptions(currencies)} defaultValue={f.currency} /><button className="btn btn-green btn-sm">Afficher</button>
      </Filters>
      <div className="head"><h2>{REPORTS[kind]}{f.year && `, ${f.year.name}`}, du {formatDate(f.from)} au {formatDate(f.to)}</h2><p className="actions">{[["pdf", "PDF"], ["xlsx", "Excel"], ["csv", "CSV"]].map(([k, l]) => <a key={k} className="btn btn-outline btn-sm" href={`/gestion/rapports/export?${query(k)}`}>{l}</a>)}</p></div>
      {kind === "bilan" && (f.project || f.account) && <p className="note note-warn">Le bilan concerne toute l&apos;organisation : les filtres par projet et par compte ne s&apos;y appliquent pas.</p>}
      {!tables.length && <p className="panel meta">Aucune opération pour cette période.</p>}
      <ReportTables tables={tables} /></>
  );
}
