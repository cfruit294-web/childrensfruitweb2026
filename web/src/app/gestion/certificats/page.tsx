import type { Metadata } from "next";
import Link from "next/link";
import { Badge, Field, Select } from "@/components/dons/fields";
import { Filters } from "@/components/gestion/kit";
import { DataTable, day, PER_PAGE, pageOf, Pages, text, type Search } from "@/components/gestion/ui";
import { requirePermission } from "@/lib/auth";
import { CERTIFICATE_STATES, type CertificateStatus } from "@/lib/certificate-types";
import { getMissing, listCertificates } from "@/lib/certificates";
import { q } from "@/lib/db";

export const metadata: Metadata = { title: "Certificats" };
export default async function Page({ searchParams }: { searchParams: Promise<Search> }) {
  await requirePermission("certificates.view");
  const params = await searchParams, page = pageOf(params), search = text(params, "q"), asked = text(params, "etat"), state = Object.hasOwn(CERTIFICATE_STATES, asked) ? asked : "", course = /^\d{1,12}$/.test(text(params, "formation")) ? text(params, "formation") : "";
  const [rows, missing, courses, counts] = await Promise.all([listCertificates({ search, state, course, page, size: PER_PAGE }), getMissing(), q<{ id: number; title: string }>("select course_id id, max(course_title) title from certificates group by course_id order by 2"), q<{ status: CertificateStatus; n: number }>("select status, count(*)::int n from certificates group by status")]);
  const n = (...s: CertificateStatus[]) => counts.filter((c) => s.includes(c.status)).reduce((t, c) => t + c.n, 0);
  return (
    <><h1>Certificats</h1><p>Un certificat est demandé automatiquement quand un étudiant réussit une formation avec certificat. Le Fondateur approuve, puis le Vice-président. Le site le délivre ensuite avec les trois signatures autorisées.</p>
      {missing.length > 0 && <div className="note note-warn"><p><strong>Avant de pouvoir délivrer un certificat :</strong></p><ul>{missing.map((m) => <li key={m}>{m}</li>)}</ul></div>}
      <dl className="tiles">{([["Attendent le Fondateur", n("pending_founder")], ["Attendent le Vice-président", n("pending_president")], ["Approuvés, à délivrer", n("approved")], ["À corriger ou refusés", n("correction", "rejected")], ["Délivrés", n("issued")], ["Révoqués", n("revoked")]] as const).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      <Filters action="/gestion/certificats"><Field label="Nom, e-mail ou numéro" name="q" type="search" defaultValue={search} /><Select label="État" name="etat" options={Object.entries(CERTIFICATE_STATES).map(([k, v]) => [k, v[1]] as const)} empty="Tous" defaultValue={state} />
        <Select label="Formation" name="formation" options={courses.map((c) => [c.id, c.title] as const)} empty="Toutes" defaultValue={course} /><button className="btn btn-green btn-sm">Filtrer</button></Filters>
      <DataTable label="Certificats" head={["Étudiant", "Formation", "Demandé le", "Numéro", "État"]} empty={search || state || course ? "Aucun certificat ne correspond à ce filtre." : "Aucun certificat pour l'instant."}
        rows={rows.map((c) => ({ key: c.id, cells: [<Link key="n" href={`/gestion/certificats/${c.id}`}>{c.name}</Link>, c.course_title, day(c.created_at), c.number ?? "", <Badge key="e" status={CERTIFICATE_STATES[c.status][0]}>{CERTIFICATE_STATES[c.status][1]}</Badge>] }))} />
      <Pages path="/gestion/certificats" params={params} page={page} total={rows[0]?.total ?? 0} /></>
  );
}
