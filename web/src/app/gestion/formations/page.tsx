import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "@/components/dons/action-form";
import { Badge, Field, Select } from "@/components/dons/fields";
import { Filters } from "@/components/gestion/kit";
import { DataTable, Fold, PER_PAGE, Pages, pageOf, text, type Search } from "@/components/gestion/ui";
import { requirePermission } from "@/lib/auth";
import { courseState, LEVELS, type CourseStatus, type Level } from "@/lib/course-types";
import { getCategories } from "@/lib/courses";
import { q } from "@/lib/db";
import { plural } from "@/lib/video";
import { getStats } from "@/lib/students";
import { newCourse } from "./actions";

export const metadata: Metadata = { title: "Formations" };
const STATES = { draft: "Hors ligne", published: "En ligne", archived: "Archivées" };
type Row = { id: number; status: CourseStatus; title: string; level: Level; category: string | null; live: boolean; draft: boolean; certified: boolean; chapters: number; lessons: number; total: number };
export default async function Page({ searchParams }: { searchParams: Promise<Search> }) {
  await requirePermission("courses.manage");
  const params = await searchParams, page = pageOf(params), search = text(params, "q"), asked = text(params, "etat"), state = Object.hasOwn(STATES, asked) ? asked : "", category = /^\d{1,12}$/.test(text(params, "categorie")) ? text(params, "categorie") : "", diploma = ["oui", "non"].includes(text(params, "certificat")) ? text(params, "certificat") : "";
  const [stats, categories, rows] = await Promise.all([getStats(), getCategories(), q<Row>(
    `select c.id, c.status, v.title, v.level, k.name category, v.status = 'draft' draft, v.certified, exists (select 1 from course_versions where course_id = c.id and status = 'published') live,
      (select count(*) from chapters where version_id = v.id)::int chapters, (select count(*) from lessons where version_id = v.id)::int lessons, count(*) over ()::int total
     from courses c join course_versions v on v.course_id = c.id and v.number = (select max(number) from course_versions where course_id = c.id) left join course_categories k on k.id = c.category_id
     where ($1 = '' and c.status <> 'archived' or c.status = $1) and ($2 = '' or c.category_id::text = $2) and v.title ilike $3 and ($4 = '' or v.certified = ($4 = 'oui')) order by c.id desc limit ${PER_PAGE} offset ${(page - 1) * PER_PAGE}`,
    [state, category, `%${search.replace(/[\\%_]/g, "\\$&")}%`, diploma])]);
  const options = categories.map((c) => [c.id, c.name] as const), filtered = Boolean(search || state || category || diploma);
  return (
    <><div className="head"><h1>Formations</h1><Link className="btn btn-outline btn-sm" href="/gestion/formations/etudiants">Étudiants et résultats</Link></div>
      <dl className="tiles">{([["Étudiants", stats.students], ["Actifs depuis 30 jours", stats.active], ["Formations en ligne", stats.courses], ["Inscriptions", stats.enrollments], ["Formations terminées", stats.completed], ["Examens rendus", stats.exams],
        ["Moyenne aux examens", stats.average === null ? "Aucune note" : `${stats.average.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} sur 100`], ["Réussite à l'examen", stats.sat ? `${stats.passed} sur ${stats.sat}` : "Aucun examen"], ["Certificats en attente", stats.asked], ["Certificats délivrés", stats.issued]] as const).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      {stats.waiting > 0 && <p className="note note-warn">{plural(stats.waiting, "copie")} à corriger. <Link href="/gestion/formations/etudiants?vue=resultats&etat=corriger">Voir</Link></p>}
      <Fold title="Créer une formation" open={!rows.length && !filtered}><ActionForm action={newCourse} submit="Créer la formation">
        <Field label="Titre" name="title" required maxLength={150} /><Select label="Catégorie" name="category_id" options={options} empty="Sans catégorie" />
        <p className="meta">La formation commence en brouillon. Vous ajoutez ensuite ses chapitres et ses leçons, et vous choisissez dans « Présentation » si elle donne un certificat.</p></ActionForm></Fold>
      <Filters action="/gestion/formations"><Field label="Titre" name="q" type="search" defaultValue={search} /><Select label="État" name="etat" options={Object.entries(STATES)} empty="Toutes, sauf archivées" defaultValue={state} />
        <Select label="Catégorie" name="categorie" options={options} empty="Toutes" defaultValue={category} /><Select label="Certificat" name="certificat" options={[["oui", "Avec certificat"], ["non", "Sans certificat"]]} empty="Toutes" defaultValue={diploma} /><button className="btn btn-green btn-sm">Filtrer</button></Filters>
      <DataTable label="Formations" head={["Formation", "Catégorie", "Niveau", "Contenu", "Certificat", "État"]} empty={filtered ? "Aucune formation ne correspond à ce filtre." : "Aucune formation pour l'instant."}
        rows={rows.map((r) => { const [badge, label] = courseState(r.status, r.live, r.draft); return { key: r.id, cells: [<Link key="t" href={`/gestion/formations/${r.id}`}>{r.title}</Link>, r.category ?? "", LEVELS[r.level], `${plural(r.chapters, "chapitre")}, ${plural(r.lessons, "leçon")}`, r.certified ? "Oui" : "Non", <Badge key="e" status={badge}>{label}</Badge>] }; })} />
      <Pages path="/gestion/formations" params={params} page={page} total={rows[0]?.total ?? 0} /></>
  );
}
