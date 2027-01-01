import { speak } from "@/lib/lang";
import { getLang, getSay } from "@/lib/lang-server";
import Image from "next/image";
import Link from "@/components/link";
import { SectionTitle } from "@/components/home/section-title";
import { Icon } from "@/components/video/icon";
import { formatWhen, getEvents, type Event } from "@/lib/home";
import { WHATSAPP_CONTACT, YOUTUBE_URL } from "@/lib/site";

/** Un événement à venir sans lien propose de s'inscrire par WhatsApp. */
export async function EventList({ events, past }: { events: Event[]; past?: boolean }) {
  const lang = await getLang(), say = speak(lang);
  return (
    <ul className="h-events">
      {events.map((e) => {
        const href = e.link || (past ? "" : `https://wa.me/${WHATSAPP_CONTACT}?text=${encodeURIComponent(say(`Bonjour Children's Fruit,\n\nJe souhaite participer à : ${e.title} (${formatWhen(e, lang)}).`, `Hello Children's Fruit,\n\nI would like to attend: ${e.title} (${formatWhen(e, "en")}).`))}`);
        const label = e.linkLabel || (e.link ? say("En savoir plus", "Find out more") : say("Participer", "Take part"));
        return (
          <li key={e.title + e.start}>
            <div className="h-event-img"><Image src={e.image || "/accueil/hero.webp"} alt="" fill sizes="(max-width: 700px) 100vw, 220px" /></div>
            <div>
              <p className="h-cat">{e.category}</p>
              <h3>{e.title}</h3>
              <p className="h-event-meta"><span><Icon name="calendar" /><time dateTime={e.start}>{formatWhen(e, lang)}</time></span><span><Icon name="pin" />{e.place}</span></p>
              <p>{e.text}</p>
            </div>
            {href && (href.startsWith("/")
              ? <Link href={href} className="btn btn-outline" aria-label={say(`${label} : ${e.title}`, `${label}: ${e.title}`)}>{label}</Link>
              : <a href={href} target="_blank" rel="noopener noreferrer" className="btn btn-green" aria-label={say(`${label} : ${e.title}`, `${label}: ${e.title}`)}>{label}</a>)}
          </li>
        );
      })}
    </ul>
  );
}

export async function NoEvent() {
  const say = await getSay();
  return (
    <div className="h-noevent">
      <Icon name="calendar" />
      <p>{say("Aucune date n'est annoncée pour le moment. Restez en lien avec Children's Fruit pour connaître nos prochaines activités.", "No date has been announced yet. Stay in touch with Children's Fruit to hear about our next activities.")}</p>
      <a href={`${YOUTUBE_URL}?sub_confirmation=1`} target="_blank" rel="noopener noreferrer" className="btn btn-green">{say("S'abonner sur YouTube", "Subscribe on YouTube")}</a>
    </div>
  );
}

export async function EventsSection() {
  const lang = await getLang(), say = speak(lang);
  const { upcoming } = await getEvents(lang);
  return (
    <section className="section tint">
      <div className="container">
        <SectionTitle label={say("Restez en lien", "Stay in touch")} title={say("Prochains événements et activités", "Upcoming events and activities")} />
        {upcoming.length ? <EventList events={upcoming.slice(0, 3)} /> : <NoEvent />}
        <p className="actions center"><Link href="/evenements" className="btn btn-outline">{say("Tous les événements", "All events")}</Link></p>
      </div>
    </section>
  );
}
