import { getSay } from "@/lib/lang-server";
import Image from "next/image";
import Link from "@/components/link";
import { SectionTitle } from "@/components/home/section-title";
import { Icon } from "@/components/video/icon";
import { VideoCard } from "@/components/video/video-card";
import { getCatalog } from "@/lib/catalog";

/** La première vidéo « À la une » (playlist YouTube ou webtv.json) est mise en avant. */
export async function VideoShowcase() {
  const say = await getSay();
  const { featured, videos } = await getCatalog();
  const [main, ...others] = [...new Set([...featured, ...videos])].slice(0, 5);
  if (!main) return null;
  return (
    <section className="section tint h-videos">
      <div className="container">
        <SectionTitle label={say("Notre ministère audiovisuel", "Our film and media ministry")} title={say("Des histoires qui inspirent. Des messages qui transforment.", "Stories that inspire. Messages that transform.")}>
          {say("Découvrez nos films chrétiens, nos séries, nos enseignements et nos programmes éducatifs.", "Discover our Christian films, series, teachings and educational programmes.")}
        </SectionTitle>
        <div className="h-videos-grid">
          <article className="h-video">
            <Image src={main.thumbnail} alt="" fill sizes="(max-width: 1000px) 100vw, 640px" />
            <span className="h-play"><Icon name="play" /></span>
            <div>
              <p>{main.live === "live" ? say("En direct", "Live now") : say(main.label, main.labelEn)}{main.live !== "live" && main.duration && ` · ${main.duration}`}</p>
              <h3><Link href={main.href}>{main.title}</Link></h3>
            </div>
          </article>
          <div className="h-videos-list">{others.map((v) => <VideoCard key={v.id} video={v} />)}</div>
        </div>
        <p className="actions center"><Link href="/webtv" className="btn btn-green">{say("Voir toutes les vidéos", "Watch all videos")}</Link></p>
      </div>
    </section>
  );
}
