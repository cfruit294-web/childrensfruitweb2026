import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@/components/dons/fields";
import { Card, Meter } from "@/components/gestion/kit";
import { PROJECT_STATES } from "@/components/gestion/project-card";
import { ProjectForm } from "@/components/gestion/project-form";
import { DataTable, day, Fold } from "@/components/gestion/ui";
import { fundSummary, listProjects } from "@/lib/accounting";
import { requirePermission } from "@/lib/auth";
import { q } from "@/lib/db";
import { DONATION_SQL, type Donation } from "@/lib/donations";
import { EXPENSE_STATUSES, STATUSES, type ExpenseStatus } from "@/lib/donation-labels";
import { formatMoney } from "@/lib/money";
import { can } from "@/lib/permissions";
import { getCurrencies } from "@/lib/settings";
import { budgets } from "@/lib/stats";

export const metadata: Metadata = { title: "Projet" };
type Spent = { id: number; ref: string; expense_date: string; description: string; amount: number; currency: string; status: ExpenseStatus };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("books.view"), { id } = await params, p = /^\d{1,12}$/.test(id) ? (await listProjects()).find((x) => x.id === Number(id)) : undefined;
  if (!p) notFound();
  const [funds, money, gifts, costs, currencies] = await Promise.all([
    fundSummary(), budgets(), can(user, "donations.view") ? q<Donation>(`${DONATION_SQL} where d.project_id = $1 order by d.id desc limit 10`, [p.id]) : null,
    q<Spent>("select id, ref, expense_date, description, amount, currency, status from expenses where project_id = $1 order by id desc limit 10", [p.id]), getCurrencies(),
  ]);
  const b = money.find((x) => x.id === p.id)!, m = (n: number) => formatMoney(n, b.currency);
  return (
    <><p><Link href="/gestion/projets">← Tous les projets</Link></p>
      <div className="head"><h1>{p.name}</h1><span><Badge status={p.status === "active" ? "verified" : "draft"}>{PROJECT_STATES[p.status]}</Badge> <Badge status={p.restricted ? "submitted" : "draft"}>{p.restricted ? "Fonds réservé" : "Fonds libre"}</Badge> {!p.public && <Badge status="draft">Absent de la page de don</Badge>}</span></div>
      {p.description && <p>{p.description}</p>}
      <dl className="tiles"><div><dt>Budget</dt><dd>{b.budget ? m(b.budget) : "Non fixé"}</dd></div><div><dt>Reçu</dt><dd>{m(b.received)}</dd></div><div><dt>Dépensé</dt><dd>{m(b.spent)}</dd></div><div><dt>Engagé, pas encore payé</dt><dd>{m(b.planned)}</dd></div>{b.budget > 0 && <div><dt>Reste à trouver</dt><dd>{m(Math.max(0, b.budget - b.received))}</dd></div>}</dl>
      {b.budget > 0 && <div className="g-two"><Card title="Financement reçu"><Meter value={b.received} max={b.budget} label="Financement reçu" /></Card><Card title="Budget dépensé"><Meter value={b.spent} max={b.budget} label="Budget dépensé" />{b.spent > b.budget && <p><strong>Budget dépassé.</strong></p>}</Card></div>}
      <Card title="Fonds du projet, par devise"><DataTable label={`Fonds ${p.name}`} empty="Aucun mouvement." head={["Devise", "Reçu, transferts compris", "Dépensé", "Solde du fonds", "Donateurs"]} rows={funds.filter((f) => f.project_id === p.id).map((f) => ({ key: f.currency, cells: [f.currency, formatMoney(f.received, f.currency), formatMoney(f.spent, f.currency), formatMoney(f.balance, f.currency), f.donors] }))} /></Card>
      {gifts && <Card title="Derniers dons" aside={<Link className="btn btn-outline btn-sm" href={`/gestion/dons?projet=${p.id}`}>Tous les dons du projet</Link>}><DataTable label="Dons du projet" empty="Aucun don pour ce projet." head={["Référence", "Donateur", "Montant", "Date", "État"]} rows={gifts.map((d) => ({ key: d.id, cells: [<Link key="r" href={`/gestion/dons/${d.id}`}>{d.ref}</Link>, d.name, formatMoney(d.received_amount ?? d.amount, d.received_currency ?? d.currency), day(d.received_on ?? d.created_at), <Badge key="b" status={d.status}>{STATUSES[d.status]}</Badge>] }))} /></Card>}
      <Card title="Dernières dépenses" aside={<Link className="btn btn-outline btn-sm" href={`/gestion/depenses?projet=${p.id}`}>Toutes les dépenses du projet</Link>}><DataTable label="Dépenses du projet" empty="Aucune dépense pour ce projet." head={["Référence", "Date", "Description", "Montant", "État"]} rows={costs.map((x) => ({ key: x.id, cells: [<Link key="r" href={`/gestion/depenses/${x.id}`}>{x.ref}</Link>, day(x.expense_date), x.description, formatMoney(x.amount, x.currency), <Badge key="b" status={x.status}>{EXPENSE_STATUSES[x.status]}</Badge>] }))} /></Card>
      {can(user, "projects.manage") && <Fold title="Modifier"><ProjectForm p={p} currencies={currencies} /></Fold>}</>
  );
}
