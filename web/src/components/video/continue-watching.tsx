"use client";

import { useSay } from "@/components/lang";
import { VideoCard } from "@/components/video/video-card";
import { VideoSection } from "@/components/video/video-section";
import { canResume, useLibrary } from "@/lib/library";
import type { SeriesItem, VideoItem } from "@/lib/video";

/** Reprise et suggestions, à partir de ce qui a vraiment été regardé sur cet appareil. */
export function ContinueWatching({ videos, episodes }: { videos: VideoItem[]; episodes: Record<SeriesItem["id"], string[]> }) {
  const say = useSay();
  const history = useLibrary()?.history ?? [];
  if (!history.length) return null;
  const byId = new Map(videos.map((v) => [v.id, v]));
  const seen = new Set(history.map((h) => h.id));
  const resume = history.filter(canResume).flatMap((h) => byId.get(h.id) ?? []).slice(0, 10);

  const watched = history.flatMap((h) => byId.get(h.id) ?? []);
  const next = watched.flatMap((v) => {
    const ids = v.series ? episodes[v.series.id] : [];
    const id = ids[ids.indexOf(v.id) + 1];
    return (id && !seen.has(id) && byId.get(id)) || [];
  });
  const tastes = new Set(watched.slice(0, 10).flatMap((v) => v.categories));
  const similar = videos.filter((v) => !seen.has(v.id) && v.categories.some((c) => tastes.has(c))).sort((a, b) => b.views - a.views);
  const suggestions = [...new Set([...next, ...similar])].slice(0, 10);

  return (
    <>
      {resume.length > 0 && <VideoSection title={say("Reprendre la lecture", "Continue watching")} href="/webtv/historique">{resume.map((v) => <VideoCard key={v.id} video={v} />)}</VideoSection>}
      {suggestions.length > 0 && <VideoSection title={say("Suggestions pour vous", "Suggestions for you")}>{suggestions.map((v) => <VideoCard key={v.id} video={v} />)}</VideoSection>}
    </>
  );
}
