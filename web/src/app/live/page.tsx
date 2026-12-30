import type { Metadata } from "next";
import { Player } from "@/components/player";
import { VideoCard } from "@/components/video-card";
import { YOUTUBE_URL } from "@/lib/site";
import { getChannel } from "@/lib/youtube";

export const revalidate = 600;
export const metadata: Metadata = { title: "Live", description: "Suivez Children's Fruit TV en direct.", alternates: { canonical: "/live" } };

export default async function Page() {
  const { videos } = await getChannel();
  const live = videos.find((v) => v.live === "live");
  const upcoming = videos.filter((v) => v.live === "upcoming");
  const others = videos.filter((v) => v.live === "none").slice(0, 6);
  return (
    <div className="dark section">
      <div className="container">
        <h1>{live ? live.title : "Live"}</h1>
        {live ? <Player video={live} /> : (
          <div className="player player-off">
            <p><strong>Aucun direct en ce moment</strong></p>
            <p>Abonnez-vous pour être prévenu du prochain.</p>
            <a className="btn btn-orange" href={`${YOUTUBE_URL}?sub_confirmation=1`} target="_blank" rel="noopener noreferrer">S&apos;abonner sur YouTube</a>
          </div>
        )}
        {upcoming.length > 0 && (<><h2>À venir</h2><div className="grid">{upcoming.map((v) => <VideoCard key={v.id} video={v} />)}</div></>)}
        <h2>À voir en attendant</h2>
        <div className="grid">{others.map((v) => <VideoCard key={v.id} video={v} />)}</div>
      </div>
    </div>
  );
}
