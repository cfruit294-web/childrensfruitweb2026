"use client";

import { useSay } from "@/components/lang";
import { isFinished, useLibrary } from "@/lib/library";

export function CardProgress({ id }: { id: string }) {
  const say = useSay();
  const entry = useLibrary()?.history.find((h) => h.id === id);
  if (!entry?.duration || entry.time < 5) return null;
  const percent = isFinished(entry) ? 100 : Math.round((entry.time / entry.duration) * 100);
  return <span className="vprogress" role="img" aria-label={percent === 100 ? say("Déjà regardée", "Already watched") : say(`Regardée à ${percent} %`, `${percent}% watched`)}><span style={{ width: `${percent}%` }} /></span>;
}
