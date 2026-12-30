import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { Breadcrumb, JsonLd } from "@/components/blog/breadcrumb";
import { Explore } from "@/components/explore";
import { clip, pageMeta } from "@/lib/seo";
import { FollowButton, ShareButton } from "@/components/video/actions";
import { Icon } from "@/components/video/icon";
import { VideoCard } from "@/components/video/video-card";
import { VideoSection } from "@/components/video/video-section";
import { getCatalog } from "@/lib/catalog";
import { formatDate, SITE_NAME, SITE_URL } from "@/lib/site";
import { plural } from "@/lib/video";

export const revalidate = 600;
type Props = { params: Promise<{ slug: string }> };

export async function generateStaticParams() {
  return (await getCatalog()).series.map((s) => ({ slug: s.href.split("/").pop()! }));
}

async function load({ params }: Props) {
  const { slug } = await params;
  const { series } = await getCatalog();
  const show = series.find((s) => s.href.endsWith(`/${slug}`));
  if (show) return show;
  const old = series.find((s) => s.id === slug);
  if (old) permanentRedirect(old.href);
  notFound();
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const s = await load(props);
  const count = `${plural(s.episodes.length, "épisode")} à regarder gratuitement`;
  return pageMeta({ title: `${s.title}, série chrétienne`, path: s.href, image: s.thumbnail, description: clip(s.description ? `${s.title}, ${count}. ${s.description}` : `${s.title}, la série chrétienne de Children's Fruit : ${count}, dans l'ordre, sur la Web TV.`) });
}

export default async function Page(props: Props) {
  const s = await load(props);
  return (
    <>
      <JsonLd data={{
        "@context": "https://schema.org", "@type": "TVSeries", name: s.title, description: s.description || s.title, url: SITE_URL + s.href, image: s.thumbnail, inLanguage: "fr",
        productionCompany: { "@type": "Organization", name: SITE_NAME, url: SITE_URL }, numberOfEpisodes: s.episodes.length,
        episode: s.episodes.map((v, i) => ({ "@type": "TVEpisode", episodeNumber: i + 1, name: v.title, url: SITE_URL + v.href, image: v.thumbnail, datePublished: v.publishedAt })),
      }} />
      <Breadcrumb items={[{ name: "Web TV", href: "/webtv" }, { name: "Séries", href: "/webtv/series" }, { name: s.title, href: s.href }]} />
      <header className="vshow">
        <div className="vthumb"><Image src={s.thumbnail} alt="" fill priority sizes="(max-width: 900px) 100vw, 460px" /></div>
        <div>
          <p className="vhero-kicker">Série · {plural(s.episodes.length, "épisode")}</p>
          <h1>{s.title}</h1>
          {s.description && <p>{s.description}</p>}
          <p className="vmeta"><span>Dernier épisode le {formatDate(s.latest.publishedAt)}</span></p>
          <div className="vactions">
            <Link href={s.episodes[0].href} className="btn btn-orange"><Icon name="play" />Commencer la série</Link>
            <FollowButton id={s.id} latest={s.latest.publishedAt} opened />
            <ShareButton title={s.title} href={s.href} />
          </div>
        </div>
      </header>
      <VideoSection title="Épisodes" layout="grid">{s.episodes.map((v, i) => <VideoCard key={v.id} video={v} number={i + 1} />)}</VideoSection>
      {s.extras.length > 0 && <VideoSection title="Bande-annonce" layout="grid">{s.extras.map((v) => <VideoCard key={v.id} video={v} />)}</VideoSection>}
      <Explore pages={["films", "decouvrir", "programmes", "blog"]} />
    </>
  );
}
