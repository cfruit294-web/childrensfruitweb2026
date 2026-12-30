import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "@/components/dons/action-form";
import { Badge, entries, Field, Select } from "@/components/dons/fields";
import { Filters, orderBy, sortHead } from "@/components/gestion/kit";
import { DataTable, day, PER_PAGE, pageOf, Pages, text, type Search } from "@/components/gestion/ui";
import { requirePermission } from "@/lib/auth";
import { one, q } from "@/lib/db";
import { formatMoney } from "@/lib/money";
import { can } from "@/lib/permissions";
import { retryReceipt } from "../actions";

export const metadata: Metadata = { title: "Décharges" };
const STATES = { emises: "Émise", attente: "PDF à créer", annulees: "Annulée" } as const, PATH = "/gestion/decharges";
type Row = { id: number; number: string; donation_id: number; name: string; amount: number; currency: string; received_on: string; verified_at: Date; issuer: string; file_id: string | null; revoked_at: Date | null; revoked_reason: string; ref: string };
export default async function Page({ searchParams }: { searchParams: Promise<Search> }) {
  const user = await requirePermission("donations.view"), p = await searchParams, page = pageOf(p), state = text(p, "etat"), args = [text(p, "q").replace(/[\\%_]/g, "\\$&"), state];
  const from = `from (select r.id, r.number, r.donation_id, d.name, d.ref, d.received_amount amount, d.received_currency currency, d.received_on, d.verified_at, u.name issuer, r.file_id, r.revoked_at, r.revoked_reason, case when r.revoked_at is not null then 'annulees' when r.file_id is null then 'attente' else 'emises' end state from receipts r join donations d on d.id = r.donation_id join users u on u.id = r.issued_by) r
    where ($1::text = '' or concat_ws(' ', number, name, ref) ilike '%' || $1 || '%') and ($2::text = '' or state = $2)`;
  const [rows, count, c] = await Promise.all([
    q<Row>(`select * ${from} order by ${orderBy(p, { numero: "number", montant: "currency, amount", date: "received_on" }, "id desc")} limit ${PER_PAGE} offset ${(page - 1) * PER_PAGE}`, args), one<{ n: number }>(`select count(*)::int n ${from}`, args),
    one<Record<"total" | "issued" | "waiting" | "revoked", number>>("select count(*)::int total, count(*) filter (where file_id is not null and revoked_at is null)::int issued, count(*) filter (where file_id is null and revoked_at is null)::int waiting, count(*) filter (where revoked_at is not null)::int revoked from receipts"),
  ]);
  return (
    <><h1>Décharges</h1><p>Une décharge est créée seulement après la vérification du don et les trois signatures. Son numéro est unique, et son contenu ne change plus. Pour corriger, on annule le don depuis sa fiche.</p>
      <dl className="tiles"><div><dt>Numérotées</dt><dd>{c!.total}</dd></div><div><dt>Émises, valables</dt><dd>{c!.issued}</dd></div><div><dt>PDF à créer</dt><dd>{c!.waiting}</dd></div><div><dt>Annulées</dt><dd>{c!.revoked}</dd></div></dl>
      <Filters action={PATH}><Field label="Rechercher" name="q" type="search" defaultValue={text(p, "q")} placeholder="Numéro, donateur, référence…" /><Select label="État" name="etat" empty="Toutes" options={entries(STATES)} defaultValue={state} /><button className="btn btn-outline btn-sm">Filtrer</button></Filters>
      <DataTable label="Décharges" empty="Aucune décharge." head={sortHead(PATH, p, [["Numéro", "numero"], "Donateur", ["Montant", "montant"], ["Date du don", "date"], "Vérifié le", "Émise par", "État", ""])} rows={rows.map((r) => ({ key: r.id, cells: [
        <><Link href={`/gestion/dons/${r.donation_id}`}>{r.number}</Link><small>{r.ref}</small></>, r.name, formatMoney(r.amount, r.currency), day(r.received_on), day(r.verified_at), r.issuer,
        <><Badge status={r.revoked_at ? "cancelled" : r.file_id ? "verified" : "pending"}>{r.revoked_at ? STATES.annulees : r.file_id ? STATES.emises : STATES.attente}</Badge>{r.revoked_reason && <small>{r.revoked_reason}</small>}</>,
        r.file_id ? <div key="a" className="row-actions"><a href={`/api/fichiers/${r.file_id}`}>Télécharger</a><a href={`/api/fichiers/${r.file_id}?voir`} target="_blank">Ouvrir</a></div> : !r.revoked_at && can(user, "donations.verify") && <ActionForm key="a" action={retryReceipt.bind(null, r.id)} submit="Créer le PDF" className="" button="btn btn-outline btn-sm" />] }))} />
      <Pages path={PATH} params={p} page={page} total={count!.n} /></>
  );
}
