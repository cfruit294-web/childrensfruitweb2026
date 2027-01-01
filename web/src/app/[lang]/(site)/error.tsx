"use client";

import { useSay } from "@/components/lang";
import { YOUTUBE_URL } from "@/lib/site";

export default function ErrorPage() {
  const say = useSay();
  return (
    <div className="container section center">
      <h1>{say("Page momentanément indisponible", "Page temporarily unavailable")}</h1>
      <p>{say("Réessayez dans quelques minutes, ou retrouvez nos vidéos sur YouTube.", "Try again in a few minutes, or watch our videos on YouTube.")}</p>
      <p className="actions center">
        <button className="btn btn-green" onClick={() => location.reload()}>{say("Réessayer", "Try again")}</button>
        <a className="btn btn-outline" href={YOUTUBE_URL}>{say("Notre chaîne YouTube", "Our YouTube channel")}</a>
      </p>
    </div>
  );
}
