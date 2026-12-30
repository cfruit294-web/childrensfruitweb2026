"use client";

import Link from "next/link";
import { Icon, type IconName } from "@/components/video/icon";
import { SeriesCard } from "@/components/video/series-card";
import { VideoCard } from "@/components/video/video-card";
import { clearHistory, useLibrary } from "@/lib/library";
import type { SeriesItem, VideoItem } from "@/lib/video";

function Empty({ icon, title, text, href, action }: { icon: IconName; title: string; text: string; href: string; action: string }) {
  return (
    <div className="vempty">
      <Icon name={icon} />
      <h2>{title}</h2>
      <p>{text}</p>
      <Link href={href} className="btn btn-orange">{action}</Link>
    </div>
  );
}
export const Skeleton = () => (
  <div className="vgrid" role="status" aria-label="Chargement">{Array.from({ length: 6 }, (_, i) => <div key={i} className="skeleton"><div /><span /><span /></div>)}</div>
);

export function FavoriteList({ videos }: { videos: VideoItem[] }) {
  const lib = useLibrary();
  if (!lib) return <Skeleton />;
  const list = lib.favorites.flatMap((id) => videos.find((v) => v.id === id) ?? []);
  if (!list.length) return <Empty icon="heart" title="Aucun favori pour l'instant" text="Touchez le cœur sous une vidéo pour la garder ici." href="/webtv" action="Découvrir les vidéos" />;
  return <div className="vgrid">{list.map((v) => <VideoCard key={v.id} video={v} />)}</div>;
}

export function HistoryList({ videos }: { videos: VideoItem[] }) {
  const lib = useLibrary();
  if (!lib) return <Skeleton />;
  const list = lib.history.flatMap((h) => videos.find((v) => v.id === h.id) ?? []);
  if (!list.length) return <Empty icon="clock" title="Votre historique est vide" text="Les vidéos que vous lancez apparaîtront ici, à l'endroit où vous vous êtes arrêté." href="/webtv" action="Regarder une vidéo" />;
  return (
    <>
      <p><button type="button" className="btn btn-ghost btn-sm" onClick={() => confirm("Effacer tout l'historique de cet appareil ?") && clearHistory()}>Effacer l&apos;historique</button></p>
      <div className="vgrid">{list.map((v) => <VideoCard key={v.id} video={v} />)}</div>
    </>
  );
}

export function FollowingList({ series }: { series: SeriesItem[] }) {
  const lib = useLibrary();
  if (!lib) return <Skeleton />;
  const list = series.filter((s) => s.id in lib.following);
  if (!list.length) return <Empty icon="bell" title="Vous ne suivez aucune série" text="Ouvrez une série et touchez « Suivre la série » : ses nouveaux épisodes seront signalés ici." href="/webtv/series" action="Voir les séries" />;
  return <div className="vgrid vgrid-wide">{list.map((s) => <SeriesCard key={s.id} series={s} isNew={s.latest.publishedAt > lib.following[s.id]} />)}</div>;
}
