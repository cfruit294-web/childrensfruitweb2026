import Image from "next/image";
import Link from "next/link";
import { FavoriteButton } from "@/components/video/actions";
import { Icon } from "@/components/video/icon";
import { formatDate } from "@/lib/site";
import type { VideoItem } from "@/lib/video";

export function VideoHero({ video }: { video: VideoItem }) {
  return (
    <section className="vhero" aria-label="Vidéo en vedette">
      <div className="vhero-img"><Image src={video.thumbnail} alt="" fill priority sizes="(max-width: 760px) 100vw, 900px" /></div>
      <div className="vhero-text">
        <p className="vhero-kicker">{video.live === "live" ? "En direct" : "À la une"}{video.series && ` · ${video.series.title}`}</p>
        <h2>{video.title}</h2>
        {video.short && <p className="vhero-short">{video.short}</p>}
        <p className="vmeta">
          <span className="vlabel">{video.label}</span>
          {video.duration && <span>{video.duration}</span>}
          <time dateTime={video.publishedAt}>{formatDate(video.publishedAt)}</time>
        </p>
        <div className="vactions">
          <Link href={video.href} className="btn btn-orange"><Icon name="play" />Regarder maintenant</Link>
          <FavoriteButton id={video.id} />
          {video.series && <Link href={video.series.href} className="btn btn-ghost"><Icon name="series" />Voir la série</Link>}
        </div>
      </div>
    </section>
  );
}
