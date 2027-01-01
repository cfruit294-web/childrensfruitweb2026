import { speak } from "@/lib/lang";
import { getLang } from "@/lib/lang-server";
import Image from "next/image";
import Link from "@/components/link";
import { FavoriteButton } from "@/components/video/actions";
import { Icon } from "@/components/video/icon";
import { formatDate } from "@/lib/site";
import type { VideoItem } from "@/lib/video";

export async function VideoHero({ video }: { video: VideoItem }) {
  const lang = await getLang(), say = speak(lang);
  return (
    <section className="vhero" aria-label={say("Vidéo en vedette", "Featured video")}>
      <div className="vhero-img"><Image src={video.thumbnail} alt="" fill priority sizes="(max-width: 760px) 100vw, 900px" /></div>
      <div className="vhero-text">
        <p className="vhero-kicker">{video.live === "live" ? say("En direct", "Live now") : say("À la une", "Featured")}{video.series && ` · ${video.series.title}`}</p>
        <h2>{video.title}</h2>
        {video.short && <p className="vhero-short" lang={lang === "en" && !video.shortEn ? "fr" : undefined}>{say(video.short, video.shortEn || video.short)}</p>}
        <p className="vmeta">
          <span className="vlabel">{say(video.label, video.labelEn)}</span>
          {video.duration && <span>{video.duration}</span>}
          <time dateTime={video.publishedAt}>{formatDate(video.publishedAt, lang)}</time>
        </p>
        <div className="vactions">
          <Link href={video.href} className="btn btn-orange"><Icon name="play" />{say("Regarder maintenant", "Watch now")}</Link>
          <FavoriteButton id={video.id} />
          {video.series && <Link href={video.series.href} className="btn btn-ghost"><Icon name="series" />{say("Voir la série", "See the series")}</Link>}
        </div>
      </div>
    </section>
  );
}
