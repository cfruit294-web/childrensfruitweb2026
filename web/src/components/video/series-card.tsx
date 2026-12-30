import Image from "next/image";
import Link from "next/link";
import { Icon } from "@/components/video/icon";
import { plural, type SeriesItem } from "@/lib/video";

export function SeriesCard({ series, isNew }: { series: SeriesItem; isNew?: boolean }) {
  return (
    <article className="scard">
      <div className="vthumb">
        <Image src={series.thumbnail} alt="" fill sizes="(max-width: 700px) 100vw, 520px" />
        <span className="vplay"><Icon name="series" /></span>
        <span className="tag">{plural(series.episodes.length, "épisode")}</span>
        {isNew && <span className="tag tag-new">Nouveau</span>}
      </div>
      <div className="scard-body">
        <h3><Link href={series.href}>{series.title}</Link></h3>
        {series.description && <p className="vshort">{series.description}</p>}
        <p className="scard-last">Dernier épisode : <Link href={series.latest.href}>{series.latest.title}</Link></p>
      </div>
    </article>
  );
}
