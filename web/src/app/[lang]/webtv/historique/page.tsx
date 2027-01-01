import { getSay } from "@/lib/lang-server";
import type { Metadata } from "next";
import { HistoryList } from "@/components/video/personal-list";
import { getCatalog } from "@/lib/catalog";

export const revalidate = 600;
export async function generateMetadata(): Promise<Metadata> {
  const say = await getSay();
  return { title: say("Historique", "History"), robots: { index: false } };
}

export default async function Page() {
  const say = await getSay();
  const { videos } = await getCatalog();
  return (
    <>
      <header className="vhead"><h1>{say("Historique", "History")}</h1><p>{say("Vos vidéos regardées sur cet appareil.", "The videos you have watched on this device.")}</p></header>
      <HistoryList videos={videos} />
    </>
  );
}
