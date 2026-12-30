"use client";

import { useEffect } from "react";
import { Icon } from "@/components/video/icon";
import { share } from "@/components/video/share";
import { markSeriesSeen, toggleFavorite, toggleFollow, useLibrary } from "@/lib/library";

export function FavoriteButton({ id }: { id: string }) {
  const on = useLibrary()?.favorites.includes(id) ?? false;
  return (
    <button type="button" className="btn btn-ghost" aria-pressed={on} onClick={() => toggleFavorite(id)}>
      <Icon name="heart" filled={on} />{on ? "Dans vos favoris" : "Ajouter aux favoris"}
    </button>
  );
}

export function ShareButton({ title, href }: { title: string; href: string }) {
  return <button type="button" className="btn btn-ghost" onClick={() => share(title, href)}><Icon name="share" />Partager</button>;
}

export function FollowButton({ id, latest, opened }: { id: string; latest: string; opened?: boolean }) {
  const lib = useLibrary();
  const on = lib ? id in lib.following : false;
  // Ouvrir la page de la série fait disparaître la mention « Nouveau ».
  useEffect(() => { if (opened) markSeriesSeen(id, latest); }, [opened, id, latest]);
  return (
    <button type="button" className="btn btn-ghost" aria-pressed={on} onClick={() => toggleFollow(id, latest)}>
      <Icon name={on ? "check" : "bell"} />{on ? "Série suivie" : "Suivre la série"}
    </button>
  );
}
