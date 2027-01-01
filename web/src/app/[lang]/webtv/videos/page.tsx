import { getSay } from "@/lib/lang-server";
import type { Metadata } from "next";
import { Suspense } from "react";
import { VideoCard } from "@/components/video/video-card";
import { VideoSearch } from "@/components/video/video-search";
import { getCatalog } from "@/lib/catalog";
import { CATEGORIES, categoryText, normalize } from "@/lib/video";
import { pageMeta } from "@/lib/seo";
import { Breadcrumb } from "@/components/blog/breadcrumb";
import { Explore } from "@/components/explore";

export const revalidate = 600;
export async function generateMetadata(): Promise<Metadata> {
  const say = await getSay();
  return pageMeta({
    title: say("Toutes nos vidéos chrétiennes", "All our Christian videos"),
    description: say("Recherchez et filtrez toutes les vidéos de Children's Fruit : films, séries, enseignements, enfants, jeunesse et famille.", "Search and filter all Children's Fruit videos: films, series, teachings, children, youth and family."),
    path: "/webtv/videos",
  });
}

export default async function Page() {
  const say = await getSay();
  const { videos, channel } = await getCatalog();
  const intro = channel.description.slice(0, 60);
  const texts = Object.fromEntries(videos.map((v) => {
    const { description, tags } = channel.videos.find((x) => x.id === v.id)!;
    const own = intro && description.startsWith(intro) ? "" : description.slice(0, 1500);
    return [v.id, normalize([v.title, v.label, v.labelEn, v.series?.title, ...v.categories.flatMap((c) => [CATEGORIES[c].title, categoryText("en", c).title]), ...tags, own].join(" "))];
  }));
  return (
    <>
      <Breadcrumb items={[{ name: "Web TV", href: "/webtv" }, { name: say("Toutes les vidéos", "All videos"), href: "/webtv/videos" }]} />
      <header className="vhead"><h1>{say("Toutes les vidéos", "All videos")}</h1></header>
      {/* Sans JavaScript, et pour les moteurs de recherche : la liste complète. */}
      <Suspense fallback={<div className="vgrid">{videos.map((v) => <VideoCard key={v.id} video={v} />)}</div>}>
        <VideoSearch videos={videos} texts={texts} />
      </Suspense>
      <Explore pages={["series", "programmes", "blog", "don"]} />
    </>
  );
}
