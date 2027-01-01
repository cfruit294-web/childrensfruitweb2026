import Link from "@/components/link";
import { getSay } from "@/lib/lang-server";
import SiteLayout from "./(site)/layout";

export default async function NotFound() {
  const say = await getSay();
  return (
    <SiteLayout>
      <div className="container section center">
        <h1>{say("Page introuvable", "Page not found")}</h1>
        <p>{say("Cette page n'existe pas ou a été déplacée.", "This page does not exist or has been moved.")}</p>
        <Link href="/webtv" className="btn btn-green">{say("Voir les vidéos", "Watch the videos")}</Link>
      </div>
    </SiteLayout>
  );
}
