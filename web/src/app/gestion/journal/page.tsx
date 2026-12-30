import type { Metadata } from "next";
import { ActionForm } from "@/components/dons/action-form";
import { Badge, currencyOptions, Field, Select } from "@/components/dons/fields";
import { Filters } from "@/components/gestion/kit";
import { day, Fold, PER_PAGE, pageOf, Pages, stamp, text, type Search } from "@/components/gestion/ui";
import { listAccounts, listProjects, today } from "@/lib/accounting";
import { requirePermission } from "@/lib/auth";
import { one, q } from "@/lib/db";
import { ENTRY_KINDS } from "@/lib/donation-labels";
import { formatMoney } from "@/lib/money";
import { can } from "@/lib/permissions";
import { getCurrencies } from "@/lib/settings";
import { addManualEntry, reverseEntry, setPeriod } from "../actions";

export const metadata: Metadata = { title: "Journal" };
type Entry = { id: number; number: string; entry_date: string; description: string; kind: keyof typeof ENTRY_KINDS; currency: string; file_id: string | null; author: string; signers: string | null; created_at: Date; reversed: boolean; lines: { account: string; project: string | null; debit: number; credit: number }[] };
export default async function Page({ searchParams }: { searchParams: Promise<Search> }) {
  const user = await requirePermission("books.view"), p = await searchParams, page = pageOf(p), write = can(user, "books.write"), args = [text(p, "q").replace(/[\\%_]/g, "\\$&")], where = "where ($1::text = '' or concat_ws(' ', e.number, e.description) ilike '%' || $1 || '%')";
  const [rows, count, accounts, projects, currencies, closed, first] = await Promise.all([
    q<Entry>(`select e.id, e.number, e.entry_date, e.description, e.kind, e.currency, e.file_id, e.created_at, u.name author, (select concat_ws(', ', s.name, c.name, v.name) from approvals w join users s on s.id = w.submitted_by join users c on c.id = w.confirmed_by join users v on v.id = w.validated_by where w.id = e.approval_id) signers, exists (select 1 from journal_entries r where r.reversal_of = e.id) reversed, (select json_agg(json_build_object('account', a.code || ' ' || a.name, 'project', p.name, 'debit', l.debit, 'credit', l.credit) order by l.id) from journal_lines l join accounts a on a.id = l.account_id left join projects p on p.id = l.project_id where l.entry_id = e.id) as lines from journal_entries e join users u on u.id = e.created_by ${where} order by e.id desc limit ${PER_PAGE} offset ${(page - 1) * PER_PAGE}`, args),
    one<{ n: number }>(`select count(*)::int n from journal_entries e ${where}`, args), listAccounts("active"), listProjects("status <> 'closed'"), getCurrencies(),
    q<{ month: string; name: string; closed_at: Date }>("select c.month, u.name, c.closed_at from closed_periods c join users u on u.id = c.closed_by order by month desc"), one<{ d: string | null }>("select min(entry_date) d from journal_entries"),
  ]);
  const months: string[] = [];
  for (let d = new Date(`${(first?.d ?? today()).slice(0, 7)}-01T00:00:00Z`); d.toISOString().slice(0, 7) < today().slice(0, 7); d.setUTCMonth(d.getUTCMonth() + 1)) months.push(d.toISOString().slice(0, 10));
  const label = (m: string) => new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${m}T00:00:00Z`));
  const options = accounts.map((a) => [a.id, `${a.code} ${a.name}`] as const);
  return (
    <><h1>Journal comptable</h1><p>Une écriture enregistrée ne se modifie pas et ne s&apos;efface pas. Une erreur se corrige par une contre-écriture.</p>
      {write && <Fold title="Ajouter une écriture manuelle"><p>Pour les cas particuliers. Utilisez plutôt les pages Recettes, Dépenses et Trésorerie.</p><ActionForm action={addManualEntry} submit="Demander l'écriture" clear><div className="two"><Field label="Date" name="date" type="date" required max={today()} defaultValue={today()} /><Field label="Description" name="description" required /><Select label="Compte débité" name="debit_id" options={options} /><Select label="Compte crédité" name="credit_id" options={options} /><Field label="Montant" name="amount" required inputMode="decimal" /><Select label="Devise" name="currency" options={currencyOptions(currencies)} /><Select label="Fonds" name="project_id" options={projects.map((x) => [x.id, x.name] as const)} /><label>Pièce<input type="file" name="file" accept="image/jpeg,image/png,application/pdf" /></label></div></ActionForm></Fold>}
      <Fold title={`Mois clôturés (${closed.length})`}><p>Plus aucune écriture ne peut être datée d&apos;un mois clôturé.</p>
        {closed.length > 0 && <ul className="history">{closed.map((c) => <li key={c.month}><strong>{label(c.month)}</strong> <span className="meta">{c.name}, {stamp(c.closed_at)}</span>{can(user, "settings.manage") && <details className="mini"><summary>Rouvrir</summary><ActionForm action={setPeriod.bind(null, c.month, false)} submit="Demander la réouverture" button="btn btn-orange btn-sm"><Field label="Motif" name="reason" required /></ActionForm></details>}</li>)}</ul>}
        {write && <div className="actions">{months.filter((m) => !closed.some((c) => c.month === m)).slice(-6).map((m) => <ActionForm key={m} action={setPeriod.bind(null, m, true)} submit={`Demander la clôture de ${label(m)}`} className="" button="btn btn-outline btn-sm" confirm={`Demander la clôture de ${label(m)} ?`} />)}</div>}
      </Fold>
      <Filters action="/gestion/journal"><Field label="Rechercher" name="q" type="search" defaultValue={text(p, "q")} placeholder="Numéro, description…" /><button className="btn btn-outline btn-sm">Rechercher</button></Filters>
      {rows.length ? rows.map((e) => (
        <article key={e.id} className="panel entry"><div className="head"><h2>{e.number}</h2><span><Badge status={e.kind === "reversal" ? "rejected" : "submitted"}>{ENTRY_KINDS[e.kind]}</Badge> {e.reversed && <Badge status="cancelled">Annulée</Badge>}</span></div>
          <p>{e.description}</p><p className="meta">{day(e.entry_date)}, saisie par {e.author}{e.signers && `. Signatures : ${e.signers}`}{e.file_id && <>, <a href={`/api/fichiers/${e.file_id}?voir`} target="_blank">pièce</a></>}</p>
          <div className="table" role="region" tabIndex={0} aria-label={`Lignes de ${e.number}`}><table><thead><tr><th scope="col">Compte</th><th scope="col">Fonds</th><th scope="col">Débit</th><th scope="col">Crédit</th></tr></thead><tbody>{e.lines.map((l, i) => <tr key={i}><td>{l.account}</td><td>{l.project}</td><td className="num">{l.debit ? formatMoney(l.debit, e.currency) : ""}</td><td className="num">{l.credit ? formatMoney(l.credit, e.currency) : ""}</td></tr>)}</tbody></table></div>
          {write && !e.reversed && !["reversal", "donation", "expense"].includes(e.kind) && <details className="mini"><summary>Annuler cette écriture</summary><ActionForm action={reverseEntry.bind(null, e.id)} submit="Demander l'annulation" button="btn btn-orange btn-sm"><Field label="Motif" name="reason" required /></ActionForm></details>}
        </article>
      )) : <p className="panel meta">Aucune écriture.</p>}
      <Pages path="/gestion/journal" params={p} page={page} total={count!.n} /></>
  );
}
