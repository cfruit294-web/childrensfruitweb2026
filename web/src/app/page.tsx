import Image from "next/image";
import Link from "next/link";
import { ArticleCard } from "@/components/article-card";
import { VideoCard } from "@/components/video-card";
import { articles } from "@/lib/articles";
import { formatNumber } from "@/lib/site";
import { getChannel } from "@/lib/youtube";

export const revalidate = 600;

export default async function Home() {
  const { videos, series, views, subscribers } = await getChannel();
  const featured = videos.find((v) => v.live === "live") ?? videos[0];
  const latest = videos.filter((v) => v.id !== featured?.id).slice(0, 6);
  const stats = [
    [formatNumber(videos.length), "vidéos"],
    [formatNumber(views), "vues"],
    ...(subscribers === null ? [] : [[formatNumber(subscribers), "abonnés"]]),
  ];

  return (
    <>
      <section className="hero">
        <div className="container hero-grid">
          <div>
            <p className="kicker">« Porte ta croix et suis moi »</p>
            <h1>Inspirez. Donnez. <span>Transformez</span> des vies.</h1>
            <p className="lead">Des films et des séries qui inspirent, et des actions caritatives pour changer le monde, un enfant à la fois.</p>
            <p className="actions">
              <Link href="/webtv" className="btn btn-orange">Regarder la Web TV</Link>
              <Link href="/don" className="btn btn-light">Faire un don</Link>
            </p>
            <dl className="stats">
              {stats.map(([value, label]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
            </dl>
          </div>
          {featured && (
            <Link href={`/webtv/${featured.id}`} className="featured">
              <Image src={featured.thumbnail} alt="" fill priority sizes="(max-width: 1000px) 100vw, 640px" />
              <span className="play" aria-hidden="true" />
              <span className="featured-text">
                <small>{featured.live === "live" ? "En direct" : "Dernière vidéo"}</small>
                <strong>{featured.title}</strong>
              </span>
            </Link>
          )}
        </div>
      </section>

      <section className="section dark">
        <div className="container">
          <div className="section-head">
            <h2>Nos dernières vidéos</h2>
            <Link href="/webtv" className="btn btn-light btn-sm">Tout voir ({videos.length})</Link>
          </div>
          <nav className="filters" aria-label="Séries">
            {series.map((s) => <Link key={s.id} href={`/webtv/serie/${s.id}`}>{s.title} ({s.videoIds.length})</Link>)}
          </nav>
          <div className="grid">{latest.map((v) => <VideoCard key={v.id} video={v} />)}</div>
        </div>
      </section>

      <section className="section">
        <div className="container split">
          <Image src="/mission.webp" alt="Children's Fruit" width={960} height={540} sizes="(max-width: 1000px) 100vw, 560px" className="rounded" />
          <div>
            <h2>Donner une chance à chaque enfant</h2>
            <p>Children&apos;s Fruit est une organisation chrétienne dédiée à l&apos;accompagnement des enfants, par des contenus inspirants et des actions caritatives concrètes.</p>
            <ul className="ticks">
              <li><strong>Web TV :</strong> films, séries et émissions accessibles partout en Afrique.</li>
              <li><strong>Actions caritatives :</strong> des projets pour améliorer les conditions de vie des enfants.</li>
            </ul>
            <Link href="/partenariat" className="btn btn-green">Devenir partenaire</Link>
          </div>
        </div>
      </section>

      <section className="section tint">
        <div className="container">
          <div className="section-head"><h2>Nos articles</h2><Link href="/blog" className="btn btn-outline btn-sm">Tous les articles</Link></div>
          <div className="grid">{articles.map((a) => <ArticleCard key={a.slug} article={a} />)}</div>
        </div>
      </section>

      <section className="cta">
        <div className="container">
          <h2>Votre générosité change des vies</h2>
          <p>Chaque don contribue à offrir un avenir meilleur aux enfants.</p>
          <Link href="/don" className="btn btn-dark">Faire un don</Link>
        </div>
      </section>
    </>
  );
}
