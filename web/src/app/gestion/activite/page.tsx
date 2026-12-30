import type { Metadata } from "next";
import Link from "next/link";
import { Select } from "@/components/dons/fields";
import { Filters } from "@/components/gestion/kit";
import { DataTable, PER_PAGE, pageOf, Pages, stamp, text, type Search } from "@/components/gestion/ui";
import { recentActivity, recordLink, RECORD_TYPES, seenBy } from "@/lib/activity";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/permissions";

export const metadata: Metadata = { title: "Activité récente" };
export default async function Page({ searchParams }: { searchParams: Promise<Search> }) {
  const user = await requireUser(), p = await searchParams, page = pageOf(p), type = text(p, "type"), rows = await recentActivity(user, { limit: PER_PAGE, offset: (page - 1) * PER_PAGE, type });
  return (
    <><h1>Activité récente</h1><p>Seulement ce que votre rôle permet de voir.{can(user, "audit.view") && <> Le détail des changements est dans <Link href="/gestion/audit">l&apos;historique des actions</Link>.</>}</p>
      <Filters action="/gestion/activite"><Select label="Type" name="type" empty="Tous" options={seenBy(user).map((t) => [t, RECORD_TYPES[t]] as const)} defaultValue={type} /><button className="btn btn-outline btn-sm">Filtrer</button></Filters>
      <DataTable label="Activité" empty="Aucune activité." head={["Date", "Personne", "Action", "Élément"]} rows={rows.map((a) => { const href = recordLink(a), name = `${RECORD_TYPES[a.record_type]} ${a.record_id}`; return { key: a.id, cells: [stamp(a.created_at), a.actor, a.action, href ? <Link href={href}>{name}</Link> : name] }; })} />
      <Pages path="/gestion/activite" params={p} page={page} total={rows[0]?.total ?? 0} /></>
  );
}
