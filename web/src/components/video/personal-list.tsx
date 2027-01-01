"use client";

import { useSay } from "@/components/lang";
import Link from "@/components/link";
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
  <div className="vgrid" role="status" aria-label={useSay()("Chargement", "Loading")}>{Array.from({ length: 6 }, (_, i) => <div key={i} className="skeleton"><div /><span /><span /></div>)}</div>
);

export function FavoriteList({ videos }: { videos: VideoItem[] }) {
  const say = useSay();
  const lib = useLibrary();
  if (!lib) return <Skeleton />;
  const list = lib.favorites.flatMap((id) => videos.find((v) => v.id === id) ?? []);
  if (!list.length) return <Empty icon="heart" title={say("Aucun favori pour l'instant", "No favourites yet")} text={say("Touchez le cœur sous une vidéo pour la garder ici.", "Tap the heart under a video to keep it here.")} href="/webtv" action={say("Découvrir les vidéos", "Discover the videos")} />;
  return <div className="vgrid">{list.map((v) => <VideoCard key={v.id} video={v} />)}</div>;
}

export function HistoryList({ videos }: { videos: VideoItem[] }) {
  const say = useSay();
  const lib = useLibrary();
  if (!lib) return <Skeleton />;
  const list = lib.history.flatMap((h) => videos.find((v) => v.id === h.id) ?? []);
  if (!list.length) return <Empty icon="clock" title={say("Votre historique est vide", "Your history is empty")} text={say("Les vidéos que vous lancez apparaîtront ici, à l'endroit où vous vous êtes arrêté.", "The videos you play will appear here, where you left off.")} href="/webtv" action={say("Regarder une vidéo", "Watch a video")} />;
  return (
    <>
      <p><button type="button" className="btn btn-ghost btn-sm" onClick={() => confirm(say("Effacer tout l'historique de cet appareil ?", "Clear all the history on this device?")) && clearHistory()}>{say("Effacer l'historique", "Clear history")}</button></p>
      <div className="vgrid">{list.map((v) => <VideoCard key={v.id} video={v} />)}</div>
    </>
  );
}

export function FollowingList({ series }: { series: SeriesItem[] }) {
  const say = useSay();
  const lib = useLibrary();
  if (!lib) return <Skeleton />;
  const list = series.filter((s) => s.id in lib.following);
  if (!list.length) return <Empty icon="bell" title={say("Vous ne suivez aucune série", "You are not following any series")} text={say("Ouvrez une série et touchez « Suivre la série » : ses nouveaux épisodes seront signalés ici.", "Open a series and tap “Follow the series”: its new episodes will be shown here.")} href="/webtv/series" action={say("Voir les séries", "See the series")} />;
  return <div className="vgrid vgrid-wide">{list.map((s) => <SeriesCard key={s.id} series={s} isNew={s.latest.publishedAt > lib.following[s.id]} />)}</div>;
}
