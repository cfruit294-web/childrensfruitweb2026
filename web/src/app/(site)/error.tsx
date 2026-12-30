"use client";

import { YOUTUBE_URL } from "@/lib/site";

export default function ErrorPage() {
  return (
    <div className="container section center">
      <h1>Page momentanément indisponible</h1>
      <p>Réessayez dans quelques minutes, ou retrouvez nos vidéos sur YouTube.</p>
      <p className="actions center">
        <button className="btn btn-green" onClick={() => location.reload()}>Réessayer</button>
        <a className="btn btn-outline" href={YOUTUBE_URL}>Notre chaîne YouTube</a>
      </p>
    </div>
  );
}
