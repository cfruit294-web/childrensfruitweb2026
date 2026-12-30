import type { Metadata } from "next";
import { FavoriteList } from "@/components/video/personal-list";
import { getCatalog } from "@/lib/catalog";

export const revalidate = 600;
export const metadata: Metadata = { title: "Favoris", robots: { index: false } };

export default async function Page() {
  const { videos } = await getCatalog();
  return (
    <>
      <header className="vhead"><h1>Favoris</h1><p>Enregistrés sur cet appareil.</p></header>
      <FavoriteList videos={videos} />
    </>
  );
}
