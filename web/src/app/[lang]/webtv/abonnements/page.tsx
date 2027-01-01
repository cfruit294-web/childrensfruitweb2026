import { getSay } from "@/lib/lang-server";
import type { Metadata } from "next";
import { FollowingList } from "@/components/video/personal-list";
import { getCatalog } from "@/lib/catalog";
import { YOUTUBE_URL } from "@/lib/site";

export const revalidate = 600;
export async function generateMetadata(): Promise<Metadata> {
  const say = await getSay();
  return { title: say("Mes abonnements", "Following"), robots: { index: false } };
}

export default async function Page() {
  const say = await getSay();
  const { series } = await getCatalog();
  return (
    <>
      <header className="vhead"><h1>{say("Mes abonnements", "Following")}</h1><p>{say("Les séries que vous suivez sur cet appareil.", "The series you follow on this device.")}</p></header>
      <div className="vnotice">
        <p>{say("Pour recevoir une alerte à chaque nouvelle vidéo, abonnez-vous à la chaîne YouTube.", "To be alerted to every new video, subscribe to the YouTube channel.")}</p>
        <a className="btn btn-orange btn-sm" href={`${YOUTUBE_URL}?sub_confirmation=1`} target="_blank" rel="noopener noreferrer">{say("S'abonner sur YouTube", "Subscribe on YouTube")}</a>
      </div>
      <FollowingList series={series} />
    </>
  );
}
