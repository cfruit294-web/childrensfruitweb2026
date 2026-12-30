import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { WebTV } from "@/components/webtv";
import { getChannel } from "@/lib/youtube";

export const revalidate = 600;
type Props = { params: Promise<{ id: string }> };

export async function generateStaticParams() {
  return (await getChannel()).series.map(({ id }) => ({ id }));
}

async function load({ params }: Props) {
  const { id } = await params;
  const { videos, series } = await getChannel();
  const current = series.find((s) => s.id === id);
  if (!current) notFound();
  const byId = new Map(videos.map((v) => [v.id, v]));
  return { current, series, videos: current.videoIds.flatMap((v) => byId.get(v) ?? []) };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { current } = await load(props);
  return { title: current.title, alternates: { canonical: `/webtv/serie/${current.id}` } };
}

export default async function Page(props: Props) {
  const { current, series, videos } = await load(props);
  return <WebTV title={current.title} videos={videos} series={series} current={current.id} />;
}
