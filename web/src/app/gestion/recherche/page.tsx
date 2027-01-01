import type { Metadata } from "next";
import Link from "next/link";
import { Field } from "@/components/dons/fields";
import { Card, Filters } from "@/components/gestion/kit";
import { text, type Search } from "@/components/gestion/ui";
import { loadArticles } from "@/lib/articles";
import { requireUser } from "@/lib/auth";
import { q } from "@/lib/db";
import { DONOR_TYPES, STATUSES, EXPENSE_STATUSES } from "@/lib/donation-labels";
import { formatMoney } from "@/lib/money";
import { can, ROLES } from "@/lib/permissions";
import { normalize } from "@/lib/video";

export const metadata: Metadata = { title: "Recherche" };
const MAX = 8;
type Hit = { key: string | number; href: string; title: string; detail: string };
/** Chaque groupe est cherché seulement si le rôle permet de le voir : rien d'interdit n'est même lu. */
export default async function Page({ searchParams }: { searchParams: Promise<Search> }) {
  const user = await requireUser(), asked = text(await searchParams, "q"), like = [`%${asked.replace(/[\\%_]/g, "\\$&")}%`], ready = asked.length >= 2;
  const find = async <T,>(allowed: boolean, sql: string, hit: (r: T) => Hit) => (ready && allowed ? (await q<T>(`${sql} limit ${MAX + 1}`, like)).map(hit) : []);
  const gifts = can(user, "donations.view"), books = can(user, "books.view"), people = can(user, "users.manage");
  const groups: [string, Hit[]][] = await Promise.all([
    find<{ id: number; ref: string; name: string; status: keyof typeof STATUSES; amount: number; currency: string }>(gifts, "select id, ref, name, status, coalesce(received_amount, amount) amount, coalesce(received_currency, currency) currency from donations where concat_ws(' ', ref, name, email, phone, organization, tx_ref) ilike $1 order by id desc", (r) => ({ key: r.id, href: `/gestion/dons/${r.id}`, title: `${r.ref}, ${r.name}`, detail: `${formatMoney(r.amount, r.currency)}, ${STATUSES[r.status]}` })).then((h): [string, Hit[]] => ["Dons", h]),
    find<{ id: number; name: string; organization: string; type: keyof typeof DONOR_TYPES }>(gifts, "select id, name, organization, type from donors where concat_ws(' ', name, organization, email, phone) ilike $1 order by id desc", (r) => ({ key: r.id, href: `/gestion/donateurs/${r.id}`, title: r.name, detail: r.organization || DONOR_TYPES[r.type] })).then((h): [string, Hit[]] => ["Donateurs et partenaires", h]),
    find<{ id: number; number: string; donation_id: number; name: string }>(gifts, "select r.id, r.number, r.donation_id, d.name from receipts r join donations d on d.id = r.donation_id where r.number ilike $1 or d.name ilike $1 order by r.id desc", (r) => ({ key: r.id, href: `/gestion/dons/${r.donation_id}`, title: r.number, detail: r.name })).then((h): [string, Hit[]] => ["Décharges", h]),
    find<{ id: number; name: string; description: string }>(books, "select id, name, description from projects where concat_ws(' ', name, description) ilike $1 order by position", (r) => ({ key: r.id, href: `/gestion/projets/${r.id}`, title: r.name, detail: r.description })).then((h): [string, Hit[]] => ["Projets", h]),
    find<{ id: number; ref: string; description: string; amount: number; currency: string; status: keyof typeof EXPENSE_STATUSES }>(books, "select id, ref, description, amount, currency, status from expenses where concat_ws(' ', ref, description, supplier, responsible) ilike $1 order by id desc", (r) => ({ key: r.id, href: `/gestion/depenses/${r.id}`, title: `${r.ref}, ${r.description}`, detail: `${formatMoney(r.amount, r.currency)}, ${EXPENSE_STATUSES[r.status]}` })).then((h): [string, Hit[]] => ["Dépenses", h]),
    // Le libellé d'un don contient le nom du donateur : sans le droit « dons », seules les autres écritures sont cherchées.
    find<{ id: number; number: string; description: string; entry_date: string }>(books, `select id, number, description, entry_date from journal_entries where concat_ws(' ', number, description) ilike $1 ${gifts ? "" : "and kind not in ('donation','reversal')"} order by id desc`, (r) => ({ key: r.id, href: `/gestion/journal?q=${encodeURIComponent(r.number)}`, title: `${r.number}, ${r.description}`, detail: r.entry_date })).then((h): [string, Hit[]] => ["Écritures comptables", h]),
    find<{ id: number; name: string; email: string; role: keyof typeof ROLES }>(people, "select id, name, email, role from users where concat_ws(' ', name, email, phone) ilike $1 order by id desc", (r) => ({ key: r.id, href: r.role === "student" ? `/gestion/acces?etat=etudiants&q=${encodeURIComponent(r.email)}` : r.role === "partner" || r.role === "volunteer" ? `/gestion/acces?q=${encodeURIComponent(r.email)}` : "/gestion/utilisateurs", title: r.name, detail: `${ROLES[r.role]}, ${r.email}` })).then((h): [string, Hit[]] => ["Utilisateurs", h]),
    find<{ id: number; title: string }>(can(user, "missions.manage"), "select id, title from missions where concat_ws(' ', title, description) ilike $1 order by id desc", (r) => ({ key: r.id, href: `/gestion/missions/${r.id}`, title: r.title, detail: "Mission" })).then((h): [string, Hit[]] => ["Missions", h]),
  ]);
  if (ready) groups.push(["Articles du blog", (await loadArticles()).filter((a) => a.online && normalize(`${a.fr.title} ${a.tags.join(" ")}`).includes(normalize(asked))).slice(0, MAX + 1).map((a) => ({ key: a.slug, href: a.href, title: a.fr.title, detail: a.date }))]);
  const found = groups.filter((g) => g[1].length);
  return (
    <><h1>Recherche</h1>
      <Filters action="/gestion/recherche"><Field key={asked} label="Rechercher dans la gestion" name="q" type="search" minLength={2} required defaultValue={asked} /><button className="btn btn-green btn-sm">Rechercher</button></Filters>
      {!ready ? <p className="panel meta">Écrivez au moins deux lettres : un nom, une référence, un numéro…</p> : !found.length ? <p className="panel meta">Aucun résultat pour « {asked} » dans ce que votre rôle permet de voir.</p>
        : found.map(([title, hits]) => <Card key={title} title={title}><ul className="history">{hits.slice(0, MAX).map((h) => <li key={h.key}><Link href={h.href}>{h.title}</Link> <span className="meta">{h.detail}</span></li>)}</ul>{hits.length > MAX && <p className="meta">Il y a d&apos;autres résultats : précisez votre recherche.</p>}</Card>)}</>
  );
}
