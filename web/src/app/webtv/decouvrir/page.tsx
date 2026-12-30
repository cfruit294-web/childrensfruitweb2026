import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { SeriesCard } from "@/components/video/series-card";
import { VideoCard } from "@/components/video/video-card";
import { VideoSection } from "@/components/video/video-section";
import { getCatalog } from "@/lib/catalog";
import { CATEGORIES, CATEGORY_IDS, plural } from "@/lib/video";
import { pageMeta } from "@/lib/seo";
import { Breadcrumb } from "@/components/blog/breadcrumb";
import { Explore } from "@/components/explore";

export const revalidate = 600;
export const metadata: Metadata = pageMeta({
  title: "Découvrir nos vidéos par thème",
  description: "Explorez les productions de Children's Fruit par thème : films chrétiens, enseignements bibliques, enfants, jeunesse et famille.",
  path: "/webtv/decouvrir",
});

export default async function Page() {
  const { series, featured, popular, inCategory } = await getCatalog();
  const themes = CATEGORY_IDS.map((id) => ({ id, list: inCategory(id) })).filter((t) => t.list.length);
  return (
    <>
      <Breadcrumb items={[{ name: "Web TV", href: "/webtv" }, { name: "Découvrir", href: "/webtv/decouvrir" }]} />
      <header className="vhead"><h1>Découvrir</h1><p>Choisissez un thème, une série ou laissez-vous guider.</p></header>
      <div className="tiles">
        {themes.map(({ id, list }) => (
          <Link key={id} href={`/webtv/categorie/${id}`} className="tile">
            <Image src={list[0].thumbnail} alt="" fill sizes="(max-width: 640px) 50vw, 260px" />
            <span><strong>{CATEGORIES[id].label}</strong><small>{plural(list.length, "vidéo")}</small></span>
          </Link>
        ))}
      </div>
      <VideoSection title="Notre sélection">{featured.map((v) => <VideoCard key={v.id} video={v} />)}</VideoSection>
      <VideoSection title="Séries" href="/webtv/series" layout="wide">{series.map((s) => <SeriesCard key={s.id} series={s} />)}</VideoSection>
      <VideoSection title="Moins connues, à découvrir">{popular.slice(-10).reverse().map((v) => <VideoCard key={v.id} video={v} />)}</VideoSection>
      <Explore pages={["live", "programmes", "evenements", "blog"]} />
    </>
  );
}
