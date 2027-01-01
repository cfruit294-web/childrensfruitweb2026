"use client";

import { speak } from "@/lib/lang";
import { useLang, useSay } from "@/components/lang";
import { useEffect } from "react";
import { Icon } from "@/components/video/icon";
import { share } from "@/components/video/share";
import { markSeriesSeen, toggleFavorite, toggleFollow, useLibrary } from "@/lib/library";

export function FavoriteButton({ id }: { id: string }) {
  const say = useSay();
  const on = useLibrary()?.favorites.includes(id) ?? false;
  return (
    <button type="button" className="btn btn-ghost" aria-pressed={on} onClick={() => toggleFavorite(id)}>
      <Icon name="heart" filled={on} />{on ? say("Dans vos favoris", "In your favourites") : say("Ajouter aux favoris", "Add to favourites")}
    </button>
  );
}

export function ShareButton({ title, href }: { title: string; href: string }) {
  const lang = useLang(), say = speak(lang);
  return <button type="button" className="btn btn-ghost" onClick={() => share(title, href, lang)}><Icon name="share" />{say("Partager", "Share")}</button>;
}

export function FollowButton({ id, latest, opened }: { id: string; latest: string; opened?: boolean }) {
  const say = useSay();
  const lib = useLibrary();
  const on = lib ? id in lib.following : false;
  // Ouvrir la page de la série fait disparaître la mention « Nouveau ».
  useEffect(() => { if (opened) markSeriesSeen(id, latest); }, [opened, id, latest]);
  return (
    <button type="button" className="btn btn-ghost" aria-pressed={on} onClick={() => toggleFollow(id, latest)}>
      <Icon name={on ? "check" : "bell"} />{on ? say("Série suivie", "Following") : say("Suivre la série", "Follow the series")}
    </button>
  );
}
