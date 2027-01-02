import Link from "next/link";
import { Suspense } from "react";
import { ActionForm } from "@/components/dons/action-form";
import { Donut } from "@/components/gestion/charts";
import { Card, Change, Kpi, PeriodBar, Skeleton, Sums } from "@/components/gestion/kit";
import { ActivityCard, Movement, RecentGifts } from "@/components/gestion/panels";
import { ProjectCard } from "@/components/gestion/project-card";
import type { Search } from "@/components/gestion/ui";
import { listProjects, today } from "@/lib/accounting";
import { requireUser } from "@/lib/auth";
import { one } from "@/lib/db";
import { formatMoney } from "@/lib/money";
import { currentYear, listYears } from "@/lib/fiscal";
import { readPeriod, type Period } from "@/lib/period";
import { can, type User } from "@/lib/permissions";
import { bookStats, budgets, donorStats, giftsBy, giftStats, memberCounts, projectStats, usedCurrencies } from "@/lib/stats";
import { retryReceipts } from "./actions";

const PATH = "/gestion";
export default async function Page({ searchParams }: { searchParams: Promise<Search> }) {
  const user = await requireUser(), p = await searchParams, period = readPeriod(p, today(), currentYear(await listYears()).starts_on), hour = new Date().getUTCHours(); // Abidjan = UTC
  const gifts = can(user, "donations.view"), books = can(user, "books.view");
  return (
    <>
      <div className="a-welcome"><div><h1>{hour >= 18 || hour < 4 ? "Bonsoir" : "Bonjour"}, {user.name} !</h1><p>Voici un aperçu des activités et des finances de Children&apos;s Fruit.</p></div>{(gifts || books) && <PeriodBar path={PATH} params={p} period={period} />}</div>
      <Suspense key={JSON.stringify([period.from, period.to])} fallback={<Skeleton rows={2} />}><Numbers user={user} period={period} /></Suspense>
      {(gifts || books) && <Suspense key={JSON.stringify(p)} fallback={<Skeleton rows={2} />}><Charts p={p} period={period} /></Suspense>}
      {gifts && <Suspense fallback={<Skeleton />}><RecentGifts /></Suspense>}
      <div className="a-grid">{books && <Suspense fallback={<Skeleton />}><Projects /></Suspense>}<Suspense fallback={<Skeleton />}><ActivityCard user={user} className={books ? "w4" : ""} /></Suspense></div>
    </>
  );
}

const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;
async function Numbers({ user, period }: { user: User; period: Period }) {
  const gifts = can(user, "donations.view"), books = can(user, "books.view");
  const [g, d, pr, b, news, missions, people] = await Promise.all([
    gifts || books ? giftStats(period) : null, gifts ? donorStats(period) : null, books ? projectStats() : null, books ? bookStats(period) : null,
    can(user, "newsletter.manage") ? one<{ n: number; fresh: number }>("select count(*)::int n, count(*) filter (where subscribed_at >= date_trunc('month', now()))::int fresh from subscribers where unsubscribed_at is null") : null,
    can(user, "missions.manage") ? one<{ open: number; todo: number }>("select (select count(*) from missions where status = 'open')::int as open, (select count(*) from commitments where status = 'submitted')::int todo") : null,
    can(user, "users.manage") ? memberCounts() : null,
  ]);
  const main = <T extends { currency: string }>(list: T[]) => list.find((x) => x.currency === "XOF") ?? list[0];
  const of = (s: string) => b!.expenses.filter((x) => x.status === s), count = (s: string) => of(s).reduce((n, x) => n + x.n, 0);
  return (
    <>
      <div className="a-kpis">
        {g && <Kpi title="Dons confirmés" icon="gift" value={<Sums list={g.received} />} change={<Change now={main(g.received)?.amount ?? 0} before={g.previous.find((x) => x.currency === main(g.received)?.currency)?.amount ?? (g.received.length ? 0 : main(g.previous)?.amount ?? 0)} />} lines={[plural(g.received.reduce((s, x) => s + x.n, 0), "don vérifié", "dons vérifiés")]} link={gifts ? ["/gestion/dons?etat=verified", "Voir les dons"] : undefined} />}
        {g && gifts && <Kpi title="Dons en attente" icon="clock" tone="orange" value={<Sums list={g.promised} />} lines={[plural(g.promised.reduce((s, x) => s + x.n, 0), "intention, non comptée comme reçue", "intentions, non comptées comme reçues"), `${plural(g.proofs, "preuve", "preuves")} à vérifier`, `${g.signing} en attente de signatures`]} link={["/gestion/dons?etat=proof_submitted", "Voir les preuves"]} />}
        {d && <Kpi title="Donateurs et partenaires" icon="hands" tone="blue" value={d.total} lines={[plural(d.active, "actif sur 12 mois", "actifs sur 12 mois"), plural(d.fresh, "nouveau sur la période", "nouveaux sur la période"), plural(d.accounts, "compte partenaire", "comptes partenaires")]} link={["/gestion/donateurs", "Voir la liste"]} />}
        {pr && <Kpi title="Projets" icon="heart" tone="navy" value={pr.total} lines={[plural(pr.active, "actif", "actifs"), plural(pr.closed, "terminé", "terminés"), ...(pr.paused ? [`${pr.paused} en pause`] : [])]} link={["/gestion/projets", "Voir les projets"]} />}
        {b && <Kpi title="Dépenses" icon="receipt" tone="red" value={<Sums list={b.now.map((x) => ({ currency: x.currency, amount: x.expense }))} />} lines={["Argent sorti, écarts de caisse compris", `${count("submitted")} en validation`, `${count("approved")} à payer`]} link={["/gestion/depenses", "Voir les dépenses"]} />}
        {b && <Kpi title="Argent disponible aujourd'hui" icon="wallet" value={<Sums list={b.cash} />} lines={[...b.now.slice(0, 1).flatMap((x) => [`Recettes de la période : ${formatMoney(x.income, x.currency)}`, `Dépenses de la période : ${formatMoney(x.expense, x.currency)}`])]} link={["/gestion/finances", "Vue financière"]} />}
        {missions && !books && <Kpi title="Missions ouvertes" icon="youth" tone="blue" value={missions.open} lines={[`${missions.todo} à valider`]} link={["/gestion/missions", "Voir les missions"]} />}
        {people && <Kpi title="Inscriptions sur le site" icon="youth" tone="blue" value={people.total} lines={[plural(people.fresh, "nouvelle sur 7 jours", "nouvelles sur 7 jours"), `${people.unconfirmed} avec un e-mail à confirmer`, `${people.waiting} à valider`]} link={["/gestion/acces", "Voir les personnes"]} />}
        {news && <Kpi title="Abonnés à la newsletter" icon="mail" tone="blue" value={news.n} lines={[plural(news.fresh, "nouveau ce mois-ci", "nouveaux ce mois-ci")]} link={["/gestion/newsletter", "Voir les adresses"]} />}
      </div>
      {g && gifts && g.pdf > 0 && <div className="note note-warn"><p>{g.pdf} décharge(s) attendent leur PDF. Le nom du signataire, la signature et le cachet doivent être ajoutés dans les paramètres.</p>{can(user, "donations.verify") && <ActionForm action={retryReceipts} submit="Créer les PDF en attente" className="" button="btn btn-outline btn-sm" />}</div>}
      {b && b.approvals > 0 && <p className="note note-warn">{plural(b.approvals, "opération attend", "opérations attendent")} une signature. <Link href="/gestion/validations">Ouvrir les validations</Link></p>}
    </>
  );
}

async function Charts({ p, period }: { p: Search; period: Period }) {
  const { list, currency } = await usedCurrencies(p.devise), parts = await giftsBy("project", period, currency);
  return <div className="a-grid"><Movement path={PATH} params={p} period={period} currency={currency} currencies={list} className="w8" />
    <Card title="Dons par projet" className="w4" aside={<span className="meta">{period.label}</span>}><Donut title="Dons par projet" rows={parts} currency={currency} empty="Aucun don confirmé sur cette période." /></Card></div>;
}
async function Projects() {
  const [list, details] = await Promise.all([budgets(), listProjects()]);
  const shown = list.filter((b) => b.status === "active").slice(0, 6);
  return <Card title="Projets actifs" className="w8" aside={<Link className="btn btn-outline btn-sm" href="/gestion/projets">Tous les projets</Link>}>{shown.length ? <div className="a-projects">{shown.map((b) => { const d = details.find((x) => x.id === b.id)!; return <ProjectCard key={b.id} b={b} icon={d.icon} description={d.description} />; })}</div> : <p className="meta">Aucun projet actif.</p>}</Card>;
}
