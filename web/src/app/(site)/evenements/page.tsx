import type { Metadata } from "next";
import Link from "next/link";
import { Breadcrumb, JsonLd } from "@/components/blog/breadcrumb";
import { EventList, NoEvent } from "@/components/home/events-section";
import { eventData, getEvents } from "@/lib/home";
import { pageMeta } from "@/lib/seo";
import { Explore } from "@/components/explore";

export const revalidate = 600;
export const metadata: Metadata = pageMeta({
  title: "Concerts et événements chrétiens à Abidjan",
  description: "Concerts gospel, vacances bibliques, directs et rencontres : les événements de Children's Fruit, à venir et passés, à Abidjan et en ligne.",
  path: "/evenements",
});

export default async function Page() {
  const { upcoming, past } = await getEvents();
  return (
    <>
      {upcoming.length + past.length > 0 && <JsonLd data={{ "@context": "https://schema.org", "@graph": [...upcoming, ...past].map(eventData) }} />}
      <header className="h-page navy"><div className="container"><h1>Événements et activités</h1><Breadcrumb items={[{ name: "Accueil", href: "/" }, { name: "Événements", href: "/evenements" }]} /></div></header>
      <div className="container section">
        <h2>À venir</h2>
        {upcoming.length ? <EventList events={upcoming} /> : <NoEvent />}
        {past.length > 0 && <><h2 className="h-past">Déjà passés</h2><EventList events={past} past /></>}
        <p className="actions center"><Link href="/blog?categorie=evenements" className="btn btn-outline">Lire nos récits d&apos;événements</Link></p>
      </div>
      <Explore pages={["programmes", "live", "blog", "partenariat"]} />
    </>
  );
}
