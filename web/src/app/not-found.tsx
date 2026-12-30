import Link from "next/link";
import SiteLayout from "./(site)/layout";

export default function NotFound() {
  return (
    <SiteLayout>
      <div className="container section center">
        <h1>Page introuvable</h1>
        <p>Cette page n&apos;existe pas ou a été déplacée.</p>
        <Link href="/webtv" className="btn btn-green">Voir les vidéos</Link>
      </div>
    </SiteLayout>
  );
}
