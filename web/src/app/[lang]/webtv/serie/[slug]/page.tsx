import { counted, speak, to } from "@/lib/lang";
import { getLang, go } from "@/lib/lang-server";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "@/components/link";
import { notFound } from "next/navigation";
import { Breadcrumb, JsonLd } from "@/components/blog/breadcrumb";
import { Explore } from "@/components/explore";
import { clip, pageMeta } from "@/lib/seo";
import { FollowButton, ShareButton } from "@/components/video/actions";
import { Icon } from "@/components/video/icon";
import { VideoCard } from "@/components/video/video-card";
import { VideoSection } from "@/components/video/video-section";
import { getCatalog } from "@/lib/catalog";
import { formatDate, SITE_NAME, SITE_URL } from "@/lib/site";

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
  if (old) await go(old.href, true);
  notFound();
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const lang = await getLang(), say = speak(lang);
  const s = await load(props);
  const n = counted(lang)(s.episodes.length, "épisode", "episode"), count = say(`${n} à regarder gratuitement`, `${n} to watch for free`), about = say(s.description, s.descriptionEn);
  return pageMeta({ title: say(`${s.title}, série chrétienne`, `${s.title}, Christian series`), path: s.href, image: s.thumbnail, description: clip(about ? `${s.title}, ${count}. ${about}` : say(`${s.title}, la série chrétienne de Children's Fruit : ${count}, dans l'ordre, sur la Web TV.`, `${s.title}, the Christian series from Children's Fruit: ${count}, in order, on the Web TV.`)) });
}

export default async function Page(props: Props) {
  const lang = await getLang(), say = speak(lang);
  const s = await load(props);
  return (
    <>
      <JsonLd data={{
        "@context": "https://schema.org", "@type": "TVSeries", name: s.title, description: s.description || s.title, url: SITE_URL + to(lang, s.href), image: s.thumbnail, inLanguage: "fr",
        productionCompany: { "@type": "Organization", name: SITE_NAME, url: SITE_URL }, numberOfEpisodes: s.episodes.length,
        episode: s.episodes.map((v, i) => ({ "@type": "TVEpisode", episodeNumber: i + 1, name: v.title, url: SITE_URL + to(lang, v.href), image: v.thumbnail, datePublished: v.publishedAt })),
      }} />
      <Breadcrumb items={[{ name: "Web TV", href: "/webtv" }, { name: say("Séries", "Series"), href: "/webtv/series" }, { name: s.title, href: s.href }]} />
      <header className="vshow">
        <div className="vthumb"><Image src={s.thumbnail} alt="" fill priority sizes="(max-width: 900px) 100vw, 460px" /></div>
        <div>
          <p className="vhero-kicker">{say("Série", "Series")} · {counted(lang)(s.episodes.length, "épisode", "episode")}</p>
          <h1>{s.title}</h1>
          {s.description && <p lang={lang === "en" && !s.descriptionEn ? "fr" : undefined}>{say(s.description, s.descriptionEn || s.description)}</p>}
          <p className="vmeta"><span>{say(`Dernier épisode le ${formatDate(s.latest.publishedAt)}`, `Latest episode on ${formatDate(s.latest.publishedAt, "en")}`)}</span></p>
          <div className="vactions">
            <Link href={s.episodes[0].href} className="btn btn-orange"><Icon name="play" />{say("Commencer la série", "Start the series")}</Link>
            <FollowButton id={s.id} latest={s.latest.publishedAt} opened />
            <ShareButton title={s.title} href={s.href} />
          </div>
        </div>
      </header>
      <VideoSection title={say("Épisodes", "Episodes")} layout="grid">{s.episodes.map((v, i) => <VideoCard key={v.id} video={v} number={i + 1} />)}</VideoSection>
      {s.extras.length > 0 && <VideoSection title={say("Bande-annonce", "Trailer")} layout="grid">{s.extras.map((v) => <VideoCard key={v.id} video={v} />)}</VideoSection>}
      <Explore pages={["films", "decouvrir", "programmes", "blog"]} />
    </>
  );
}
