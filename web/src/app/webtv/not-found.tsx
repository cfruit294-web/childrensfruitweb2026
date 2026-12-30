import Link from "next/link";

export default function NotFound() {
  return (
    <div className="vempty">
      <h1>Vidéo introuvable</h1>
      <p>Elle a peut-être été retirée ou déplacée.</p>
      <Link href="/webtv/videos" className="btn btn-orange">Voir toutes les vidéos</Link>
    </div>
  );
}
