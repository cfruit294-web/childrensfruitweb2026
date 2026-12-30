import type { Metadata } from "next";
import { HistoryList } from "@/components/video/personal-list";
import { getCatalog } from "@/lib/catalog";

export const revalidate = 600;
export const metadata: Metadata = { title: "Historique", robots: { index: false } };

export default async function Page() {
  const { videos } = await getCatalog();
  return (
    <>
      <header className="vhead"><h1>Historique</h1><p>Vos vidéos regardées sur cet appareil.</p></header>
      <HistoryList videos={videos} />
    </>
  );
}
