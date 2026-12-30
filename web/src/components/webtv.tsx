import Link from "next/link";
import { VideoBrowser } from "@/components/video-browser";
import { VideoCard } from "@/components/video-card";
import type { Series, Video } from "@/lib/youtube";

export function WebTV({ title, videos, series, current }: { title: string; videos: Video[]; series: Series[]; current?: string }) {
  return (
    <>
      <section className="page-head"><div className="container"><h1>{title}</h1></div></section>
      <div className="container section">
        <nav className="filters" aria-label="Séries">
          <Link href="/webtv" aria-current={current ? undefined : "page"}>Toutes les vidéos</Link>
          {series.map((s) => (
            <Link key={s.id} href={`/webtv/serie/${s.id}`} aria-current={s.id === current ? "page" : undefined}>
              {s.title} ({s.videoIds.length})
            </Link>
          ))}
        </nav>
        <VideoBrowser key={current ?? "all"} titles={videos.map((v) => v.title)}>
          {videos.map((v) => <VideoCard key={v.id} video={v} />)}
        </VideoBrowser>
      </div>
    </>
  );
}
