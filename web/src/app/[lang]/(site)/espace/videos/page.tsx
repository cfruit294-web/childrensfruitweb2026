import { counted, speak } from "@/lib/lang";
import { getLang, getSay } from "@/lib/lang-server";
import type { Metadata } from "next";
import { Field, Select } from "@/components/dons/fields";
import { text, type Search } from "@/components/gestion/ui";
import { VideoCard } from "@/components/video/video-card";
import { requireAccess } from "@/lib/access";
import { getCatalog } from "@/lib/catalog";
import { CATEGORIES, categoryText, normalize, type CategoryId } from "@/lib/video";

export async function generateMetadata(): Promise<Metadata> {
  const say = await getSay();
  return { title: say("Mes vidéos", "My videos") };
}
export default async function Page({ searchParams }: { searchParams: Promise<Search> }) {
  const lang = await getLang(), say = speak(lang);
  await requireAccess("videos");
  const p = await searchParams, { videos } = await getCatalog(), words = normalize(text(p, "q")).split(/\s+/).filter(Boolean), theme = text(p, "theme");
  const list = videos.filter((v) => (!theme || (v.categories as string[]).includes(theme)) && words.every((w) => normalize(`${v.title} ${v.series?.title ?? ""} ${v.short}`).includes(w)));
  return (
    <><h1>{say("Vidéos", "Videos")}</h1>
      <form className="g-filters"><Field label={say("Rechercher", "Search")} name="q" type="search" defaultValue={text(p, "q")} /><Select label={say("Thème", "Theme")} name="theme" empty={say("Tous", "All")} options={Object.entries(CATEGORIES).filter(([k]) => videos.some((v) => (v.categories as string[]).includes(k))).map(([k]) => [k, categoryText(lang, k as CategoryId).title] as const)} defaultValue={theme} /><button className="btn btn-outline btn-sm">{say("Rechercher", "Search")}</button></form>
      {list.length ? <><h2>{counted(lang)(list.length, "vidéo", "video")}</h2><div className="vgrid">{list.map((v) => <VideoCard key={v.id} video={v} />)}</div></> : <p className="panel">{say("Aucune vidéo trouvée.", "No video found.")}</p>}</>
  );
}
