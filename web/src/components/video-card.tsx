import Image from "next/image";
import Link from "next/link";
import { formatDate, formatNumber } from "@/lib/site";
import type { Video } from "@/lib/youtube";

export function VideoCard({ video }: { video: Video }) {
  return (
    <Link href={`/webtv/${video.id}`} className="card video-card">
      <div className="thumb">
        <Image src={video.thumbnail} alt="" fill sizes="(max-width: 640px) 100vw, (max-width: 1000px) 50vw, 380px" />
        {video.live === "live" ? <span className="tag tag-live">En direct</span>
          : video.live === "upcoming" ? <span className="tag">À venir</span>
          : video.duration && <span className="tag">{video.duration}</span>}
      </div>
      <div className="card-body">
        <h3>{video.title}</h3>
        <p className="meta">{formatDate(video.publishedAt)} · {formatNumber(video.views)} vues</p>
      </div>
    </Link>
  );
}
