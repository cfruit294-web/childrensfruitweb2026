import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/dons/fields";
import { Meter, Sums } from "@/components/gestion/kit";
import { PROJECT_STATES } from "@/components/gestion/project-card";
import { DataTable } from "@/components/gestion/ui";
import { requirePermission } from "@/lib/auth";
import { formatMoney } from "@/lib/money";
import { budgets, type Budget } from "@/lib/stats";

export const metadata: Metadata = { title: "Budgets" };
export default async function Page() {
  await requirePermission("books.view");
  const all = await budgets(), list = all.filter((b) => b.budget > 0), without = all.filter((b) => !b.budget && b.status === "active");
  const sum = (f: (b: Budget) => number) => [...new Set(list.map((b) => b.currency))].sort((a) => (a === "XOF" ? -1 : 1)).map((currency) => ({ currency, amount: list.filter((b) => b.currency === currency).reduce((s, b) => s + f(b), 0) }));
  return (
    <><h1>Budgets des projets</h1><p>Le budget se fixe dans la fiche du projet, avec les trois signatures. « Engagé » : dépenses en validation ou à payer.</p>
      <dl className="tiles"><div><dt>Budgets</dt><dd><Sums list={sum((b) => b.budget)} /></dd></div><div><dt>Reçu</dt><dd><Sums list={sum((b) => b.received)} /></dd></div><div><dt>Dépensé</dt><dd><Sums list={sum((b) => b.spent)} /></dd></div><div><dt>Reste du budget</dt><dd><Sums list={sum((b) => b.budget - b.spent - b.planned)} /></dd></div></dl>
      <DataTable label="Budgets" empty="Aucun projet n'a encore de budget." head={["Projet", "Budget", "Reçu", "Dépensé", "Engagé", "Reste", "Budget utilisé"]} rows={list.map((b) => ({ key: b.id, cells: [<><Link href={`/gestion/projets/${b.id}`}>{b.name}</Link> <Badge status={b.status === "active" ? "verified" : "draft"}>{PROJECT_STATES[b.status]}</Badge></>, formatMoney(b.budget, b.currency), formatMoney(b.received, b.currency), formatMoney(b.spent, b.currency), formatMoney(b.planned, b.currency), formatMoney(b.budget - b.spent - b.planned, b.currency), <Meter key="m" value={b.spent} max={b.budget} label={`Budget utilisé, ${b.name}`} />] }))} />
      {without.length > 0 && <p className="note note-warn">Sans budget : {without.map((b, i) => <span key={b.id}>{i > 0 && ", "}<Link href={`/gestion/projets/${b.id}`}>{b.name}</Link></span>)}.</p>}</>
  );
}
