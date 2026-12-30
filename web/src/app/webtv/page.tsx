import type { Metadata } from "next";
import { WebTV } from "@/components/webtv";
import { getChannel } from "@/lib/youtube";

export const revalidate = 600;
export const metadata: Metadata = {
  title: "Web TV",
  description: "Toutes les vidéos de Children's Fruit TV : films, séries et émissions chrétiennes.",
  alternates: { canonical: "/webtv" },
};

export default async function Page() {
  const { videos, series } = await getChannel();
  return <WebTV title="Web TV" videos={videos} series={series} />;
}
