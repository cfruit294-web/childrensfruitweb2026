import Image from "next/image";
import Link from "next/link";
import { CardMenu } from "@/components/video/card-menu";
import { CardProgress } from "@/components/video/card-progress";
import { Icon } from "@/components/video/icon";
import { formatNumber, formatShortDate } from "@/lib/site";
import { plural, type VideoItem } from "@/lib/video";

type Props = {
  video: VideoItem;
  /** « film » ajoute le résumé, « row » est la forme compacte des listes. */
  variant?: "card" | "film" | "row";
  /** Numéro d'épisode ou rang. */
  number?: number;
  current?: boolean;
};

export function VideoCard({ video, variant = "card", number, current }: Props) {
  const sizes = variant === "row" ? "170px" : "(max-width: 640px) 80vw, (max-width: 1100px) 45vw, 340px";
  return (
    <article className={`vcard vcard-${variant}`} data-current={current || undefined}>
      <div className="vthumb">
        <Image src={video.thumbnail} alt="" fill sizes={sizes} />
        <span className="vplay"><Icon name="play" /></span>
        {video.live === "live" ? <span className="tag tag-live">En direct</span>
          : video.live === "upcoming" ? <span className="tag">À venir</span>
          : video.duration && <span className="tag"><span className="sr">Durée </span>{video.duration}</span>}
        <CardProgress id={video.id} />
      </div>
      <div className="vbody">
        <div className="vtext">
          <h3>
            <Link href={video.href} aria-current={current ? "page" : undefined}>
              {number !== undefined && <span className="vnum">{number}. </span>}{video.title}
            </Link>
          </h3>
          {variant === "film" && video.short && <p className="vshort">{video.short}</p>}
          <p className="vmeta">
            {variant !== "row" && <span className="vlabel">{video.label}</span>}
            <span>{plural(video.views, "vue").replace(String(video.views), formatNumber(video.views))}</span>
            <time dateTime={video.publishedAt}>{formatShortDate(video.publishedAt)}</time>
          </p>
          {variant === "film" && <span className="btn btn-orange btn-sm vwatch" aria-hidden="true"><Icon name="play" />Regarder</span>}
        </div>
        <CardMenu id={video.id} title={video.title} href={video.href} series={video.series} />
      </div>
    </article>
  );
}
