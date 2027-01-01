import { counted, speak } from "@/lib/lang";
import { getLang, getSay } from "@/lib/lang-server";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "@/components/link";
import { SeriesCard } from "@/components/video/series-card";
import { VideoCard } from "@/components/video/video-card";
import { VideoSection } from "@/components/video/video-section";
import { getCatalog } from "@/lib/catalog";
import { categoryText, CATEGORY_IDS } from "@/lib/video";
import { pageMeta } from "@/lib/seo";
import { Breadcrumb } from "@/components/blog/breadcrumb";
import { Explore } from "@/components/explore";

export const revalidate = 600;
export async function generateMetadata(): Promise<Metadata> {
  const say = await getSay();
  return pageMeta({
    title: say("Découvrir nos vidéos par thème", "Browse our videos by topic"),
    description: say("Explorez les productions de Children's Fruit par thème : films chrétiens, enseignements bibliques, enfants, jeunesse et famille.", "Explore Children's Fruit productions by topic: Christian films, Bible teachings, children, youth and family."),
    path: "/webtv/decouvrir",
  });
}

export default async function Page() {
  const lang = await getLang(), say = speak(lang);
  const { series, featured, popular, inCategory } = await getCatalog();
  const themes = CATEGORY_IDS.map((id) => ({ id, list: inCategory(id) })).filter((t) => t.list.length);
  return (
    <>
      <Breadcrumb items={[{ name: "Web TV", href: "/webtv" }, { name: say("Découvrir", "Discover"), href: "/webtv/decouvrir" }]} />
      <header className="vhead"><h1>{say("Découvrir", "Discover")}</h1><p>{say("Choisissez un thème, une série ou laissez-vous guider.", "Choose a topic or a series, or let us guide you.")}</p></header>
      <div className="tiles">
        {themes.map(({ id, list }) => (
          <Link key={id} href={`/webtv/categorie/${id}`} className="tile">
            <Image src={list[0].thumbnail} alt="" fill sizes="(max-width: 640px) 50vw, 260px" />
            <span><strong>{categoryText(lang, id).label}</strong><small>{counted(lang)(list.length, "vidéo", "video")}</small></span>
          </Link>
        ))}
      </div>
      <VideoSection title={say("Notre sélection", "Our selection")}>{featured.map((v) => <VideoCard key={v.id} video={v} />)}</VideoSection>
      <VideoSection title={say("Séries", "Series")} href="/webtv/series" layout="wide">{series.map((s) => <SeriesCard key={s.id} series={s} />)}</VideoSection>
      <VideoSection title={say("Moins connues, à découvrir", "Lesser-known videos to discover")}>{popular.slice(-10).reverse().map((v) => <VideoCard key={v.id} video={v} />)}</VideoSection>
      <Explore pages={["live", "programmes", "evenements", "blog"]} />
    </>
  );
}
