import type { Metadata } from "next";
import Link from "next/link";
import { after } from "next/server";
import { Badge, Field, Select } from "@/components/dons/fields";
import { ExamState, progressText, scoreText, SeatState } from "@/components/gestion/exam-state";
import { ExportLinks } from "@/components/gestion/export-links";
import { Filters } from "@/components/gestion/kit";
import { DataTable, day, PER_PAGE, Pages, pageOf, stamp, text, type Search } from "@/components/gestion/ui";
import { closeLate, getResults, RESULT_STATES } from "@/lib/attempts";
import { requirePermission } from "@/lib/auth";
import { q, tx } from "@/lib/db";
import { flushMail } from "@/lib/notify";
import { getStudents, STUDENT_STATES } from "@/lib/students";

export const metadata: Metadata = { title: "Étudiants et résultats" };
const HERE = "/gestion/formations/etudiants";
export default async function Page({ searchParams }: { searchParams: Promise<Search> }) {
  await requirePermission("courses.manage");
  if (await tx((run) => closeLate(run, { all: true }))) after(flushMail);
  const p = await searchParams, page = pageOf(p), search = text(p, "q"), results = text(p, "vue") === "resultats", states = results ? RESULT_STATES : STUDENT_STATES, state = Object.hasOwn(states, text(p, "etat")) ? text(p, "etat") : "", course = /^\d{1,12}$/.test(text(p, "formation")) ? text(p, "formation") : "";
  const tabs = <nav className="actions g-tabs" aria-label="Affichage">{([["", "Étudiants"], ["resultats", "Résultats"]] as const).map(([v, label]) => <Link key={v} href={v ? `${HERE}?vue=${v}` : HERE} className={`btn btn-sm ${(v === "resultats") === results ? "btn-green" : "btn-outline"}`} aria-current={(v === "resultats") === results ? "page" : undefined}>{label}</Link>)}</nav>;
  const filter = <><Field label="Nom ou e-mail" name="q" type="search" defaultValue={search} /><Select label="État" name="etat" options={Object.entries(states)} empty="Tous" defaultValue={state} /></>, none = "Aucun étudiant ne correspond à ce filtre.";
  if (results) {
    const [rows, courses] = await Promise.all([getResults(course ? Number(course) : null, { search, state, page, size: PER_PAGE }), q<{ id: number; title: string }>("select c.id, v.title from courses c join course_versions v on v.course_id = c.id and v.number = (select max(number) from course_versions where course_id = c.id and status = 'published') order by v.title")]);
    return (
      <><div className="head"><h1>Étudiants et résultats</h1><ExportLinks params={{ formation: course, q: search, etat: state }} /></div>{tabs}
        <Filters action={HERE}><input type="hidden" name="vue" value="resultats" />{filter}<Select label="Formation" name="formation" options={courses.map((c) => [c.id, c.title] as const)} empty="Toutes" defaultValue={course} /><button className="btn btn-green btn-sm">Filtrer</button></Filters>
        <DataTable label="Résultats" head={["Étudiant", "Formation", "Progression", "Examen", "Essais", "État", ""]} empty={search || state || course ? none : "Aucune inscription pour l'instant."}
          rows={rows.map((r) => ({ key: r.id, cells: [<><Link key="n" href={`${HERE}/${r.user_id}`}>{r.name}</Link><small>{r.email}</small></>, <>{r.course}<small>Inscription : {stamp(r.enrolled_at)}</small></>, progressText(r), <ExamState key="x" r={r} />, r.attempts || "", <SeatState key="e" r={r} />, <Link key="c" href={`/gestion/formations/${r.course_id}/resultats/${r.id}`} aria-label={`Copies de ${r.name}, ${r.course}`}>{r.waiting ? "Corriger" : "Copies"}</Link>] }))} />
        <Pages path={HERE} params={p} page={page} total={rows[0]?.total ?? 0} /></>
    );
  }
  const rows = await getStudents({ search, state, page, size: PER_PAGE });
  return (
    <><h1>Étudiants et résultats</h1>{tabs}
      <Filters action={HERE}>{filter}<button className="btn btn-green btn-sm">Filtrer</button></Filters>
      <DataTable label="Étudiants" head={["Étudiant", "Compte créé", "Formations", "Terminées", "Moyenne", "Compte"]} empty={search || state ? none : "Aucun étudiant pour l'instant."}
        rows={rows.map((u) => ({ key: u.id, cells: [<><Link key="n" href={`${HERE}/${u.id}`}>{u.name}</Link><small>{u.email}</small></>, day(u.created_at), u.courses, u.completed, u.average === null ? "" : `${scoreText(u.average)} sur 100`, <Badge key="e" status={!u.active ? "cancelled" : !u.verified || (u.minor && !u.consent) ? "pending" : "verified"}>{!u.active ? "Désactivé" : !u.verified ? "E-mail à confirmer" : u.minor && !u.consent ? "Accord parental manquant" : "Actif"}</Badge>] }))} />
      <Pages path={HERE} params={p} page={page} total={rows[0]?.total ?? 0} /></>
  );
}
