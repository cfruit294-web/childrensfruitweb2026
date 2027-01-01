import { getSay } from "@/lib/lang-server";
import Link from "@/components/link";

export default async function NotFound() {
  const say = await getSay();
  return (
    <div className="vempty">
      <h1>{say("Vidéo introuvable", "Video not found")}</h1>
      <p>{say("Elle a peut-être été retirée ou déplacée.", "It may have been removed or moved.")}</p>
      <Link href="/webtv/videos" className="btn btn-orange">{say("Voir toutes les vidéos", "Watch all videos")}</Link>
    </div>
  );
}
