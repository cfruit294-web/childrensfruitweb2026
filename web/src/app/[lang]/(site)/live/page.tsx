import { getSay } from "@/lib/lang-server";
import type { Metadata } from "next";
import { VideoCard } from "@/components/video/video-card";
import { VideoPlayer } from "@/components/video/video-player";
import { getCatalog } from "@/lib/catalog";
import { YOUTUBE_URL } from "@/lib/site";
import { pageMeta } from "@/lib/seo";
import { Breadcrumb } from "@/components/blog/breadcrumb";
import { Explore } from "@/components/explore";

export const revalidate = 600;
export async function generateMetadata(): Promise<Metadata> {
  const say = await getSay();
  return pageMeta({
    title: say("Le direct : rencontres chrétiennes en ligne", "Live: Christian meetings online"),
    description: say("Suivez les directs de Children's Fruit depuis Abidjan. En attendant le prochain, regardez nos derniers films, séries et enseignements chrétiens.", "Follow Children's Fruit live from Abidjan. While you wait for the next stream, watch our latest Christian films, series and teachings."),
    path: "/live",
  });
}

export default async function Page() {
  const say = await getSay();
  const { videos, channel } = await getCatalog();
  const live = videos.find((v) => v.live === "live");
  const embeddable = channel.videos.find((v) => v.id === live?.id)?.embeddable ?? false;
  const upcoming = videos.filter((v) => v.live === "upcoming");
  const others = videos.filter((v) => v.live === "none").slice(0, 6);
  return (
    <div className="live section">
      <div className="container">
        <Breadcrumb items={[{ name: say("Accueil", "Home"), href: "/" }, { name: "Web TV", href: "/webtv" }, { name: "Live", href: "/live" }]} />
        <h1>{live ? live.title : "Live"}</h1>
        {live ? <VideoPlayer id={live.id} title={live.title} embeddable={embeddable} seconds={live.seconds} /> : (
          <div className="player player-off">
            <p><strong>{say("Aucun direct en ce moment", "Nothing live right now")}</strong></p>
            <p>{say("Abonnez-vous pour être prévenu du prochain.", "Subscribe to be told about the next one.")}</p>
            <a className="btn btn-orange" href={`${YOUTUBE_URL}?sub_confirmation=1`} target="_blank" rel="noopener noreferrer">{say("S'abonner sur YouTube", "Subscribe on YouTube")}</a>
          </div>
        )}
        {upcoming.length > 0 && (<><h2>{say("À venir", "Coming up")}</h2><div className="vgrid">{upcoming.map((v) => <VideoCard key={v.id} video={v} />)}</div></>)}
        <h2>{say("À voir en attendant", "Watch in the meantime")}</h2>
        <div className="vgrid">{others.map((v) => <VideoCard key={v.id} video={v} />)}</div>
        <Explore pages={["evenements", "series", "programmes", "blog"]} />
      </div>
    </div>
  );
}
