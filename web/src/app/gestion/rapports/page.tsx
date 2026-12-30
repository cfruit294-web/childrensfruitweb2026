import type { Metadata } from "next";
import { currencyOptions, entries, Field, Select } from "@/components/dons/fields";
import { ReportTables } from "@/components/gestion/report-tables";
import { text, type Search } from "@/components/gestion/ui";
import { listAccounts, listProjects } from "@/lib/accounting";
import { requirePermission } from "@/lib/auth";
import { buildReport, isReport, readFilters, REPORTS } from "@/lib/reports";
import { getCurrencies } from "@/lib/settings";
import { formatDate } from "@/lib/site";

export const metadata: Metadata = { title: "Rapports" };
export default async function Page({ searchParams }: { searchParams: Promise<Search> }) {
  await requirePermission("books.view");
  const p = await searchParams, type = text(p, "type"), kind = isReport(type) ? type : "resultat", f = readFilters(p);
  const [tables, projects, accounts, currencies] = await Promise.all([buildReport(kind, f), listProjects(), listAccounts(), getCurrencies(false)]);
  const query = (format: string) => new URLSearchParams({ type: kind, du: f.from, au: f.to, projet: String(f.project ?? ""), compte: String(f.account ?? ""), devise: f.currency, format }).toString();
  return (
    <><h1>Rapports financiers</h1>
      <form className="g-filters">
        <Select label="Rapport" name="type" options={entries(REPORTS)} defaultValue={kind} /><Field label="Du" name="du" type="date" defaultValue={f.from} /><Field label="Au" name="au" type="date" defaultValue={f.to} />
        <Select label="Projet" name="projet" empty="Tous" options={projects.map((x) => [x.id, x.name] as const)} defaultValue={f.project ?? ""} /><Select label="Compte" name="compte" empty="Tous" options={accounts.map((a) => [a.id, `${a.code} ${a.name}`] as const)} defaultValue={f.account ?? ""} />
        <Select label="Devise" name="devise" empty="Toutes, séparées" options={currencyOptions(currencies)} defaultValue={f.currency} /><button className="btn btn-green btn-sm">Afficher</button>
      </form>
      <div className="head"><h2>{REPORTS[kind]}, du {formatDate(f.from)} au {formatDate(f.to)}</h2><p className="actions">{[["pdf", "PDF"], ["xlsx", "Excel"], ["csv", "CSV"]].map(([k, l]) => <a key={k} className="btn btn-outline btn-sm" href={`/gestion/rapports/export?${query(k)}`}>{l}</a>)}</p></div>
      {!tables.length && <p className="panel meta">Aucune opération pour cette période.</p>}
      <ReportTables tables={tables} /></>
  );
}
