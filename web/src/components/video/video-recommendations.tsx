import { VideoCard } from "@/components/video/video-card";
import type { VideoItem } from "@/lib/video";

export type Group = { title: string; videos: VideoItem[]; numbered?: boolean };

export function VideoRecommendations({ groups, current }: { groups: Group[]; current: string }) {
  return (
    <aside className="vaside" aria-label="Vidéos recommandées">
      {groups.filter((g) => g.videos.length).map((g) => (
        <section key={g.title}>
          <h2>{g.title}</h2>
          <div className="vlist">
            {g.videos.map((v, i) => <VideoCard key={v.id} video={v} variant="row" number={g.numbered ? i + 1 : undefined} current={v.id === current} />)}
          </div>
        </section>
      ))}
    </aside>
  );
}
