import type { Metadata } from "next";
import { Field, Select } from "@/components/dons/fields";
import { text, type Search } from "@/components/gestion/ui";
import { VideoCard } from "@/components/video/video-card";
import { requireAccess } from "@/lib/access";
import { getCatalog } from "@/lib/catalog";
import { CATEGORIES, normalize } from "@/lib/video";

export const metadata: Metadata = { title: "Mes vidéos" };
export default async function Page({ searchParams }: { searchParams: Promise<Search> }) {
  await requireAccess("videos");
  const p = await searchParams, { videos } = await getCatalog(), words = normalize(text(p, "q")).split(/\s+/).filter(Boolean), theme = text(p, "theme");
  const list = videos.filter((v) => (!theme || (v.categories as string[]).includes(theme)) && words.every((w) => normalize(`${v.title} ${v.series?.title ?? ""} ${v.short}`).includes(w)));
  return (
    <><h1>Vidéos</h1>
      <form className="g-filters"><Field label="Rechercher" name="q" type="search" defaultValue={text(p, "q")} /><Select label="Thème" name="theme" empty="Tous" options={Object.entries(CATEGORIES).filter(([k]) => videos.some((v) => (v.categories as string[]).includes(k))).map(([k, c]) => [k, c.title] as const)} defaultValue={theme} /><button className="btn btn-outline btn-sm">Rechercher</button></form>
      {list.length ? <><h2>{list.length} vidéo{list.length > 1 ? "s" : ""}</h2><div className="vgrid">{list.map((v) => <VideoCard key={v.id} video={v} />)}</div></> : <p className="panel">Aucune vidéo trouvée.</p>}</>
  );
}
