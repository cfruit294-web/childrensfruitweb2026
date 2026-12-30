import type { Metadata } from "next";
import { FollowingList } from "@/components/video/personal-list";
import { getCatalog } from "@/lib/catalog";
import { YOUTUBE_URL } from "@/lib/site";

export const revalidate = 600;
export const metadata: Metadata = { title: "Mes abonnements", robots: { index: false } };

export default async function Page() {
  const { series } = await getCatalog();
  return (
    <>
      <header className="vhead"><h1>Mes abonnements</h1><p>Les séries que vous suivez sur cet appareil.</p></header>
      <div className="vnotice">
        <p>Pour recevoir une alerte à chaque nouvelle vidéo, abonnez-vous à la chaîne YouTube.</p>
        <a className="btn btn-orange btn-sm" href={`${YOUTUBE_URL}?sub_confirmation=1`} target="_blank" rel="noopener noreferrer">S&apos;abonner sur YouTube</a>
      </div>
      <FollowingList series={series} />
    </>
  );
}
