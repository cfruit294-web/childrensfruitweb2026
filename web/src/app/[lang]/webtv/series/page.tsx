import { getSay } from "@/lib/lang-server";
import type { Metadata } from "next";
import { CategoryNavigation } from "@/components/video/category-navigation";
import { SeriesCard } from "@/components/video/series-card";
import { getCatalog } from "@/lib/catalog";
import { pageMeta } from "@/lib/seo";
import { Breadcrumb } from "@/components/blog/breadcrumb";
import { Explore } from "@/components/explore";

export const revalidate = 600;
export async function generateMetadata(): Promise<Metadata> {
  const say = await getSay();
  return pageMeta({
    title: say("Séries chrétiennes, tous les épisodes", "Christian series, every episode"),
    description: say("Énigme, Cœur brisé et les autres séries chrétiennes de Children's Fruit : regardez gratuitement tous les épisodes, dans l'ordre.", "Énigme, Cœur brisé and the other Christian series from Children's Fruit: watch every episode for free, in order."),
    path: "/webtv/series",
  });
}

export default async function Page() {
  const say = await getSay();
  const { series } = await getCatalog();
  return (
    <>
      <Breadcrumb items={[{ name: "Web TV", href: "/webtv" }, { name: say("Séries", "Series"), href: "/webtv/series" }]} />
      <header className="vhead"><h1>{say("Séries", "Series")}</h1><p>{say("Tous les épisodes, dans l'ordre.", "Every episode, in order.")}</p></header>
      <CategoryNavigation current="series" />
      <h2 className="sr">{say("Nos séries", "Our series")}</h2>
      <div className="vgrid vgrid-wide">{series.map((s) => <SeriesCard key={s.id} series={s} />)}</div>
      <Explore pages={["films", "programmes", "blog", "don"]} />
    </>
  );
}
