import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Player } from "@/components/player";
import { VideoCard } from "@/components/video-card";
import { formatDate, formatNumber } from "@/lib/site";
import { getChannel } from "@/lib/youtube";

export const revalidate = 600;
type Props = { params: Promise<{ id: string }> };

export async function generateStaticParams() {
  return (await getChannel()).videos.map(({ id }) => ({ id }));
}

// Seules les vidéos de la chaîne s'affichent : impossible d'en glisser une autre par l'URL.
async function load({ params }: Props) {
  const { id } = await params;
  if (!/^[\w-]{11}$/.test(id)) notFound();
  const channel = await getChannel();
  const video = channel.videos.find((v) => v.id === id);
  if (!video) notFound();
  return { video, ...channel };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { video } = await load(props);
  return {
    title: video.title,
    description: video.description.slice(0, 160) || `Regardez « ${video.title} » sur Children's Fruit TV.`,
    alternates: { canonical: `/webtv/${video.id}` },
    openGraph: { title: video.title, type: "video.other", images: [video.thumbnail] },
  };
}

export default async function Page(props: Props) {
  const { video, videos, series } = await load(props);
  const serie = series.find((s) => s.videoIds.includes(video.id));
  const pool = serie ? videos.filter((v) => serie.videoIds.includes(v.id)) : [];
  const related = [...new Set([...pool, ...videos])].filter((v) => v.id !== video.id).slice(0, 6);
  return (
    <div className="dark section">
      <div className="container">
        <Player video={video} />
        <h1 className="video-title">{video.title}</h1>
        <p className="meta">{serie && `${serie.title} · `}{formatDate(video.publishedAt)} · {formatNumber(video.views)} vues</p>
        {video.description && <p className="description">{video.description}</p>}
        <h2>À regarder ensuite</h2>
        <div className="grid">{related.map((v) => <VideoCard key={v.id} video={v} />)}</div>
      </div>
    </div>
  );
}
