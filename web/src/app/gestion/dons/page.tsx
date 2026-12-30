import type { Metadata } from "next";
import Link from "next/link";
import { Badge, entries, Field, Money, Select } from "@/components/dons/fields";
import { DataTable, day, PER_PAGE, pageOf, Pages, text, type Search } from "@/components/gestion/ui";
import { listProjects } from "@/lib/accounting";
import { requirePermission } from "@/lib/auth";
import { one, q } from "@/lib/db";
import { STATUSES } from "@/lib/donation-labels";
import { DONATION_SQL, type Donation } from "@/lib/donations";

export const metadata: Metadata = { title: "Dons" };
export default async function Page({ searchParams }: { searchParams: Promise<Search> }) {
  await requirePermission("donations.view");
  const p = await searchParams, page = pageOf(p), status = text(p, "etat"), project = /^\d{1,12}$/.test(text(p, "projet")) ? Number(text(p, "projet")) : null;
  const args = [text(p, "q").replace(/[\\%_]/g, "\\$&"), Object.hasOwn(STATUSES, status) ? status : "", project];
  const where = `where ($1::text = '' or concat_ws(' ', d.ref, d.name, d.email, d.phone, d.organization, d.tx_ref) ilike '%' || $1 || '%') and ($2::text = '' or d.status = $2) and ($3::bigint is null or d.project_id = $3)`;
  const [rows, count, projects] = await Promise.all([
    q<Donation>(`${DONATION_SQL} ${where} order by d.id desc limit ${PER_PAGE} offset ${(page - 1) * PER_PAGE}`, args),
    one<{ n: number }>(`select count(*)::int n from donations d ${where}`, args), listProjects(),
  ]);
  return (
    <>
      <div className="head"><h1>Dons</h1><Link className="btn btn-gold btn-sm" href="/gestion/dons/nouveau">Ajouter une intention</Link></div>
      <form className="g-filters">
        <Field label="Rechercher" name="q" type="search" defaultValue={text(p, "q")} placeholder="Référence, nom, e-mail…" />
        <Select label="État" name="etat" empty="Tous" options={entries(STATUSES)} defaultValue={status} />
        <Select label="Projet" name="projet" empty="Tous" options={projects.map((x) => [x.id, x.name] as const)} defaultValue={text(p, "projet")} />
        <button className="btn btn-outline btn-sm">Filtrer</button>
      </form>
      <p className="meta">{count!.n} don(s) ou intention(s)</p>
      <DataTable label="Dons" empty="Aucun résultat." head={["Référence", "Donateur", "Contact", "Montant", "Projet", "Date", "Moyen", "État", ""]} rows={rows.map((d) => ({ key: d.id, cells: [
        <Link key="r" href={`/gestion/dons/${d.id}`}>{d.ref}</Link>, <>{d.name}{d.organization && <small>{d.organization}</small>}</>, <>{d.email}<small>{d.phone}</small></>,
        <><Money value={d.received_amount ?? d.amount} currency={d.received_currency ?? d.currency} /><small>{d.status === "verified" ? "reçu" : "annoncé"}</small></>,
        <>{d.project}{d.purpose && <small>{d.purpose}</small>}</>, day(d.received_on ?? d.created_at), d.channel, <Badge key="b" status={d.status}>{STATUSES[d.status]}</Badge>,
        d.receipt_file && <a key="f" href={`/api/fichiers/${d.receipt_file}`}>Décharge</a>] }))} />
      <Pages path="/gestion/dons" params={p} page={page} total={count!.n} />
    </>
  );
}
