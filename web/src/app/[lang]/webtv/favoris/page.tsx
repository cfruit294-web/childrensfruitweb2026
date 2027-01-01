import { getSay } from "@/lib/lang-server";
import type { Metadata } from "next";
import { FavoriteList } from "@/components/video/personal-list";
import { getCatalog } from "@/lib/catalog";

export const revalidate = 600;
export async function generateMetadata(): Promise<Metadata> {
  const say = await getSay();
  return { title: say("Favoris", "Favourites"), robots: { index: false } };
}

export default async function Page() {
  const say = await getSay();
  const { videos } = await getCatalog();
  return (
    <>
      <header className="vhead"><h1>{say("Favoris", "Favourites")}</h1><p>{say("Enregistrés sur cet appareil.", "Saved on this device.")}</p></header>
      <FavoriteList videos={videos} />
    </>
  );
}
