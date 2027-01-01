import { speak, to } from "@/lib/lang";
import { getLang, getSay } from "@/lib/lang-server";
import type { Metadata } from "next";
import Link from "@/components/link";
import { Fragment, type ReactNode } from "react";
import { JsonLd } from "@/components/blog/breadcrumb";
import { ContinueWatching } from "@/components/video/continue-watching";
import { SeriesCard } from "@/components/video/series-card";
import { VideoCard } from "@/components/video/video-card";
import { VideoHero } from "@/components/video/video-hero";
import { VideoSection } from "@/components/video/video-section";
import { getCatalog } from "@/lib/catalog";
import { categoryText, isCategory, type VideoItem } from "@/lib/video";
import { pageMeta } from "@/lib/seo";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import { ORG } from "@/lib/structured";
import { Explore } from "@/components/explore";

export const revalidate = 600;
export async function generateMetadata(): Promise<Metadata> {
  const say = await getSay();
  return pageMeta({
    title: say("Web TV chrétienne : films, séries, enfants", "Christian Web TV: films, series, children"),
    description: say("Regardez gratuitement les films, séries, enseignements bibliques et programmes pour enfants de Children's Fruit, la Web TV chrétienne d'Abidjan.", "Watch Children's Fruit films, series, Bible teachings and children's programmes for free on the Christian Web TV from Abidjan."),
    path: "/webtv",
  });
}

const cards = (videos: VideoItem[], variant?: "film") => videos.slice(0, 12).map((v) => <VideoCard key={v.id} video={v} variant={variant} />);

export default async function Page() {
  const lang = await getLang(), say = speak(lang);
  const { videos, series, featured, popular, sections, inCategory } = await getCatalog();

  function section(id: string): ReactNode {
    if (id === "featured") return featured.length > 1 && <VideoSection title={say("À la une", "Featured")} href="/webtv/decouvrir">{cards(featured.slice(1))}</VideoSection>;
    if (id === "recentes") return <VideoSection title={say("Récemment ajoutées", "Recently added")} href="/webtv/videos">{cards(videos)}</VideoSection>;
    if (id === "series") return series.length > 0 && <VideoSection title={say("Séries et épisodes", "Series and episodes")} href="/webtv/series" layout="wide">{series.slice(0, 4).map((s) => <SeriesCard key={s.id} series={s} />)}</VideoSection>;
    if (!isCategory(id)) return null;
    const list = inCategory(id);
    return list.length > 0 && <VideoSection title={categoryText(lang, id).title} href={`/webtv/categorie/${id}`}>{cards(list, id === "films" ? "film" : undefined)}</VideoSection>;
  }

  return (
    <>
      <JsonLd data={{ "@context": "https://schema.org", "@type": "CollectionPage", name: `Web TV ${SITE_NAME}`, url: SITE_URL + to(lang, "/webtv"), inLanguage: lang, isAccessibleForFree: true, publisher: { "@type": "NGO", ...ORG, name: SITE_NAME, url: SITE_URL }, mainEntity: { "@type": "ItemList", itemListElement: videos.slice(0, 12).map((v, i) => ({ "@type": "ListItem", position: i + 1, name: v.title, url: SITE_URL + to(lang, v.href) })) } }} />
      <h1 className="sr">{say("Web TV Children's Fruit", "Children's Fruit Web TV")}</h1>
      <div className="tv-cols">
        <div className="tv-col">
          {featured[0] && <VideoHero video={featured[0]} />}
          <ContinueWatching videos={videos} episodes={Object.fromEntries(series.map((s) => [s.id, s.episodes.map((e) => e.id)]))} />
          {sections.map((id) => <Fragment key={id}>{section(id)}</Fragment>)}
        </div>
        <aside className="vaside" aria-label={say("Les plus regardées", "Most watched")}>
          <section>
            <div className="vsection-head"><h2>{say("Les plus regardées", "Most watched")}</h2><Link href="/webtv/videos?tri=vues" className="see-all">{say("Voir tout", "See all")}<span className="sr"> : {say("Les plus regardées", "Most watched")}</span></Link></div>
            <div className="vlist">{popular.slice(0, 8).map((v, i) => <VideoCard key={v.id} video={v} variant="row" number={i + 1} />)}</div>
          </section>
        </aside>
      </div>
      <Explore pages={["programmes", "evenements", "blog", "don"]} />
    </>
  );
}
