import { counted, speak } from "@/lib/lang";
import { getLang, getSay } from "@/lib/lang-server";
import type { Metadata } from "next";
import Form from "@/components/form";
import Link from "@/components/link";
import { notFound } from "next/navigation";
import { Breadcrumb } from "@/components/blog/breadcrumb";
import { BlogPagination } from "@/components/blog/pagination";
import { Check, entries, Field, Select } from "@/components/dons/fields";
import { CourseCard } from "@/components/formations/course-card";
import { text, type Search } from "@/components/gestion/ui";
import { getUser } from "@/lib/auth";
import { LEVELS } from "@/lib/course-types";
import { hasDb } from "@/lib/db";
import { DURATIONS, listCourses, publicCategories, STATES } from "@/lib/learning";
import { pageMeta } from "@/lib/seo";

const PER_PAGE = 12;
export async function generateMetadata({ searchParams }: { searchParams: Promise<Search> }): Promise<Metadata> {
  const say = await getSay(), filtered = Object.keys(await searchParams).length > 0;
  return { ...await pageMeta({ title: say("Formations chrétiennes en ligne", "Classroom: free Christian courses in English"), description: say("Suivez les formations de Children's Fruit à votre rythme : des vidéos et des textes, chapitre par chapitre, avec votre progression.", "Take Children's Fruit courses in English at your own pace, chapter by chapter, and follow your progress."), path: "/formations" }), robots: filtered ? { index: false, follow: true } : undefined };
}
/** Le site anglais, Classroom, montre les formations en anglais. Le site français montre toutes les formations. */
export default async function Page({ searchParams }: { searchParams: Promise<Search> }) {
  const lang = await getLang(), say = speak(lang);
  const p = await searchParams, user = await getUser(), one = (k: string, values: object) => (Object.hasOwn(values, text(p, k)) ? text(p, k) : "");
  const f = { search: text(p, "q"), category: /^\d{1,12}$/.test(text(p, "categorie")) ? text(p, "categorie") : "", level: one("niveau", LEVELS), duration: one("duree", DURATIONS), state: user ? one("etat", STATES) : "", certified: text(p, "certificat") === "on" };
  const page = /^[1-9]\d{0,3}$/.test(text(p, "page")) ? Number(text(p, "page")) : 1, filtered = Object.values(f).some(Boolean);
  const [{ items, total }, categories] = hasDb() ? await Promise.all([listCourses(user?.id ?? null, { ...f, language: lang === "en" ? "en" : undefined, page, perPage: PER_PAGE }), publicCategories()]) : [{ items: [], total: 0 }, []];
  if (page > 1 && !items.length) notFound();
  const href = (n: number) => `/formations?${new URLSearchParams({ ...(f.search && { q: f.search }), ...(f.category && { categorie: f.category }), ...(f.level && { niveau: f.level }), ...(f.duration && { duree: f.duration }), ...(f.state && { etat: f.state }), ...(f.certified && { certificat: "on" }), ...(n > 1 && { page: String(n) }) })}`.replace(/\?$/, "");
  return (
    <>
      <header className="h-page navy"><div className="container"><h1>{say("Formations", "Classroom")}</h1><p>{say("Apprenez à votre rythme, chapitre par chapitre", "Learn at your own pace, chapter by chapter")}</p><Breadcrumb items={[{ name: say("Accueil", "Home"), href: "/" }, { name: say("Formations", "Classroom"), href: "/formations" }]} /></div></header>
      <div className="don section"><div className="container">
        {(items.length > 0 || filtered) && <Form action="/formations" className="g-filters">
          <Field label={say("Rechercher", "Search")} name="q" type="search" maxLength={100} defaultValue={f.search} />
          {lang === "fr" && categories.length > 0 && <Select label="Catégorie" name="categorie" options={categories.map((c) => [c.id, c.name] as const)} empty={say("Toutes", "All")} defaultValue={f.category} />}
          <Select label={say("Niveau", "Level")} name="niveau" options={entries(LEVELS, lang)} empty={say("Tous", "All")} defaultValue={f.level} /><Select label={say("Durée", "Duration")} name="duree" options={entries(DURATIONS, lang)} empty={say("Toutes", "All")} defaultValue={f.duration} />
          {user && <Select label={say("Ma progression", "My progress")} name="etat" options={entries(STATES, lang)} empty={say("Toutes", "All")} defaultValue={f.state} />}
          <Check label={say("Avec certificat", "With a certificate")} name="certificat" defaultChecked={f.certified} /><button className="btn btn-green btn-sm">{say("Filtrer", "Filter")}</button></Form>}
        {filtered && <p role="status">{counted(lang)(total, "formation", "course")}. <Link href="/formations">{say("Tout afficher", "Show all")}</Link></p>}
        <h2 className="sr">{say("Les formations", "Courses")}</h2>
        {items.length ? <div className="f-grid">{items.map((c, i) => <CourseCard key={c.id} course={c} priority={i === 0} />)}</div>
          : <div className="panel center"><h3>{filtered ? say("Aucune formation trouvée", "No course found") : say("Les premières formations arrivent bientôt", "Our first courses in English are coming soon")}</h3><p>{filtered ? say("Essayez un autre mot ou un autre filtre.", "Try another word or another filter.") : say("En attendant, découvrez nos enseignements en vidéo.", "In the meantime, discover our video teachings.")}</p><Link href={filtered ? "/formations" : "/webtv"} className="btn btn-green">{filtered ? say("Voir toutes les formations", "See all courses") : say("Voir les vidéos", "Watch the videos")}</Link></div>}
        <BlogPagination page={page} pages={Math.ceil(total / PER_PAGE)} href={href} />
        <p className="center"><Link href="/certificat">{say("Vérifier un certificat", "Verify a certificate")}</Link>{lang === "en" && <> · <a href="/formations" hrefLang="fr" lang="fr">Formations en français</a></>}</p>
      </div></div>
    </>
  );
}
