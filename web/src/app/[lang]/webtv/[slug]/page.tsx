import { speak, to } from "@/lib/lang";
import { getLang, go } from "@/lib/lang-server";
import type { Metadata } from "next";
import Link from "@/components/link";
import { notFound } from "next/navigation";
import { Breadcrumb, JsonLd } from "@/components/blog/breadcrumb";
import { FavoriteButton, FollowButton, ShareButton } from "@/components/video/actions";
import { Comments } from "@/components/video/comments";
import { Icon } from "@/components/video/icon";
import { VideoPlayer } from "@/components/video/video-player";
import { VideoRecommendations } from "@/components/video/video-recommendations";
import { getCatalog } from "@/lib/catalog";
import { articlesForVideo, programsForVideo } from "@/lib/links";
import { clip, pageMeta } from "@/lib/seo";
import { formatDate, formatNumber, SITE_NAME, SITE_URL } from "@/lib/site";
import { categoryText } from "@/lib/video";

export const revalidate = 600;
type Props = { params: Promise<{ slug: string }> };

export async function generateStaticParams() {
  return (await getCatalog()).videos.map((v) => ({ slug: v.href.split("/").pop()! }));
}

// L'adresse finit par l'identifiant YouTube. Seules les vidéos de la chaîne s'affichent.
async function load({ params }: Props) {
  const { slug } = await params;
  const catalog = await getCatalog();
  const id = slug.slice(-11);
  const video = catalog.videos.find((v) => v.id === id);
  if (!video) notFound();
  if (video.href !== `/webtv/${slug}`) await go(video.href, true);
  return { video, source: catalog.channel.videos.find((v) => v.id === id)!, catalog };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const lang = await getLang(), say = speak(lang);
  const { video } = await load(props);
  const kind = video.series ? say(`Épisode de la série chrétienne ${video.series.title}`, `Episode of the Christian series ${video.series.title}`) : video.categories[0] ? categoryText(lang, video.categories[0]).title : say("Vidéo", "Video");
  return pageMeta({ title: clip(video.title, 60), path: video.href, image: video.thumbnail, type: "video.other", description: clip(say(video.short, video.shortEn) ? `${video.title}. ${say(video.short, video.shortEn)}` : say(`${video.title}. ${kind}, à regarder gratuitement sur Children's Fruit, la Web TV chrétienne d'Abidjan.`, `${video.title}. ${kind}, free to watch on Children's Fruit, the Christian Web TV from Abidjan.`)) });
}

export default async function Page(props: Props) {
  const lang = await getLang(), say = speak(lang);
  const { video, source, catalog } = await load(props);
  const show = catalog.series.find((s) => s.id === video.series?.id);
  const index = show ? show.episodes.findIndex((e) => e.id === video.id) : -1;
  const next = show?.episodes[index + 1];
  const others = catalog.videos.filter((v) => v.id !== video.id && (!show || v.series?.id !== show.id));
  const similar = others.filter((v) => v.categories.some((c) => video.categories.includes(c))).slice(0, 5);
  const recommended = catalog.popular.filter((v) => others.includes(v) && !similar.includes(v)).slice(0, 5);
  const latest = others.filter((v) => !similar.includes(v) && !recommended.includes(v)).slice(0, 4);

  const crumbs = [
    { name: "Web TV", href: "/webtv" },
    video.series ? { name: video.series.title, href: video.series.href } : { name: say("Toutes les vidéos", "All videos"), href: "/webtv/videos" },
    { name: video.title, href: video.href },
  ];
  const [programs, articles] = [await programsForVideo(lang, video), await articlesForVideo(video)];
  const data = {
      "@context": "https://schema.org",
      "@type": "VideoObject",
      name: video.title,
      description: source.description || video.title,
      thumbnailUrl: [video.thumbnail],
      uploadDate: video.publishedAt,
      ...(video.seconds && { duration: `PT${video.seconds}S` }),
      ...(source.embeddable && { embedUrl: `https://www.youtube.com/embed/${video.id}` }),
      url: SITE_URL + to(lang, video.href),
      interactionStatistic: { "@type": "InteractionCounter", interactionType: { "@type": "WatchAction" }, userInteractionCount: video.views },
      publisher: { "@type": "Organization", name: SITE_NAME, url: SITE_URL },
      ...(show && { isPartOf: { "@type": "TVSeries", name: show.title, url: SITE_URL + to(lang, show.href) } }),
  };

  return (
    <div className="tv-cols">
      <JsonLd data={data} />
      <article className="tv-col watch">
        <VideoPlayer key={video.id} id={video.id} title={video.title} embeddable={source.embeddable} seconds={video.seconds} />
        <Breadcrumb items={crumbs} />
        <h1>{video.title}</h1>
        <p className="vmeta">
          <span>{formatNumber(video.views, lang)} {say("vues", "views")}</span>
          <time dateTime={video.publishedAt}>{formatDate(video.publishedAt, lang)}</time>
          {index >= 0 && <span>{say("Épisode", "Episode")} {index + 1} {say("sur", "of")} {show!.episodes.length}</span>}
        </p>
        <div className="vactions">
          {next && <Link href={next.href} className="btn btn-orange"><Icon name="right" />{say("Épisode suivant", "Next episode")}</Link>}
          <FavoriteButton id={video.id} />
          <ShareButton title={video.title} href={video.href} />
          <a className="btn btn-ghost" href={`https://www.youtube.com/watch?v=${video.id}`} target="_blank" rel="noopener noreferrer">
            <Icon name="like" />{say("J'aime sur YouTube", "Like on YouTube")}{source.likes ? ` (${formatNumber(source.likes, lang)})` : ""}
          </a>
          {show && <FollowButton id={show.id} latest={show.latest.publishedAt} />}
        </div>
        <nav className="chips" aria-label={say("Catégories de la vidéo", "Video categories")}>
          {video.series && <Link href={video.series.href}>{say("Série :", "Series:")} {video.series.title}</Link>}
          {video.categories.map((c) => <Link key={c} href={`/webtv/categorie/${c}`}>{categoryText(lang, c).label}</Link>)}
        </nav>
        {source.description && (
          source.description.length > 320 ? (
            <details className="vdesc"><summary>Description</summary><p>{source.description}</p></details>
          ) : <div className="vdesc"><h2>Description</h2><p>{source.description}</p></div>
        )}
        <Comments key={video.id} video={video.id} href={video.href} />
        <nav className="further" aria-labelledby="further-t">
          <h2 id="further-t">{say("Pour aller plus loin", "Go further")}</h2>
          <ul>
            {programs.map((p) => <li key={p.id}><Link href={`/programmes#${p.id}`}>{p.title}</Link><p>{p.text}</p></li>)}
            {articles.map((a) => <li key={a.slug}><Link href={a.href}>{(lang === "en" && a.en ? a.en : a.fr).title}</Link><p>{say("Sur le blog,", "On the blog,")} {formatDate(a.date, lang)}</p></li>)}
          </ul>
        </nav>
      </article>
      <VideoRecommendations
        current={video.id}
        groups={[
          { title: show ? say(`Épisodes de ${show.title}`, `Episodes of ${show.title}`) : "", videos: show?.episodes ?? [], numbered: true },
          { title: say("Productions similaires", "Similar productions"), videos: similar },
          { title: say("Vidéos recommandées", "Recommended videos"), videos: recommended },
          { title: say("Dernières publications", "Latest videos"), videos: latest },
        ]}
      />
    </div>
  );
}
