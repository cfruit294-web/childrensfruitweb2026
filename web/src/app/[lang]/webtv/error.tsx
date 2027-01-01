"use client";

import { useSay } from "@/components/lang";
import { YOUTUBE_URL } from "@/lib/site";

export default function ErrorPage() {
  const say = useSay();
  return (
    <div className="vempty">
      <h1>{say("Vidéos momentanément indisponibles", "Videos temporarily unavailable")}</h1>
      <p>{say("Réessayez dans quelques minutes, ou retrouvez-nous sur YouTube.", "Try again in a few minutes, or find us on YouTube.")}</p>
      <p className="vactions">
        <button type="button" className="btn btn-orange" onClick={() => location.reload()}>{say("Réessayer", "Try again")}</button>
        <a className="btn btn-ghost" href={YOUTUBE_URL}>{say("Notre chaîne YouTube", "Our YouTube channel")}</a>
      </p>
    </div>
  );
}
