import Image from "next/image";
import Link from "next/link";
import { SectionTitle } from "@/components/home/section-title";
import { Icon } from "@/components/video/icon";
import { VideoCard } from "@/components/video/video-card";
import { getCatalog } from "@/lib/catalog";

/** La première vidéo « À la une » (playlist YouTube ou webtv.json) est mise en avant. */
export async function VideoShowcase() {
  const { featured, videos } = await getCatalog();
  const [main, ...others] = [...new Set([...featured, ...videos])].slice(0, 5);
  if (!main) return null;
  return (
    <section className="section tint h-videos">
      <div className="container">
        <SectionTitle label="Notre ministère audiovisuel" title="Des histoires qui inspirent. Des messages qui transforment.">
          Découvrez nos films chrétiens, nos séries, nos enseignements et nos programmes éducatifs.
        </SectionTitle>
        <div className="h-videos-grid">
          <article className="h-video">
            <Image src={main.thumbnail} alt="" fill sizes="(max-width: 1000px) 100vw, 640px" />
            <span className="h-play"><Icon name="play" /></span>
            <div>
              <p>{main.live === "live" ? "En direct" : main.label}{main.live !== "live" && main.duration && ` · ${main.duration}`}</p>
              <h3><Link href={main.href}>{main.title}</Link></h3>
            </div>
          </article>
          <div className="h-videos-list">{others.map((v) => <VideoCard key={v.id} video={v} />)}</div>
        </div>
        <p className="actions center"><Link href="/webtv" className="btn btn-green">Voir toutes les vidéos</Link></p>
      </div>
    </section>
  );
}
