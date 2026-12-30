import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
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
import { CATEGORIES } from "@/lib/video";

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
  if (video.href !== `/webtv/${slug}`) permanentRedirect(video.href);
  return { video, source: catalog.channel.videos.find((v) => v.id === id)!, catalog };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { video } = await load(props);
  const kind = video.series ? `Épisode de la série chrétienne ${video.series.title}` : video.categories[0] ? CATEGORIES[video.categories[0]].title : "Vidéo";
  return pageMeta({ title: clip(video.title, 60), path: video.href, image: video.thumbnail, type: "video.other", description: clip(video.short ? `${video.title}. ${video.short}` : `${video.title}. ${kind}, à regarder gratuitement sur Children's Fruit, la Web TV chrétienne d'Abidjan.`) });
}

export default async function Page(props: Props) {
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
    video.series ? { name: video.series.title, href: video.series.href } : { name: "Toutes les vidéos", href: "/webtv/videos" },
    { name: video.title, href: video.href },
  ];
  const [programs, articles] = [await programsForVideo(video), await articlesForVideo(video)];
  const data = {
      "@context": "https://schema.org",
      "@type": "VideoObject",
      name: video.title,
      description: source.description || video.title,
      thumbnailUrl: [video.thumbnail],
      uploadDate: video.publishedAt,
      ...(video.seconds && { duration: `PT${video.seconds}S` }),
      ...(source.embeddable && { embedUrl: `https://www.youtube.com/embed/${video.id}` }),
      url: SITE_URL + video.href,
      interactionStatistic: { "@type": "InteractionCounter", interactionType: { "@type": "WatchAction" }, userInteractionCount: video.views },
      publisher: { "@type": "Organization", name: SITE_NAME, url: SITE_URL },
      ...(show && { isPartOf: { "@type": "TVSeries", name: show.title, url: SITE_URL + show.href } }),
  };

  return (
    <div className="tv-cols">
      <JsonLd data={data} />
      <article className="tv-col watch">
        <VideoPlayer key={video.id} id={video.id} title={video.title} embeddable={source.embeddable} seconds={video.seconds} />
        <Breadcrumb items={crumbs} />
        <h1>{video.title}</h1>
        <p className="vmeta">
          <span>{formatNumber(video.views)} vues</span>
          <time dateTime={video.publishedAt}>{formatDate(video.publishedAt)}</time>
          {index >= 0 && <span>Épisode {index + 1} sur {show!.episodes.length}</span>}
        </p>
        <div className="vactions">
          {next && <Link href={next.href} className="btn btn-orange"><Icon name="right" />Épisode suivant</Link>}
          <FavoriteButton id={video.id} />
          <ShareButton title={video.title} href={video.href} />
          <a className="btn btn-ghost" href={`https://www.youtube.com/watch?v=${video.id}`} target="_blank" rel="noopener noreferrer">
            <Icon name="like" />J&apos;aime sur YouTube{source.likes ? ` (${formatNumber(source.likes)})` : ""}
          </a>
          {show && <FollowButton id={show.id} latest={show.latest.publishedAt} />}
        </div>
        <nav className="chips" aria-label="Catégories de la vidéo">
          {video.series && <Link href={video.series.href}>Série : {video.series.title}</Link>}
          {video.categories.map((c) => <Link key={c} href={`/webtv/categorie/${c}`}>{CATEGORIES[c].label}</Link>)}
        </nav>
        {source.description && (
          source.description.length > 320 ? (
            <details className="vdesc"><summary>Description</summary><p>{source.description}</p></details>
          ) : <div className="vdesc"><h2>Description</h2><p>{source.description}</p></div>
        )}
        <Comments key={video.id} video={video.id} href={video.href} />
        <nav className="further" aria-labelledby="further-t">
          <h2 id="further-t">Pour aller plus loin</h2>
          <ul>
            {programs.map((p) => <li key={p.id}><Link href={`/programmes#${p.id}`}>{p.title}</Link><p>{p.text}</p></li>)}
            {articles.map((a) => <li key={a.slug}><Link href={a.href}>{a.fr.title}</Link><p>Sur le blog, {formatDate(a.date)}</p></li>)}
          </ul>
        </nav>
      </article>
      <VideoRecommendations
        current={video.id}
        groups={[
          { title: show ? `Épisodes de ${show.title}` : "", videos: show?.episodes ?? [], numbered: true },
          { title: "Productions similaires", videos: similar },
          { title: "Vidéos recommandées", videos: recommended },
          { title: "Dernières publications", videos: latest },
        ]}
      />
    </div>
  );
}
