import { speak } from "@/lib/lang";
import { getLang, getSay } from "@/lib/lang-server";
import type { Metadata } from "next";
import Link from "@/components/link";
import { Breadcrumb, JsonLd } from "@/components/blog/breadcrumb";
import { EventList, NoEvent } from "@/components/home/events-section";
import { eventData, getEvents } from "@/lib/home";
import { pageMeta } from "@/lib/seo";
import { Explore } from "@/components/explore";

export const revalidate = 600;
export async function generateMetadata(): Promise<Metadata> {
  const say = await getSay();
  return pageMeta({
    title: say("Concerts et événements chrétiens à Abidjan", "Christian concerts and events in Abidjan"),
    description: say("Concerts gospel, vacances bibliques, directs et rencontres : les événements de Children's Fruit, à venir et passés, à Abidjan et en ligne.", "Gospel concerts, holiday Bible camps, live streams and meetings: past and upcoming Children's Fruit events, in Abidjan and online."),
    path: "/evenements",
  });
}

export default async function Page() {
  const lang = await getLang(), say = speak(lang);
  const { upcoming, past } = await getEvents(lang);
  return (
    <>
      {upcoming.length + past.length > 0 && <JsonLd data={{ "@context": "https://schema.org", "@graph": [...upcoming, ...past].map((e) => eventData(e, lang)) }} />}
      <header className="h-page navy"><div className="container"><h1>{say("Événements et activités", "Events and activities")}</h1><Breadcrumb items={[{ name: say("Accueil", "Home"), href: "/" }, { name: say("Événements", "Events"), href: "/evenements" }]} /></div></header>
      <div className="container section">
        <h2>{say("À venir", "Upcoming")}</h2>
        {upcoming.length ? <EventList events={upcoming} /> : <NoEvent />}
        {past.length > 0 && <><h2 className="h-past">{say("Déjà passés", "Past events")}</h2><EventList events={past} past /></>}
        <p className="actions center"><Link href="/blog?categorie=evenements" className="btn btn-outline">{say("Lire nos récits d'événements", "Read our event stories")}</Link></p>
      </div>
      <Explore pages={["programmes", "live", "blog", "partenariat"]} />
    </>
  );
}
