import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { after } from "next/server";
import { Field, Select } from "@/components/dons/fields";
import { ExamState, progressText, SeatState } from "@/components/gestion/exam-state";
import { ExportLinks } from "@/components/gestion/export-links";
import { Filters } from "@/components/gestion/kit";
import { DataTable, PER_PAGE, Pages, pageOf, stamp, text, type Search } from "@/components/gestion/ui";
import { closeLate, getResults, RESULT_STATES } from "@/lib/attempts";
import { requirePermission } from "@/lib/auth";
import { getCourse, getVersions } from "@/lib/courses";
import { tx } from "@/lib/db";
import { flushMail } from "@/lib/notify";

export const metadata: Metadata = { title: "Étudiants et résultats" };
export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Search> }) {
  await requirePermission("courses.manage");
  const { id } = await params, course = /^\d{1,12}$/.test(id) ? await getCourse(Number(id)) : undefined;
  if (!course) notFound();
  if (await tx((run) => closeLate(run, { course: course.id }))) after(flushMail);
  const p = await searchParams, page = pageOf(p), search = text(p, "q"), asked = text(p, "etat"), state = Object.hasOwn(RESULT_STATES, asked) ? asked : "", here = `/gestion/formations/${course.id}`;
  const [[v], rows] = await Promise.all([getVersions(course.id), getResults(course.id, { search, state, page, size: PER_PAGE })]);
  return (
    <><p><Link href={here}>← {v.title}</Link></p><div className="head"><h1>Étudiants et résultats</h1><ExportLinks params={{ formation: String(course.id), q: search, etat: state }} /></div>
      <Filters action={`${here}/resultats`}><Field label="Nom ou e-mail" name="q" type="search" defaultValue={search} /><Select label="État" name="etat" options={Object.entries(RESULT_STATES)} empty="Tous" defaultValue={state} /><button className="btn btn-green btn-sm">Filtrer</button></Filters>
      <DataTable label="Étudiants et résultats" head={["Étudiant", "Inscription", "Progression", "Examen", "Essais", "État"]} empty={search || state ? "Aucun étudiant ne correspond à ce filtre." : "Aucun étudiant inscrit pour l'instant."}
        rows={rows.map((r) => ({ key: r.id, cells: [<><Link key="n" href={`${here}/resultats/${r.id}`}>{r.name}</Link><small>{r.email}</small></>, <>{stamp(r.enrolled_at)}<small>Version {r.version}</small></>, progressText(r), <ExamState key="x" r={r} />, r.attempts || "", <SeatState key="e" r={r} />] }))} />
      <Pages path={`${here}/resultats`} params={p} page={page} total={rows[0]?.total ?? 0} /></>
  );
}
