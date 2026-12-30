import type { Metadata } from "next";
import { VideoCard } from "@/components/video/video-card";
import { VideoPlayer } from "@/components/video/video-player";
import { getCatalog } from "@/lib/catalog";
import { YOUTUBE_URL } from "@/lib/site";
import { pageMeta } from "@/lib/seo";
import { Breadcrumb } from "@/components/blog/breadcrumb";
import { Explore } from "@/components/explore";

export const revalidate = 600;
export const metadata: Metadata = pageMeta({
  title: "Le direct : rencontres chrétiennes en ligne",
  description: "Suivez les directs de Children's Fruit depuis Abidjan. En attendant le prochain, regardez nos derniers films, séries et enseignements chrétiens.",
  path: "/live",
});

export default async function Page() {
  const { videos, channel } = await getCatalog();
  const live = videos.find((v) => v.live === "live");
  const embeddable = channel.videos.find((v) => v.id === live?.id)?.embeddable ?? false;
  const upcoming = videos.filter((v) => v.live === "upcoming");
  const others = videos.filter((v) => v.live === "none").slice(0, 6);
  return (
    <div className="live section">
      <div className="container">
        <Breadcrumb items={[{ name: "Accueil", href: "/" }, { name: "Web TV", href: "/webtv" }, { name: "Live", href: "/live" }]} />
        <h1>{live ? live.title : "Live"}</h1>
        {live ? <VideoPlayer id={live.id} title={live.title} embeddable={embeddable} seconds={live.seconds} /> : (
          <div className="player player-off">
            <p><strong>Aucun direct en ce moment</strong></p>
            <p>Abonnez-vous pour être prévenu du prochain.</p>
            <a className="btn btn-orange" href={`${YOUTUBE_URL}?sub_confirmation=1`} target="_blank" rel="noopener noreferrer">S&apos;abonner sur YouTube</a>
          </div>
        )}
        {upcoming.length > 0 && (<><h2>À venir</h2><div className="vgrid">{upcoming.map((v) => <VideoCard key={v.id} video={v} />)}</div></>)}
        <h2>À voir en attendant</h2>
        <div className="vgrid">{others.map((v) => <VideoCard key={v.id} video={v} />)}</div>
        <Explore pages={["evenements", "series", "programmes", "blog"]} />
      </div>
    </div>
  );
}
