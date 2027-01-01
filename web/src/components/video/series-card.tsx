"use client";

import { counted, speak } from "@/lib/lang";
import { useLang } from "@/components/lang";
import Image from "next/image";
import Link from "@/components/link";
import { Icon } from "@/components/video/icon";
import type { SeriesItem } from "@/lib/video";

export function SeriesCard({ series, isNew }: { series: SeriesItem; isNew?: boolean }) {
  const lang = useLang(), say = speak(lang);
  return (
    <article className="scard">
      <div className="vthumb">
        <Image src={series.thumbnail} alt="" fill sizes="(max-width: 700px) 100vw, 520px" />
        <span className="vplay"><Icon name="series" /></span>
        <span className="tag">{counted(lang)(series.episodes.length, "épisode", "episode")}</span>
        {isNew && <span className="tag tag-new">{say("Nouveau", "New")}</span>}
      </div>
      <div className="scard-body">
        <h3><Link href={series.href}>{series.title}</Link></h3>
        {series.description && <p className="vshort" lang={lang === "en" && !series.descriptionEn ? "fr" : undefined}>{say(series.description, series.descriptionEn || series.description)}</p>}
        <p className="scard-last">{say("Dernier épisode :", "Latest episode:")} <Link href={series.latest.href}>{series.latest.title}</Link></p>
      </div>
    </article>
  );
}
