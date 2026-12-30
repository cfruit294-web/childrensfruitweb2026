"use client";

import { YOUTUBE_URL } from "@/lib/site";

export default function ErrorPage() {
  return (
    <div className="vempty">
      <h1>Vidéos momentanément indisponibles</h1>
      <p>Réessayez dans quelques minutes, ou retrouvez-nous sur YouTube.</p>
      <p className="vactions">
        <button type="button" className="btn btn-orange" onClick={() => location.reload()}>Réessayer</button>
        <a className="btn btn-ghost" href={YOUTUBE_URL}>Notre chaîne YouTube</a>
      </p>
    </div>
  );
}
