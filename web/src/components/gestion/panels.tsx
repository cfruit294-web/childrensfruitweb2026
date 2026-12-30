import Link from "next/link";
import { Badge } from "@/components/dons/fields";
import { MovementChart } from "@/components/gestion/charts";
import { Card, query } from "@/components/gestion/kit";
import { DataTable, day, stamp, type Search } from "@/components/gestion/ui";
import { recentActivity, recordLink, RECORD_TYPES } from "@/lib/activity";
import { trackingPath } from "@/lib/auth";
import { STATUSES } from "@/lib/donation-labels";
import { DONATION_SQL, type Donation } from "@/lib/donations";
import { q } from "@/lib/db";
import { formatMoney } from "@/lib/money";
import type { Period } from "@/lib/period";
import { can, type User } from "@/lib/permissions";
import { SITE_URL } from "@/lib/site";
import { chartWindow, movement, WINDOWS } from "@/lib/stats";

export const CurrencyTabs = ({ path, params, list, currency }: { path: string; params: Search; list: string[]; currency: string }) => list.length < 2 ? null : <nav className="a-seg" aria-label="Devise">{list.map((c) => <Link key={c} scroll={false} href={query(path, params, { devise: c })} aria-current={c === currency ? "true" : undefined}>{c}</Link>)}</nav>;

export async function Movement({ path, params, period, currency, currencies, className }: { path: string; params: Search; period: Period; currency: string; currencies: string[]; className?: string }) {
  const w = chartWindow(params.graphe, period), data = await movement(w.from, w.to, currency), empty = data.every((d) => !d.gifts && !d.running && !d.projects && !d.net);
  return (
    <Card title={`Dons et dépenses (${currency})`} className={className} aside={<><CurrencyTabs path={path} params={params} list={currencies} currency={currency} /><nav className="a-seg" aria-label="Durée du graphique">{Object.entries(WINDOWS).map(([k, text]) => <Link key={k} scroll={false} href={query(path, params, { graphe: k })} aria-current={w.key === k ? "true" : undefined}>{text}</Link>)}</nav></>}>
      {empty && <p className="meta">Aucun mouvement enregistré sur cette durée.</p>}<MovementChart key={`${w.key}${currency}`} data={data} currency={currency} />
      <p className="meta">Mouvement net : toutes les recettes moins toutes les dépenses, d&apos;après le journal.</p>
    </Card>
  );
}

const PHONE = (p: string) => p.replace(/\D/g, "").replace(/^00/, "");
export async function RecentGifts({ className }: { className?: string }) {
  const rows = await q<Donation & { proof: string | null }>(`select g.*, (select file_id from donation_proofs x where x.donation_id = g.id order by x.id desc limit 1) proof from (${DONATION_SQL} order by d.id desc limit 8) g order by g.id desc`);
  return (
    <Card title="Dons récents" className={className} aside={<Link className="btn btn-outline btn-sm" href="/gestion/dons">Tous les dons</Link>}>
      <DataTable label="Dons récents" empty="Aucun don pour le moment." head={["Référence", "Donateur", "But", "Montant", "Moyen", "Date", "État", ""]} rows={rows.map((d) => ({ key: d.id, cells: [
        <Link key="r" href={`/gestion/dons/${d.id}`}>{d.ref}</Link>, d.name, <>{d.project}{d.purpose && <small>{d.purpose}</small>}</>, <><span className="money">{formatMoney(d.received_amount ?? d.amount, d.received_currency ?? d.currency)}</span><small>{d.status === "verified" ? "reçu" : "annoncé"}</small></>, d.channel || "Non précisé", day(d.received_on ?? d.created_at),
        <Badge key="b" status={d.status}>{d.validating ? "Signatures en cours" : STATUSES[d.status]}</Badge>, <GiftLinks key="a" d={d} />] }))} />
    </Card>
  );
}
export function GiftLinks({ d }: { d: Donation & { proof: string | null } }) {
  const phone = PHONE(d.phone), text = encodeURIComponent(`Bonjour ${d.name}, à propos de votre don ${d.ref} à Children's Fruit. Votre page de suivi : ${SITE_URL}${trackingPath(d.ref)}`);
  return <div className="row-actions">{d.status === "proof_submitted" && !d.validating && <Link href={`/gestion/dons/${d.id}`}>Vérifier</Link>}{d.proof && <a href={`/api/fichiers/${d.proof}`}>Preuve</a>}{d.receipt_file && <a href={`/api/fichiers/${d.receipt_file}`}>Décharge</a>}{phone.length >= 8 ? <a href={`https://wa.me/${phone}?text=${text}`} target="_blank" rel="noopener noreferrer">Contacter</a> : d.email && <a href={`mailto:${d.email}`}>Contacter</a>}</div>;
}

export async function ActivityCard({ user, className }: { user: User; className?: string }) {
  const rows = await recentActivity(user, { limit: 8 });
  return <Card title="Activité récente" className={className} aside={<Link className="btn btn-outline btn-sm" href="/gestion/activite">Tout voir</Link>}>{rows.length ? <ul className="a-feed">{rows.map((a) => { const href = recordLink(a); return <li key={a.id}>{href && (a.record_type !== "user" || can(user, "users.manage")) ? <Link href={href}>{a.action}</Link> : a.action} <span className="meta">{RECORD_TYPES[a.record_type]}</span><div className="meta">{a.actor}, {stamp(a.created_at)}</div></li>; })}</ul> : <p className="meta">Aucune activité.</p>}</Card>;
}
