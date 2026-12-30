import type { Video } from "@/lib/youtube";

export function Player({ video }: { video: Video }) {
  if (!video.embeddable) {
    return (
      <div className="player player-off">
        <p>Cette vidéo se regarde uniquement sur YouTube.</p>
        <a className="btn btn-orange" href={`https://www.youtube.com/watch?v=${video.id}`} target="_blank" rel="noopener noreferrer">Regarder sur YouTube</a>
      </div>
    );
  }
  return (
    <div className="player">
      <iframe
        src={`https://www.youtube-nocookie.com/embed/${video.id}?rel=0`}
        title={video.title}
        allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture; fullscreen"
        allowFullScreen
      />
    </div>
  );
}
