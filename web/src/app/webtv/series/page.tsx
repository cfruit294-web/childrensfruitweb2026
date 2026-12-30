import type { Metadata } from "next";
import { CategoryNavigation } from "@/components/video/category-navigation";
import { SeriesCard } from "@/components/video/series-card";
import { getCatalog } from "@/lib/catalog";
import { pageMeta } from "@/lib/seo";
import { Breadcrumb } from "@/components/blog/breadcrumb";
import { Explore } from "@/components/explore";

export const revalidate = 600;
export const metadata: Metadata = pageMeta({
  title: "Séries chrétiennes, tous les épisodes",
  description: "Énigme, Cœur brisé et les autres séries chrétiennes de Children's Fruit : regardez gratuitement tous les épisodes, dans l'ordre.",
  path: "/webtv/series",
});

export default async function Page() {
  const { series } = await getCatalog();
  return (
    <>
      <Breadcrumb items={[{ name: "Web TV", href: "/webtv" }, { name: "Séries", href: "/webtv/series" }]} />
      <header className="vhead"><h1>Séries</h1><p>Tous les épisodes, dans l&apos;ordre.</p></header>
      <CategoryNavigation current="series" />
      <h2 className="sr">Nos séries</h2>
      <div className="vgrid vgrid-wide">{series.map((s) => <SeriesCard key={s.id} series={s} />)}</div>
      <Explore pages={["films", "programmes", "blog", "don"]} />
    </>
  );
}
